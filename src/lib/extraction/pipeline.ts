/**
 * raw_post → listing. Runs server-side with the table owner's connection
 * (cron routes in Phase 3, scripts, tests); takes `sql` as a parameter so it
 * never imports the Next.js-only DB client.
 *
 * Order (PROMPT.md §7.5): blocklist → pre-filter → extraction → normalization
 * and coherence → blocklist (phone) → deduplication → publish or moderation.
 * Since Phase 14 a listing goes on the site by itself when the data is good
 * (`canPublish`) and the post is clearly from Brazil (`brazilMarket`).
 * Idempotent: a raw_post leaves `pending` exactly once, and a post already
 * linked to a listing is never linked again.
 */
import { randomBytes } from "node:crypto";

import type postgres from "postgres";

import { listingSlug } from "@/lib/listings/format";
import { getEngine, getModel, getTrim } from "@/lib/taxonomy";

import { addUsage, emptyUsage, estimateCostUsd, type TokenUsage } from "./cost";
import { dedupeKey, isLikelySameCar } from "./dedupe";
import { type ExtractInput, type ExtractResult, ExtractionError } from "./extract";
import { fillLocation } from "./location";
import { brazilMarket, marketNote } from "./market";
import { canPublish, type NormalizedListing, normalizeExtraction } from "./normalize";
import { prefilter, type PrefilterOrigin } from "./prefilter";
import { EXTRACTION_PROMPT_VERSION } from "./prompt";
import { joinNotes, priceReference, unusualValues } from "./unusual";

type Sql = postgres.Sql | postgres.TransactionSql;

export interface PipelineDeps {
  extract: (input: ExtractInput) => Promise<ExtractResult>;
  now?: () => Date;
}

export type PipelineOutcome =
  /** Published before the queue age limit: dropped before any AI call. */
  | "too_old"
  | "blocklisted"
  | "prefiltered_out"
  | "not_listing"
  | "error"
  /** Good data from Brazil: on the site. */
  | "published"
  | "moderation"
  | "merged"
  | "skipped_removed";

export interface PipelineStats {
  processed: number;
  outcomes: Record<PipelineOutcome, number>;
  usage: TokenUsage;
  costUsd: number;
  /** Distinct extraction errors (first few), for the job alert. */
  errorMessages: string[];
}

/** An error message safe to show (no API keys), short. */
export const publicErrorMessage = (message: string) =>
  message
    .replace(/sk-ant-[\w-]+/g, "sk-ant-…")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);

/**
 * Puts posts whose extraction failed (missing or invalid API key, outage)
 * back in the queue, once the cause is fixed. Only recent ones, still on
 * Instagram. Returns how many.
 */
export async function requeueFailedRawPosts(
  sql: postgres.Sql,
  options: { days?: number } = {},
): Promise<number> {
  const rows = await sql`
    update public.raw_posts set processing_status = 'pending', error = null
    where processing_status = 'error' and gone_at is null
      and fetched_at > now() - make_interval(days => ${options.days ?? 14})
    returning id`;
  return rows.length;
}

interface RawPostRow {
  id: string;
  ig_media_id: string;
  caption: string | null;
  ig_username: string | null;
  posted_at: Date | null;
  /** Bio of the account (Business Discovery sources): contact and city fallback. */
  bio?: string | null;
  /** sources.type of the post's source, which sets the pre-filter's Brazil rule. */
  source_type?: string | null;
  /** The shop's default location (admin, Fontes), used when the post does not say. */
  default_city?: string | null;
  default_uf?: string | null;
}

/** Pre-filter origin for a source type (null for posts without a known source). */
export function prefilterOrigin(
  sourceType: string | null | undefined,
): PrefilterOrigin | undefined {
  if (sourceType === "ig_business_account") return "business_discovery";
  if (sourceType === "ig_hashtag") return "hashtag";
  return undefined;
}

const DEFAULT_THRESHOLD = 0.85;

export async function publishThreshold(sql: Sql): Promise<number> {
  const [row] = await sql<{ value: unknown }[]>`
    select value from public.app_settings where key = 'publish_confidence_threshold'`;
  const n = Number(row?.value);
  return Number.isFinite(n) && n > 0 && n <= 1 ? n : DEFAULT_THRESHOLD;
}

export async function isBlocked(sql: Sql, kind: string, value: string | null): Promise<boolean> {
  if (!value) return false;
  const [row] = await sql<{ blocked: boolean }[]>`
    select exists (select 1 from public.blocklist where kind = ${kind} and value = ${value}) as blocked`;
  return row?.blocked ?? false;
}

async function finish(
  sql: Sql,
  id: string,
  status: "not_listing" | "extracted" | "error",
  details: Record<string, unknown>,
  result?: { model: string; usage: TokenUsage },
  error?: string,
) {
  await sql`
    update public.raw_posts set
      processing_status = ${status},
      extraction_json = ${sql.json(details as postgres.JSONValue)},
      extraction_model = ${result?.model ?? null},
      tokens_in = ${result ? result.usage.inputTokens + result.usage.cacheReadTokens + result.usage.cacheWriteTokens : null},
      tokens_out = ${result?.usage.outputTokens ?? null},
      error = ${error ?? null}
    where id = ${id} and processing_status = 'pending'`;
}

/** The slug's random last part (`short_id`), e.g. "4245s2". */
export const shortId = () => randomBytes(4).readUInt32BE(0).toString(36).padStart(6, "0").slice(-6);

/** An existing listing of the same car: same dedupe key, or same model/year/contact and text. */
export async function findExistingListing(
  sql: Sql,
  n: NormalizedListing,
  key: string | null,
  caption: string,
): Promise<{ id: string; status: string } | null> {
  if (key) {
    const [exact] = await sql<{ id: string; status: string }[]>`
      select id, status from public.listings where dedupe_key = ${key} order by created_at limit 1`;
    if (exact) return exact;
  }
  if (!n.modelId || !n.yearModel || (!n.contactPhone && !n.contactIgUsername)) return null;
  const candidates = await sql<
    {
      id: string;
      status: string;
      km: number | null;
      contact_phone_e164: string | null;
      contact_ig_username: string | null;
      caption: string | null;
    }[]
  >`
    select l.id, l.status, l.km, l.contact_phone_e164, l.contact_ig_username,
      coalesce(rp.caption, ms.text) as caption
    from public.listings l
    left join public.listing_sources ls on ls.listing_id = l.id and ls.is_primary
    left join public.raw_posts rp on rp.id = ls.raw_post_id
    left join public.manual_sources ms on ms.listing_id = l.id
    where l.model_id = ${n.modelId} and l.year_model = ${n.yearModel}
      and (l.contact_phone_e164 = ${n.contactPhone ?? ""} or l.contact_ig_username = ${n.contactIgUsername ?? ""})
    order by l.created_at
    limit 20`;
  const me = {
    modelId: n.modelId,
    yearModel: n.yearModel,
    km: n.km,
    contactPhone: n.contactPhone,
    contactIgUsername: n.contactIgUsername,
    text: caption,
  };
  const match = candidates.find((c) =>
    isLikelySameCar(me, {
      modelId: n.modelId!,
      yearModel: n.yearModel,
      km: c.km,
      contactPhone: c.contact_phone_e164,
      contactIgUsername: c.contact_ig_username,
      text: c.caption ?? "",
    }),
  );
  return match ? { id: match.id, status: match.status } : null;
}

export async function processRawPost(
  sql: postgres.Sql,
  post: RawPostRow,
  deps: PipelineDeps,
  threshold: number,
  options: { maxAgeDays?: number } = {},
): Promise<{ outcome: PipelineOutcome; usage: TokenUsage; model?: string; error?: string }> {
  const now = deps.now?.() ?? new Date();
  const caption = post.caption ?? "";
  const username = post.ig_username?.toLowerCase() ?? null;
  const base = { prompt_version: EXTRACTION_PROMPT_VERSION };

  // Older than the queue age limit: it would never be published (the purge job deletes it).
  if (
    options.maxAgeDays &&
    post.posted_at &&
    post.posted_at.getTime() < now.getTime() - options.maxAgeDays * 86_400_000
  ) {
    await finish(sql, post.id, "not_listing", { ...base, skipped: "too_old" });
    return { outcome: "too_old", usage: emptyUsage() };
  }

  if (
    (await isBlocked(sql, "ig_media_id", post.ig_media_id)) ||
    (await isBlocked(sql, "ig_username", username))
  ) {
    await finish(sql, post.id, "not_listing", { ...base, skipped: "blocklisted" });
    return { outcome: "blocklisted", usage: emptyUsage() };
  }

  const filter = prefilter(caption, { origin: prefilterOrigin(post.source_type) });
  if (!filter.pass) {
    await finish(sql, post.id, "not_listing", { ...base, prefilter: filter });
    return { outcome: "prefiltered_out", usage: emptyUsage() };
  }

  let result: ExtractResult;
  try {
    result = await deps.extract({
      caption,
      igUsername: username,
      bio: post.bio ?? null,
      postedAt: post.posted_at?.toISOString() ?? null,
    });
  } catch (error) {
    const usage = error instanceof ExtractionError ? error.usage : emptyUsage();
    const message = error instanceof Error ? error.message : String(error);
    await finish(
      sql,
      post.id,
      "error",
      { ...base, prefilter: filter },
      undefined,
      message.slice(0, 500),
    );
    return { outcome: "error", usage, error: message };
  }

  const n = normalizeExtraction(result.output, {
    caption,
    igUsername: username,
    bio: post.bio ?? null,
    now,
  });
  const market = brazilMarket(caption, { origin: prefilterOrigin(post.source_type) });
  const details = { ...base, prefilter: filter, market, extraction: result.output, normalized: n };

  if (!n.isListing || !n.modelId) {
    await finish(sql, post.id, "not_listing", details, result);
    return { outcome: "not_listing", usage: result.usage, model: result.model };
  }
  if (await isBlocked(sql, "phone", n.contactPhone)) {
    await finish(sql, post.id, "not_listing", { ...details, skipped: "blocklisted" }, result);
    return { outcome: "blocklisted", usage: result.usage, model: result.model };
  }

  const key = dedupeKey(n);
  const outcome = await sql.begin(async (tx) => {
    const existing = await findExistingListing(tx, n, key, caption);
    if (existing) {
      if (existing.status === "removed") return "skipped_removed" as const;
      await tx`update public.listings set last_seen_at = ${now} where id = ${existing.id}`;
      // Moderation rejected it, but the seller posted the car again: review it again.
      if (existing.status === "rejected") {
        await tx`update public.listings set status = 'pending_review' where id = ${existing.id}`;
        await tx`
          insert into public.audit_log (actor, action, entity, entity_id, changes, note)
          values ('system:process-posts', 'listing.reopen', 'listing', ${existing.id},
            ${tx.json({ status: { from: "rejected", to: "pending_review" } })},
            'Repostagem de um anúncio rejeitado')`;
      }
      await tx`
        insert into public.listing_sources (listing_id, raw_post_id, is_primary)
        values (${existing.id}, ${post.id}, false)
        on conflict (raw_post_id) do nothing`;
      return "merged" as const;
    }

    // Direct contact (Phase 14): good data from Brazil goes on the site; the
    // rest waits for a person, with the reason when it may not be from Brazil
    // or when the price or km is out of the ordinary (Phase 15a).
    const unusual = unusualValues(
      {
        priceCents: n.priceCents,
        km: n.km,
        yearModel: n.yearModel,
        modelName: getModel(n.modelId!)!.name,
      },
      n.priceCents === null ? [] : await priceReference(tx, n.modelId!),
      now,
    );
    const publish = canPublish(n, threshold) && market.brazil && !unusual.reasons.length;
    const note = joinNotes(marketNote(market), unusual.note);
    const place = fillLocation(
      { city: n.city, uf: n.uf },
      { sourceCity: post.default_city, sourceUf: post.default_uf, phone: n.contactPhone },
    );
    const slug = listingSlug(
      {
        modelName: getModel(n.modelId!)!.name,
        engineName: n.engineId ? getEngine(n.engineId)?.name : null,
        trimName: n.trimId ? getTrim(n.trimId)?.name : null,
        yearModel: n.yearModel,
        city: place.city,
        uf: place.uf,
      },
      shortId(),
    );
    const [listing] = await tx<{ id: string }[]>`
      insert into public.listings (
        slug, status, origin, model_id, engine_id, trim_id, version_text, year_fab, year_model,
        km, price_cents, city, uf, color, transmission, fuel, options, summary_ptbr, seller_type,
        contact_phone_e164, contact_ig_username, confidence, red_flags, first_seen_at,
        last_seen_at, dedupe_key, uf_from_ddd, review_note
      ) values (
        ${slug}, ${publish ? "active" : "pending_review"}, 'instagram', ${n.modelId}, ${n.engineId},
        ${n.trimId}, ${n.versionText}, ${n.yearFab}, ${n.yearModel}, ${n.km}, ${n.priceCents},
        ${place.city}, ${place.uf}, ${n.color}, ${n.transmission}, ${n.fuel}, ${n.options},
        ${n.summary || null}, ${n.sellerType}, ${n.contactPhone}, ${n.contactIgUsername},
        ${n.confidence}, ${n.redFlags}, ${post.posted_at ?? now}, ${now}, ${key}, ${place.ufFromDdd}, ${note}
      ) returning id`;
    await tx`
      insert into public.listing_sources (listing_id, raw_post_id, is_primary)
      values (${listing!.id}, ${post.id}, true)`;
    return publish ? ("published" as const) : ("moderation" as const);
  });

  await finish(sql, post.id, "extracted", { ...details, outcome }, result);
  return { outcome, usage: result.usage, model: result.model };
}

const PENDING_BATCH = 100;

/**
 * Processes pending raw_posts, oldest first, in batches until the queue is
 * empty, `limit` posts were processed (default 50) or the `deadline` (epoch
 * ms) has passed; at least one post is always processed. Posts the pre-filter
 * drops cost no AI call, so one run clears hundreds of them: hashtags bring
 * several hundred posts a day and only a few percent reach the AI (Phase 17).
 */
export async function processPendingRawPosts(
  sql: postgres.Sql,
  deps: PipelineDeps,
  options: { limit?: number; maxAgeDays?: number; deadline?: number } = {},
): Promise<PipelineStats> {
  const threshold = await publishThreshold(sql);
  const limit = options.limit ?? 50;
  const nextBatch = (size: number) => sql<RawPostRow[]>`
    select rp.id, rp.ig_media_id, rp.caption, rp.ig_username, rp.posted_at, s.type as source_type,
      case when s.type = 'ig_business_account' then s.ig_biography end as bio,
      case when s.type = 'ig_business_account' then s.default_city end as default_city,
      case when s.type = 'ig_business_account' then s.default_uf end as default_uf
    from public.raw_posts rp
    left join public.sources s on s.id = rp.source_id
    where rp.processing_status = 'pending' and rp.gone_at is null
    order by rp.fetched_at, rp.id
    limit ${size}`;
  const timeUp = () => options.deadline !== undefined && Date.now() >= options.deadline;

  const stats: PipelineStats = {
    processed: 0,
    outcomes: {
      too_old: 0,
      blocklisted: 0,
      prefiltered_out: 0,
      not_listing: 0,
      error: 0,
      published: 0,
      moderation: 0,
      merged: 0,
      skipped_removed: 0,
    },
    usage: emptyUsage(),
    costUsd: 0,
    errorMessages: [],
  };
  // Every processed post leaves 'pending'; the set only guards against a post
  // that somehow stays there, which would otherwise be read again forever.
  const seen = new Set<string>();
  batches: while (stats.processed < limit) {
    const posts = (await nextBatch(Math.min(PENDING_BATCH, limit - stats.processed))).filter(
      (post) => !seen.has(post.id),
    );
    if (posts.length === 0) break;
    for (const post of posts) {
      if (stats.processed > 0 && timeUp()) break batches;
      seen.add(post.id);
      const { outcome, usage, model, error } = await processRawPost(sql, post, deps, threshold, {
        maxAgeDays: options.maxAgeDays,
      });
      stats.processed++;
      stats.outcomes[outcome]++;
      if (error) {
        const text = publicErrorMessage(error);
        if (stats.errorMessages.length < 3 && !stats.errorMessages.includes(text)) {
          stats.errorMessages.push(text);
        }
      }
      stats.usage = addUsage(stats.usage, usage);
      stats.costUsd += (model && estimateCostUsd(model, usage)) || 0;
    }
  }
  return stats;
}

/** Posts still waiting for process-posts (the queue left behind by a run). */
export async function pendingRawPostCount(sql: postgres.Sql): Promise<number> {
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.raw_posts
    where processing_status = 'pending' and gone_at is null`;
  return row?.n ?? 0;
}

export interface ReprocessStats {
  checked: number;
  updated: number;
  errors: number;
  usage: TokenUsage;
  costUsd: number;
}

/**
 * Captions edited on Instagram after extraction (raw_posts.caption_changed_at):
 * re-extract once per edit and update the price and km of listings that are
 * still the pipeline's work (not claimed by a seller). The previous values go
 * to audit_log. "Vendido" edits are handled at collection time (ingest).
 */
export async function reprocessEditedCaptions(
  sql: postgres.Sql,
  deps: PipelineDeps,
  options: { limit?: number } = {},
): Promise<ReprocessStats> {
  const posts = await sql<
    (RawPostRow & {
      listing_id: string;
      status: string;
      model_id: string | null;
      year_model: number | null;
      review_note: string | null;
      price_cents: string | null;
      km: number | null;
    })[]
  >`
    select rp.id, rp.ig_media_id, rp.caption, rp.ig_username, rp.posted_at,
      s.type as source_type,
      case when s.type = 'ig_business_account' then s.ig_biography end as bio,
      l.id as listing_id, l.status, l.model_id, l.year_model, l.review_note, l.price_cents, l.km
    from public.raw_posts rp
    join public.listing_sources ls on ls.raw_post_id = rp.id and ls.is_primary
    join public.listings l on l.id = ls.listing_id
    left join public.sources s on s.id = rp.source_id
    where rp.caption_changed_at is not null
      and (rp.reprocessed_at is null or rp.reprocessed_at < rp.caption_changed_at)
      and rp.processing_status = 'extracted' and rp.gone_at is null
      and l.status in ('active', 'pending_review') and not l.is_claimed
    order by rp.caption_changed_at, rp.id
    limit ${options.limit ?? 20}`;

  const stats: ReprocessStats = {
    checked: 0,
    updated: 0,
    errors: 0,
    usage: emptyUsage(),
    costUsd: 0,
  };
  for (const post of posts) {
    const now = deps.now?.() ?? new Date();
    stats.checked++;
    const caption = post.caption ?? "";
    const done = () =>
      sql`update public.raw_posts set reprocessed_at = ${now} where id = ${post.id}`;
    if (!prefilter(caption, { origin: prefilterOrigin(post.source_type) }).pass) {
      await done();
      continue;
    }
    let result: ExtractResult;
    try {
      result = await deps.extract({
        caption,
        igUsername: post.ig_username?.toLowerCase() ?? null,
        bio: post.bio ?? null,
        postedAt: post.posted_at?.toISOString() ?? null,
      });
    } catch (error) {
      stats.errors++;
      if (error instanceof ExtractionError) stats.usage = addUsage(stats.usage, error.usage);
      await done();
      continue;
    }
    stats.usage = addUsage(stats.usage, result.usage);
    stats.costUsd += estimateCostUsd(result.model, result.usage) || 0;
    const n = normalizeExtraction(result.output, {
      caption,
      igUsername: post.ig_username?.toLowerCase() ?? null,
      bio: post.bio ?? null,
      now,
    });

    const before = {
      priceCents: post.price_cents === null ? null : Number(post.price_cents),
      km: post.km,
    };
    const changes: Record<string, { from: number | null; to: number }> = {};
    if (n.isListing && n.priceCents !== null && n.priceCents !== before.priceCents) {
      changes.priceCents = { from: before.priceCents, to: n.priceCents };
    }
    if (n.isListing && n.km !== null && n.km !== before.km)
      changes.km = { from: before.km, to: n.km };

    await sql.begin(async (tx) => {
      if (Object.keys(changes).length) {
        const after = {
          priceCents: changes.priceCents?.to ?? before.priceCents,
          km: changes.km?.to ?? before.km,
        };
        // A new price or km out of the ordinary takes a listing on the site
        // back to moderation (Phase 15a), with the reason for the moderator.
        let hold: string | null = null;
        if (post.status === "active" && post.model_id) {
          // Only the values the edit changed.
          const unusual = unusualValues(
            {
              priceCents: changes.priceCents ? after.priceCents : null,
              km: changes.km ? after.km : null,
              yearModel: post.year_model,
              modelName: getModel(post.model_id)?.name ?? post.model_id,
            },
            changes.priceCents ? await priceReference(tx, post.model_id, post.listing_id) : [],
            now,
          );
          if (unusual.reasons.length) hold = unusual.note;
        }
        await tx`
          update public.listings set
            price_cents = ${after.priceCents},
            km = ${after.km}
          where id = ${post.listing_id}`;
        await tx`
          insert into public.audit_log (actor, action, entity, entity_id, changes, note)
          values ('system:process-posts', 'listing.caption_update', 'listing', ${post.listing_id},
            ${tx.json(changes)}, 'Legenda editada no Instagram')`;
        if (hold) {
          await tx`
            update public.listings set status = 'pending_review',
              review_note = ${joinNotes(hold, post.review_note)}
            where id = ${post.listing_id} and status = 'active'`;
          await tx`
            insert into public.audit_log (actor, action, entity, entity_id, changes, note)
            values ('system:process-posts', 'listing.hold', 'listing', ${post.listing_id},
              ${tx.json({ status: { from: "active", to: "pending_review" } })}, ${hold})`;
        }
      }
      await tx`update public.raw_posts set reprocessed_at = ${now} where id = ${post.id}`;
    });
    if (Object.keys(changes).length) stats.updated++;
  }
  return stats;
}
