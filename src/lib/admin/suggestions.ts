/**
 * Suggested accounts (Phase 16) for the admin: the accounts mentioned in
 * Brazilian hashtag listings (job suggest-sources), checked one by one with
 * Business Discovery ("Conferir") and then followed ("Acompanhar", a source
 * like the ones added in Fontes) or dismissed. Nothing here runs by itself.
 *
 * Receives `sql` and the Graph client by parameter; every decision goes to
 * audit_log. "Conferir" stores the profile (as Fontes does for followed
 * accounts) and counts over the latest posts, never their captions.
 */
import type postgres from "postgres";

import { prefilter } from "@/lib/extraction/prefilter";
import { GraphError, scanBusinessAccount } from "@/lib/instagram/api";
import type { GraphClient } from "@/lib/instagram/graph";
import { typedHandle } from "@/lib/instagram/mentions";
import { site } from "@/lib/site";

import { DEFAULT_INTERVAL } from "./sources";

type Sql = postgres.Sql;

export const SUGGESTION_STATUSES = ["pending", "personal", "added", "dismissed"] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

export const SUGGESTION_TAB_LABELS: Record<SuggestionStatus, string> = {
  pending: "Para conferir",
  personal: "Não lidas pela API",
  added: "Acompanhadas",
  dismissed: "Dispensadas",
};

export const isSuggestionStatus = (value: unknown): value is SuggestionStatus =>
  typeof value === "string" && (SUGGESTION_STATUSES as readonly string[]).includes(value);

/** How many posts "Conferir" reads (one page of Business Discovery). */
export const CHECK_POSTS = 25;

export interface SuggestionListing {
  id: string;
  shortId: string;
  slug: string;
  status: string;
  title: string;
}

export interface SuggestionRow {
  id: string;
  handle: string;
  status: SuggestionStatus;
  firstSeenAt: Date;
  lastSeenAt: Date;
  checkedAt: Date | null;
  checkError: string | null;
  igName: string | null;
  igBiography: string | null;
  igWebsite: string | null;
  igMediaCount: number | null;
  recentPosts: number | null;
  recentListingPosts: number | null;
  lastPostAt: Date | null;
  sourceId: string | null;
  decidedBy: string | null;
  decidedAt: Date | null;
  /** Hashtag posts that mention the account. */
  posts: number;
  /** Their listings, newest first (up to 5). */
  listings: SuggestionListing[];
}

export async function listSuggestions(
  sql: Sql,
  status: SuggestionStatus,
  limit = 100,
): Promise<SuggestionRow[]> {
  return sql<SuggestionRow[]>`
    select g.id, g.handle, g.status, g.first_seen_at as "firstSeenAt",
      g.last_seen_at as "lastSeenAt", g.checked_at as "checkedAt", g.check_error as "checkError",
      g.ig_name as "igName", g.ig_biography as "igBiography", g.ig_website as "igWebsite",
      g.ig_media_count as "igMediaCount", g.recent_posts as "recentPosts",
      g.recent_listing_posts as "recentListingPosts", g.last_post_at as "lastPostAt",
      g.source_id as "sourceId", g.decided_by as "decidedBy", g.decided_at as "decidedAt",
      (select count(*)::int from public.source_suggestion_posts p where p.suggestion_id = g.id) as posts,
      coalesce((
        select json_agg(x order by x.seen desc) from (
          select distinct on (l.id) l.id, l.short_id as "shortId", l.slug, l.status,
            'Volvo ' || concat_ws(' ', m.name, coalesce(t.name, l.version_text), l.year_model::text) as title,
            l.first_seen_at as seen
          from public.source_suggestion_posts p
          join public.listing_sources ls on ls.raw_post_id = p.raw_post_id
          join public.listings l on l.id = ls.listing_id
          left join public.vehicle_models m on m.id = l.model_id
          left join public.vehicle_trims t on t.id = l.trim_id
          where p.suggestion_id = g.id
          order by l.id
          limit 5
        ) x
      ), '[]'::json) as listings
    from public.source_suggestions g
    where g.status = ${status}
    order by
      (select count(*) from public.source_suggestion_posts p where p.suggestion_id = g.id) desc,
      g.last_seen_at desc, g.handle
    limit ${limit}`;
}

export async function suggestionCounts(sql: Sql): Promise<Record<SuggestionStatus, number>> {
  const rows = await sql<{ status: SuggestionStatus; n: number }[]>`
    select status, count(*)::int as n from public.source_suggestions group by status`;
  const counts = { pending: 0, personal: 0, added: 0, dismissed: 0 };
  for (const r of rows) counts[r.status] = r.n;
  return counts;
}

export type SuggestionResult = { ok: true; message: string } | { ok: false; error: string };

async function audit(
  tx: postgres.TransactionSql,
  actor: string,
  action: string,
  id: string,
  changes: Record<string, { from: unknown; to: unknown }>,
  note: string | null = null,
) {
  await tx`
    insert into public.audit_log (actor, action, entity, entity_id, changes, note)
    values (${actor}, ${action}, 'source_suggestion', ${id}, ${tx.json(changes as postgres.JSONValue)}, ${note})`;
}

async function findSuggestion(sql: Sql | postgres.TransactionSql, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await sql<{ id: string; handle: string; status: SuggestionStatus }[]>`
    select id, handle, status from public.source_suggestions where id = ${id}`;
  return row ?? null;
}

/**
 * "Conferir": reads the profile and the latest posts with Business Discovery.
 * A personal, age-gated or missing account (code 110) becomes "personal". The
 * counts tell how many of the latest posts look like Volvo listings in Brazil
 * (the hashtag pre-filter, the strictest one).
 */
export async function checkSuggestion(
  sql: Sql,
  input: {
    id: string;
    /** The Graph client for this handle (the fictitious Instagram for ".demo" handles). */
    graph: (handle: string) => { client: GraphClient; igUserId: string };
    actor: string;
    now?: Date;
  },
): Promise<SuggestionResult> {
  const suggestion = await findSuggestion(sql, input.id);
  if (!suggestion) return { ok: false, error: "Sugestão não encontrada." };
  if (suggestion.status === "added") return { ok: false, error: "Esta conta já é acompanhada." };
  const now = input.now ?? new Date();
  let graph: { client: GraphClient; igUserId: string };
  try {
    graph = input.graph(suggestion.handle);
  } catch (error) {
    // Missing token or account id: a clear message instead of a crash.
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  try {
    const scan = await scanBusinessAccount(graph.client, graph.igUserId, suggestion.handle, {
      pages: 1,
      perPage: CHECK_POSTS,
    });
    const listingPosts = scan.media.filter(
      (m) => prefilter(m.caption ?? "", { origin: "hashtag" }).pass,
    ).length;
    const newest = scan.media[0]?.timestamp ? new Date(scan.media[0].timestamp) : null;
    const lastPostAt = newest && !Number.isNaN(newest.getTime()) ? newest : null;
    await sql.begin(async (tx) => {
      await tx`
        update public.source_suggestions set
          checked_at = ${now}, check_error = null, ig_user_id = ${scan.profile.igId},
          ig_name = ${scan.profile.name}, ig_biography = ${scan.profile.biography},
          ig_website = ${scan.profile.website}, ig_media_count = ${scan.profile.mediaCount},
          recent_posts = ${scan.media.length}, recent_listing_posts = ${listingPosts},
          last_post_at = ${lastPostAt},
          status = case when status = 'personal' then 'pending' else status end
        where id = ${suggestion.id}`;
      await audit(tx, input.actor, "source_suggestion.check", suggestion.id, {
        recent_listing_posts: { from: null, to: listingPosts },
      });
    });
    return {
      ok: true,
      message: `@${suggestion.handle}: ${listingPosts} de ${scan.media.length} posts recentes parecem anúncios de Volvo no Brasil.`,
    };
  } catch (error) {
    if (!(error instanceof GraphError)) throw error;
    if (error.kind === "not_found") {
      await sql.begin(async (tx) => {
        await tx`
          update public.source_suggestions set status = 'personal', checked_at = ${now},
            check_error = null, decided_by = ${input.actor}, decided_at = ${now}
          where id = ${suggestion.id}`;
        await audit(tx, input.actor, "source_suggestion.personal", suggestion.id, {
          status: { from: suggestion.status, to: "personal" },
        });
      });
      return {
        ok: true,
        message: `@${suggestion.handle} é pessoal, tem restrição de idade ou não existe: a API não lê essa conta.`,
      };
    }
    const message =
      error.kind === "rate_limit"
        ? "Limite de requisições da Meta atingido. Tente de novo mais tarde."
        : error.kind === "auth"
          ? "Token do Instagram inválido ou vencido (veja Jobs → token-health)."
          : `A API respondeu com erro: ${error.message}`;
    await sql`
      update public.source_suggestions set check_error = ${message}, checked_at = ${now}
      where id = ${suggestion.id}`;
    return { ok: false, error: message };
  }
}

/** "Acompanhar": the account becomes a source (Fontes), read every 3 hours. */
export async function followSuggestion(
  sql: Sql,
  input: { id: string; actor: string; now?: Date },
): Promise<SuggestionResult> {
  const now = input.now ?? new Date();
  return sql.begin(async (tx): Promise<SuggestionResult> => {
    const suggestion = await findSuggestion(tx, input.id);
    if (!suggestion) return { ok: false, error: "Sugestão não encontrada." };
    if (suggestion.status === "added") return { ok: false, error: "Esta conta já é acompanhada." };
    const [blocked] = await tx`
      select 1 from public.blocklist where kind = 'ig_username' and value = ${suggestion.handle}`;
    if (blocked) return { ok: false, error: "Esta conta está na blocklist." };

    const [fresh] = await tx<{ id: string }[]>`
      insert into public.sources (type, handle, poll_interval_minutes, active, ig_user_id,
        ig_name, ig_biography, ig_website, ig_media_count, profile_fetched_at)
      select 'ig_business_account', g.handle, ${DEFAULT_INTERVAL.ig_business_account}, true,
        g.ig_user_id, g.ig_name, g.ig_biography, g.ig_website, g.ig_media_count, g.checked_at
      from public.source_suggestions g where g.id = ${suggestion.id}
      on conflict (type, handle) do nothing
      returning id`;
    const [source] = fresh
      ? [fresh]
      : await tx<{ id: string }[]>`
          select id from public.sources
          where type = 'ig_business_account' and handle = ${suggestion.handle}`;
    if (fresh) {
      await tx`
        insert into public.audit_log (actor, action, entity, entity_id, changes, note)
        values (${input.actor}, 'source.add', 'source', ${fresh.id},
          ${tx.json({ type: { from: null, to: "ig_business_account" }, handle: { from: null, to: suggestion.handle } })},
          'Conta sugerida (de anúncios de hashtag).')`;
    }
    await tx`
      update public.source_suggestions set status = 'added', source_id = ${source!.id},
        decided_by = ${input.actor}, decided_at = ${now}
      where id = ${suggestion.id}`;
    await audit(tx, input.actor, "source_suggestion.follow", suggestion.id, {
      status: { from: suggestion.status, to: "added" },
    });
    return {
      ok: true,
      message: `@${suggestion.handle} entrou em Fontes: a próxima coleta das lojas lê os posts dela.`,
    };
  });
}

/** "Dispensar" (not a seller) and "Voltar para conferir" (undo). */
export async function setSuggestionStatus(
  sql: Sql,
  input: { id: string; status: "dismissed" | "pending"; actor: string; now?: Date },
): Promise<SuggestionResult> {
  const now = input.now ?? new Date();
  return sql.begin(async (tx): Promise<SuggestionResult> => {
    const suggestion = await findSuggestion(tx, input.id);
    if (!suggestion) return { ok: false, error: "Sugestão não encontrada." };
    if (suggestion.status === "added") {
      return { ok: false, error: "Conta já acompanhada: pause ou remova a fonte em Fontes." };
    }
    if (suggestion.status === input.status) return { ok: true, message: "Nada mudou." };
    await tx`
      update public.source_suggestions set status = ${input.status},
        decided_by = ${input.status === "pending" ? null : input.actor},
        decided_at = ${input.status === "pending" ? null : now}
      where id = ${suggestion.id}`;
    await audit(
      tx,
      input.actor,
      input.status === "dismissed" ? "source_suggestion.dismiss" : "source_suggestion.reopen",
      suggestion.id,
      { status: { from: suggestion.status, to: input.status } },
    );
    return {
      ok: true,
      message:
        input.status === "dismissed"
          ? `@${suggestion.handle} dispensada.`
          : `@${suggestion.handle} voltou para conferir.`,
    };
  });
}

// ---------------------------------------------------------------------------
// Assisted suggestions (Phase 16.4): the admin types who posted a hashtag post
// ---------------------------------------------------------------------------

/** Listing statuses worth finding the account for: on the site or waiting for review. */
const AUTHOR_STATUSES = ["active", "pending_review"];

/**
 * Hashtag listings nobody knows the account of: no @ on the listing, no post
 * from a followed account, no account linked to any of their posts (typed or
 * mentioned in a caption) and at least one hashtag post nobody looked at yet.
 */
const withoutAccount = (sql: Sql | postgres.TransactionSql) => sql`
  l.status = any(${AUTHOR_STATUSES}) and l.contact_ig_username is null
  and exists (
    select 1 from public.listing_sources ls
    join public.raw_posts rp on rp.id = ls.raw_post_id
    join public.sources s on s.id = rp.source_id and s.type = 'ig_hashtag'
    where ls.listing_id = l.id and rp.author_checked_at is null)
  and not exists (
    select 1 from public.listing_sources ls
    join public.raw_posts rp on rp.id = ls.raw_post_id
    join public.sources s on s.id = rp.source_id
    where ls.listing_id = l.id and (s.type <> 'ig_hashtag' or exists (
      select 1 from public.source_suggestion_posts sp where sp.raw_post_id = rp.id)))`;

export interface PostWithoutAccount {
  listingId: string;
  shortId: string;
  status: string;
  title: string;
  priceCents: number | null;
  city: string | null;
  uf: string | null;
  /** The newest hashtag post nobody looked at: the one to open. */
  postId: string;
  permalink: string;
  postedAt: Date | null;
  hashtag: string;
  /** All the hashtag posts of the listing (reposts of the same car). */
  posts: number;
}

export async function listPostsWithoutAccount(sql: Sql, limit = 50): Promise<PostWithoutAccount[]> {
  return sql<PostWithoutAccount[]>`
    select l.id as "listingId", l.short_id as "shortId", l.status,
      'Volvo ' || concat_ws(' ', m.name, coalesce(t.name, l.version_text), l.year_model::text) as title,
      l.price_cents as "priceCents", l.city, l.uf,
      p.id as "postId", p.permalink, p.posted_at as "postedAt", p.hashtag,
      (select count(*)::int from public.listing_sources ls where ls.listing_id = l.id) as posts
    from public.listings l
    left join public.vehicle_models m on m.id = l.model_id
    left join public.vehicle_trims t on t.id = l.trim_id
    join lateral (
      select rp.id, rp.permalink, rp.posted_at, s.handle as hashtag
      from public.listing_sources ls
      join public.raw_posts rp on rp.id = ls.raw_post_id
      join public.sources s on s.id = rp.source_id and s.type = 'ig_hashtag'
      where ls.listing_id = l.id and rp.author_checked_at is null
      order by rp.posted_at desc nulls last, rp.id
      limit 1
    ) p on true
    where ${withoutAccount(sql)}
    order by p.posted_at desc nulls last, l.id
    limit ${limit}`;
}

export async function countPostsWithoutAccount(sql: Sql): Promise<number> {
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.listings l where ${withoutAccount(sql)}`;
  return row?.n ?? 0;
}

/** The hashtag post must belong to the listing; returns the listing's short id. */
async function hashtagPostOf(
  tx: postgres.TransactionSql,
  listingId: string,
  postId: string,
): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(listingId) || !/^[0-9a-f-]{36}$/i.test(postId)) return null;
  const [row] = await tx<{ short_id: string }[]>`
    select l.short_id from public.listings l
    join public.listing_sources ls on ls.listing_id = l.id and ls.raw_post_id = ${postId}
    join public.raw_posts rp on rp.id = ls.raw_post_id
    join public.sources s on s.id = rp.source_id and s.type = 'ig_hashtag'
    where l.id = ${listingId}`;
  return row?.short_id ?? null;
}

/** Marks every hashtag post of the listing as looked at (a new repost brings it back). */
async function markPostsChecked(
  tx: postgres.TransactionSql,
  listingId: string,
  actor: string,
  now: Date,
) {
  await tx`
    update public.raw_posts rp set author_checked_at = ${now}, author_checked_by = ${actor}
    from public.listing_sources ls, public.sources s
    where ls.listing_id = ${listingId} and ls.raw_post_id = rp.id
      and s.id = rp.source_id and s.type = 'ig_hashtag' and rp.author_checked_at is null`;
}

async function auditListing(
  tx: postgres.TransactionSql,
  actor: string,
  action: string,
  listingId: string,
  changes: Record<string, { from: unknown; to: unknown }>,
  note: string,
) {
  await tx`
    insert into public.audit_log (actor, action, entity, entity_id, changes, note)
    values (${actor}, ${action}, 'listing', ${listingId}, ${tx.json(changes as postgres.JSONValue)}, ${note})`;
}

/**
 * "Sugerir": the account the admin read on the post becomes a suggestion (or
 * one more piece of evidence for it). The follow decision is the usual one:
 * "Conferir", then "Acompanhar". A dismissed account goes back to "Para
 * conferir" (the admin is suggesting it again); an account already followed
 * is recorded as such, and its collection takes the post over when it reads it.
 */
export async function suggestFromPost(
  sql: Sql,
  input: { listingId: string; postId: string; handle: string; actor: string; now?: Date },
): Promise<SuggestionResult> {
  const typed = typedHandle(input.handle, site.instagramHandle);
  if ("error" in typed) return { ok: false, error: typed.error };
  const { handle } = typed;
  const now = input.now ?? new Date();
  return sql.begin(async (tx): Promise<SuggestionResult> => {
    const shortId = await hashtagPostOf(tx, input.listingId, input.postId);
    if (!shortId) return { ok: false, error: "Post de hashtag não encontrado neste anúncio." };
    const [blocked] = await tx`
      select 1 from public.blocklist where kind = 'ig_username' and value = ${handle}`;
    if (blocked) return { ok: false, error: `@${handle} está na blocklist.` };
    const [followed] = await tx<{ id: string }[]>`
      select id from public.sources where type = 'ig_business_account' and handle = ${handle}`;

    const [existing] = await tx<{ id: string; status: SuggestionStatus }[]>`
      select id, status from public.source_suggestions where handle = ${handle} for update`;
    let id: string;
    let status: SuggestionStatus;
    if (!existing) {
      status = followed ? "added" : "pending";
      const [row] = await tx<{ id: string }[]>`
        insert into public.source_suggestions
          (handle, status, first_seen_at, last_seen_at, source_id, decided_by, decided_at)
        values (${handle}, ${status}, ${now}, ${now}, ${followed?.id ?? null},
          ${followed ? input.actor : null}, ${followed ? now : null})
        returning id`;
      id = row!.id;
    } else {
      id = existing.id;
      status = followed ? "added" : existing.status === "dismissed" ? "pending" : existing.status;
      await tx`
        update public.source_suggestions set last_seen_at = ${now}, status = ${status},
          source_id = coalesce(${followed?.id ?? null}, source_id),
          decided_by = case when ${status} = 'pending' then null
            when ${status} <> status then ${input.actor} else decided_by end,
          decided_at = case when ${status} = 'pending' then null
            when ${status} <> status then ${now} else decided_at end
        where id = ${id}`;
    }
    await tx`
      insert into public.source_suggestion_posts (suggestion_id, raw_post_id)
      values (${id}, ${input.postId}) on conflict do nothing`;
    await markPostsChecked(tx, input.listingId, input.actor, now);
    await audit(
      tx,
      input.actor,
      "source_suggestion.suggest",
      id,
      { status: { from: existing?.status ?? null, to: status } },
      `Conta informada pelo admin no post do anúncio ${shortId}.`,
    );
    await auditListing(
      tx,
      input.actor,
      "listing.post_author",
      input.listingId,
      { post_author: { from: null, to: `@${handle}` } },
      "Conta de quem postou, lida no post pelo admin.",
    );

    const message =
      status === "added"
        ? `@${handle} já é acompanhada: a coleta dela assume o post quando o ler.`
        : status === "personal"
          ? `@${handle} já foi conferida: a API não lê essa conta (pessoal, com restrição de idade ou inexistente).`
          : existing?.status === "dismissed"
            ? `@${handle} tinha sido dispensada e voltou para conferir.`
            : existing
              ? `@${handle} já estava em Contas sugeridas: o post entrou como mais uma prova.`
              : `@${handle} entrou em Contas sugeridas, para conferir.`;
    return { ok: true, message };
  });
}

/** "Pular": nobody could tell the account (or it is not worth it). A repost brings it back. */
export async function skipPostAuthor(
  sql: Sql,
  input: { listingId: string; postId: string; actor: string; now?: Date },
): Promise<SuggestionResult> {
  const now = input.now ?? new Date();
  return sql.begin(async (tx): Promise<SuggestionResult> => {
    const shortId = await hashtagPostOf(tx, input.listingId, input.postId);
    if (!shortId) return { ok: false, error: "Post de hashtag não encontrado neste anúncio." };
    await markPostsChecked(tx, input.listingId, input.actor, now);
    await auditListing(
      tx,
      input.actor,
      "listing.post_author_skip",
      input.listingId,
      {},
      "Conta de quem postou não informada (pulado na lista de anúncios sem conta).",
    );
    return { ok: true, message: `Anúncio ${shortId} saiu da lista.` };
  });
}
