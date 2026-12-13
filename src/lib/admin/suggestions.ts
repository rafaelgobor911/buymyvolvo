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
          'Conta sugerida (citada em anúncios de hashtag).')`;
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
