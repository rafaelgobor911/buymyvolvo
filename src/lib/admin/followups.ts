/**
 * Follow-up with sellers (Phase 14b): contacts from a few days ago, grouped by
 * seller, the record of when the admin asked, and the answer (which sets
 * leads.outcome and, for a sale, marks the listing sold). Receives `sql` by
 * parameter; writes go to audit_log on the listing.
 */
import type postgres from "postgres";

import {
  type AnswerResult,
  DEFAULT_FOLLOWUP_AFTER_DAYS,
  FOLLOWUP_MAX_AGE_DAYS,
  type FollowupResult,
  formatPhoneBR,
  isAnswerResult,
  RESULT_LABELS,
} from "@/lib/leads/followup";

type Sql = postgres.Sql;
type Tx = postgres.TransactionSql;

export type FollowupTab = "perguntar" | "esperando" | "respondidos";
export const FOLLOWUP_TABS: FollowupTab[] = ["perguntar", "esperando", "respondidos"];
export const followupTab = (value: unknown): FollowupTab =>
  FOLLOWUP_TABS.includes(value as FollowupTab) ? (value as FollowupTab) : "perguntar";

export type ContactChannel = "whatsapp" | "instagram";

export interface FollowupLead {
  id: string;
  refCode: string;
  channel: ContactChannel;
  createdAt: Date;
  clicks: number;
  outcome: string;
  askedAt: Date | null;
  askedChannel: ContactChannel | null;
  result: FollowupResult | null;
  answeredAt: Date | null;
  note: string | null;
}

export interface FollowupListing {
  id: string;
  shortId: string;
  slug: string;
  status: string;
  /** "Volvo XC60 T8 R-Design 2020" */
  title: string;
  soldViaSite: boolean | null;
  leads: FollowupLead[];
}

export interface FollowupGroup {
  /** The seller's WhatsApp, else their @, else the listing (no contact). */
  key: string;
  name: string;
  phone: string | null;
  igUsername: string | null;
  /** How to ask: WhatsApp when the listing has a phone, else the Instagram Direct. */
  channel: ContactChannel | null;
  oldestLeadAt: Date;
  lastAskedAt: Date | null;
  lastAnsweredAt: Date | null;
  listings: FollowupListing[];
}

export interface FollowupRow {
  lead_id: string;
  ref_code: string;
  channel: ContactChannel;
  created_at: Date;
  click_count: number;
  outcome: string;
  asked_at: Date | null;
  asked_channel: ContactChannel | null;
  result: FollowupResult | null;
  answered_at: Date | null;
  note: string | null;
  listing_id: string;
  short_id: string;
  slug: string;
  status: string;
  title: string;
  sold_via_site: boolean | null;
  phone: string | null;
  ig_username: string | null;
  seller_name: string | null;
}

export async function followupAfterDays(sql: Sql | Tx): Promise<number> {
  const [row] = await sql<{ days: number | null }[]>`
    select (value #>> '{}')::int as days from public.app_settings
    where key = 'lead_followup_after_days'`;
  const days = row?.days;
  return typeof days === "number" && days >= 0 ? days : DEFAULT_FOLLOWUP_AFTER_DAYS;
}

/** Listings whose contacts can be asked about: on the site, sold or expired. */
const ASKABLE_STATUSES = ["active", "sold", "expired"];

/**
 * Contacts waiting for the question: confirmed clicks (Phase 18), old enough
 * (but not too old), no answer from the seller yet (leads.outcome) and never
 * asked. Leads routed to Buy My Volvo in the intermediated model (Phase 8a,
 * routed_to) did not reach the seller.
 */
const dueWhere = (sql: Sql | Tx, afterDays: number) => sql`
  f.lead_id is null
  and ld.confirmed
  and ld.routed_to is null
  and ld.outcome = 'unknown'
  and l.status = any(${ASKABLE_STATUSES})
  and ld.created_at <= now() - make_interval(days => ${afterDays}::int)
  and ld.created_at > now() - make_interval(days => ${FOLLOWUP_MAX_AGE_DAYS}::int)`;

/** The group key in SQL, the same as `groupKey` below. */
const GROUP_KEY = (sql: Sql | Tx) => sql`
  coalesce(l.contact_phone_e164,
    '@' || lower(coalesce(l.contact_ig_username, src.ig_username)),
    'anuncio:' || l.id::text)`;

const FROM = (sql: Sql | Tx) => sql`
  from public.leads ld
  join public.listings l on l.id = ld.listing_id
  join public.vehicle_models m on m.id = l.model_id
  left join public.vehicle_engines e on e.id = l.engine_id
  left join public.vehicle_trims t on t.id = l.trim_id
  left join public.sellers s on s.id = l.seller_id
  left join lateral (
    select rp.ig_username from public.listing_sources ls
    join public.raw_posts rp on rp.id = ls.raw_post_id
    where ls.listing_id = l.id
    order by ls.is_primary desc, ls.created_at limit 1
  ) src on true
  left join public.lead_followups f on f.lead_id = ld.id`;

export async function followupRows(sql: Sql, tab: FollowupTab): Promise<FollowupRow[]> {
  const afterDays = await followupAfterDays(sql);
  const where =
    tab === "perguntar"
      ? dueWhere(sql, afterDays)
      : tab === "esperando"
        ? sql`f.asked_at is not null and f.result is null`
        : sql`f.result is not null and f.answered_at > now() - interval '60 days'`;
  return sql<FollowupRow[]>`
    select ld.id as lead_id, ld.ref_code, ld.channel, ld.created_at, ld.click_count, ld.outcome,
      f.asked_at, f.asked_channel, f.result, f.answered_at, f.note,
      l.id as listing_id, l.short_id, l.slug, l.status, l.sold_via_site,
      'Volvo ' || concat_ws(' ', m.name, e.name, coalesce(t.name, l.version_text), l.year_model::text) as title,
      l.contact_phone_e164 as phone,
      lower(coalesce(l.contact_ig_username, src.ig_username)) as ig_username,
      s.display_name as seller_name
    ${FROM(sql)}
    where ${where}
    order by ld.created_at, ld.id
    limit 500`;
}

/** Same rule as GROUP_KEY: WhatsApp, then @, then the listing. */
export const groupKey = (row: Pick<FollowupRow, "phone" | "ig_username" | "listing_id">) =>
  row.phone ?? (row.ig_username ? `@${row.ig_username}` : `anuncio:${row.listing_id}`);

const latest = (dates: (Date | null)[]): Date | null =>
  dates.reduce<Date | null>((max, d) => (d && (!max || d > max) ? d : max), null);

/** Groups the rows by seller, listings and leads in the order of the rows. */
export function groupFollowups(rows: FollowupRow[]): FollowupGroup[] {
  const groups = new Map<string, FollowupGroup>();
  for (const row of rows) {
    const key = groupKey(row);
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        name:
          row.seller_name ??
          (row.ig_username
            ? `@${row.ig_username}`
            : row.phone
              ? formatPhoneBR(row.phone)
              : "Sem contato"),
        phone: row.phone,
        igUsername: row.ig_username,
        channel: row.phone ? "whatsapp" : row.ig_username ? "instagram" : null,
        oldestLeadAt: row.created_at,
        lastAskedAt: null,
        lastAnsweredAt: null,
        listings: [],
      };
      groups.set(key, group);
    }
    let listing = group.listings.find((l) => l.id === row.listing_id);
    if (!listing) {
      listing = {
        id: row.listing_id,
        shortId: row.short_id,
        slug: row.slug,
        status: row.status,
        title: row.title,
        soldViaSite: row.sold_via_site,
        leads: [],
      };
      group.listings.push(listing);
    }
    listing.leads.push({
      id: row.lead_id,
      refCode: row.ref_code,
      channel: row.channel,
      createdAt: row.created_at,
      clicks: row.click_count,
      outcome: row.outcome,
      askedAt: row.asked_at,
      askedChannel: row.asked_channel,
      result: row.result,
      answeredAt: row.answered_at,
      note: row.note,
    });
    if (row.created_at < group.oldestLeadAt) group.oldestLeadAt = row.created_at;
    group.lastAskedAt = latest([group.lastAskedAt, row.asked_at]);
    group.lastAnsweredAt = latest([group.lastAnsweredAt, row.answered_at]);
  }
  return [...groups.values()];
}

export async function followupGroups(sql: Sql, tab: FollowupTab): Promise<FollowupGroup[]> {
  const groups = groupFollowups(await followupRows(sql, tab));
  if (tab === "respondidos") {
    return groups.sort(
      (a, b) => (b.lastAnsweredAt?.getTime() ?? 0) - (a.lastAnsweredAt?.getTime() ?? 0),
    );
  }
  return groups;
}

export interface FollowupCounts {
  /** Sellers to ask (groups in "Para perguntar"). */
  due: number;
  /** Sellers asked, without an answer. */
  waiting: number;
}

export async function followupCounts(sql: Sql): Promise<FollowupCounts> {
  const afterDays = await followupAfterDays(sql);
  const [row] = await sql<FollowupCounts[]>`
    select
      count(distinct ${GROUP_KEY(sql)}) filter (where ${dueWhere(sql, afterDays)})::int as due,
      count(distinct ${GROUP_KEY(sql)})
        filter (where f.asked_at is not null and f.result is null)::int as waiting
    ${FROM(sql)}`;
  return row ?? { due: 0, waiting: 0 };
}

export interface FollowupStats {
  days: number;
  /** Listings asked about in the period. */
  asked: number;
  /** Listings with an answer from the seller (no_answer and dismissed do not count). */
  answered: number;
  soldViaSite: number;
  soldOther: number;
  available: number;
  /** The seller found no message with the code (Phase 18). */
  notReceived: number;
  noAnswer: number;
}

/** Per listing, by the latest answer of its contacts in the period. */
export async function followupStats(sql: Sql, days = 90): Promise<FollowupStats> {
  const [row] = await sql<Omit<FollowupStats, "days">[]>`
    with f as (
      select distinct on (ld.listing_id) ld.listing_id, f.result
      from public.lead_followups f
      join public.leads ld on ld.id = f.lead_id
      where f.asked_at > now() - make_interval(days => ${days}::int)
      order by ld.listing_id, f.answered_at desc nulls last
    )
    select count(*)::int as asked,
      count(*) filter (where result in ('sold_via_site', 'sold_other', 'available', 'not_received'))::int as answered,
      count(*) filter (where result = 'sold_via_site')::int as "soldViaSite",
      count(*) filter (where result = 'sold_other')::int as "soldOther",
      count(*) filter (where result = 'available')::int as available,
      count(*) filter (where result = 'not_received')::int as "notReceived",
      count(*) filter (where result = 'no_answer')::int as "noAnswer"
    from f`;
  return {
    days,
    ...(row ?? {
      asked: 0,
      answered: 0,
      soldViaSite: 0,
      soldOther: 0,
      available: 0,
      notReceived: 0,
      noAnswer: 0,
    }),
  };
}

export type FollowupResultState = { ok: true; changed: number } | { ok: false; error: string };

const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

interface LeadInfo {
  id: string;
  ref_code: string;
  listing_id: string;
  outcome: string;
  routed_to: string | null;
  result: FollowupResult | null;
}

async function loadLeads(tx: Tx, leadIds: string[]): Promise<LeadInfo[]> {
  const ids = [...new Set(leadIds)].filter(isUuid);
  if (ids.length === 0) return [];
  return tx<LeadInfo[]>`
    select ld.id, ld.ref_code, ld.listing_id, ld.outcome, ld.routed_to, f.result
    from public.leads ld
    left join public.lead_followups f on f.lead_id = ld.id
    where ld.id = any(${ids}::uuid[])
    order by ld.created_at
    for update of ld`;
}

async function audit(
  tx: Tx,
  entry: {
    actor: string;
    action: string;
    listingId: string;
    changes: object;
    note?: string | null;
  },
) {
  await tx`
    insert into public.audit_log (actor, action, entity, entity_id, changes, note)
    values (${entry.actor}, ${entry.action}, 'listing', ${entry.listingId},
      ${tx.json(entry.changes as postgres.JSONValue)}, ${entry.note ?? null})`;
}

const byListing = (leads: LeadInfo[]) => {
  const map = new Map<string, LeadInfo[]>();
  for (const lead of leads) map.set(lead.listing_id, [...(map.get(lead.listing_id) ?? []), lead]);
  return map;
};

/**
 * The admin asked the seller (opened the WhatsApp or the Direct with the
 * message). Asking again updates the time; answered contacts are left alone.
 */
export async function markAsked(
  sql: Sql,
  input: { leadIds: string[]; channel: ContactChannel; actor: string },
): Promise<FollowupResultState> {
  if (input.channel !== "whatsapp" && input.channel !== "instagram") {
    return { ok: false, error: "Canal inválido." };
  }
  return sql.begin(async (tx) => {
    const leads = (await loadLeads(tx, input.leadIds)).filter(
      (lead) => !lead.routed_to && !lead.result,
    );
    if (leads.length === 0) return { ok: false, error: "Nenhum contato para perguntar." };
    await tx`
      insert into public.lead_followups (lead_id, asked_at, asked_by, asked_channel)
      select id, now(), ${input.actor}, ${input.channel} from unnest(${leads.map((l) => l.id)}::uuid[]) as id
      on conflict (lead_id) do update set
        asked_at = excluded.asked_at, asked_by = excluded.asked_by, asked_channel = excluded.asked_channel
      where public.lead_followups.result is null`;
    for (const [listingId, group] of byListing(leads)) {
      await audit(tx, {
        actor: input.actor,
        action: "lead.followup_ask",
        listingId,
        changes: { leads: group.map((l) => l.ref_code), channel: input.channel },
      });
    }
    return { ok: true, changed: leads.length };
  });
}

/** Leaves the contacts out of the follow-up without asking (a test click, a seller who asked not to be contacted). */
export async function dismissFollowups(
  sql: Sql,
  input: { leadIds: string[]; actor: string; note?: string | null },
): Promise<FollowupResultState> {
  const note = input.note?.trim().slice(0, 500) || null;
  return sql.begin(async (tx) => {
    const leads = (await loadLeads(tx, input.leadIds)).filter((lead) => !lead.result);
    if (leads.length === 0) return { ok: false, error: "Nenhum contato para dispensar." };
    await tx`
      insert into public.lead_followups (lead_id, result, answered_at, answered_by, note)
      select id, 'dismissed', now(), ${input.actor}, ${note}
      from unnest(${leads.map((l) => l.id)}::uuid[]) as id
      on conflict (lead_id) do update set
        result = 'dismissed', answered_at = now(), answered_by = excluded.answered_by, note = excluded.note
      where public.lead_followups.result is null`;
    for (const [listingId, group] of byListing(leads)) {
      await audit(tx, {
        actor: input.actor,
        action: "lead.followup_dismiss",
        listingId,
        changes: { leads: group.map((l) => l.ref_code) },
        note,
      });
    }
    return { ok: true, changed: leads.length };
  });
}

export interface ListingAnswer {
  listingId: string;
  result: AnswerResult;
  /** With sold_via_site: the contact that bought (required when the listing has several). */
  soldLeadId?: string | null;
}

/**
 * Records the seller's answer, per listing. A sale sets the outcome of the
 * listing's contacts (the buyer's lead sold_via_site, the others not_sold) and
 * marks the listing sold; "still for sale" and "no answer" leave the outcome
 * unknown. Outcomes the seller already reported in the panel are kept.
 */
export async function recordAnswers(
  sql: Sql,
  input: { leadIds: string[]; answers: ListingAnswer[]; actor: string; note?: string | null },
): Promise<FollowupResultState> {
  const note = input.note?.trim().slice(0, 500) || null;
  if (input.answers.length === 0) return { ok: false, error: "Escolha uma resposta." };
  for (const answer of input.answers) {
    if (!isAnswerResult(answer.result)) return { ok: false, error: "Resposta inválida." };
  }
  return sql.begin(async (tx) => {
    const listings = byListing(
      (await loadLeads(tx, input.leadIds)).filter((lead) => !lead.routed_to),
    );
    // Validate everything before writing.
    const plan: { answer: ListingAnswer; leads: LeadInfo[]; sold: LeadInfo | null }[] = [];
    for (const answer of input.answers) {
      const leads = listings.get(answer.listingId);
      if (!leads) return { ok: false, error: "Contato não encontrado para este anúncio." };
      let sold: LeadInfo | null = null;
      if (answer.result === "sold_via_site") {
        sold = answer.soldLeadId
          ? (leads.find((l) => l.id === answer.soldLeadId) ?? null)
          : leads.length === 1
            ? leads[0]!
            : null;
        if (!sold) return { ok: false, error: "Diga qual contato comprou o carro." };
      }
      plan.push({ answer, leads, sold });
    }

    for (const { answer, leads, sold } of plan) {
      const ids = leads.map((l) => l.id);
      await tx`
        insert into public.lead_followups (lead_id, asked_at, asked_by, result, answered_at, answered_by, note)
        select id, now(), ${input.actor}, ${answer.result}, now(), ${input.actor}, ${note}
        from unnest(${ids}::uuid[]) as id
        on conflict (lead_id) do update set
          asked_at = coalesce(public.lead_followups.asked_at, excluded.asked_at),
          asked_by = coalesce(public.lead_followups.asked_by, excluded.asked_by),
          result = excluded.result, answered_at = excluded.answered_at,
          answered_by = excluded.answered_by, note = excluded.note`;

      const isSale = answer.result === "sold_via_site" || answer.result === "sold_other";
      if (isSale) {
        await tx`
          update public.leads set
            outcome = case when id = ${sold?.id ?? null}::uuid then 'sold_via_site' else 'not_sold' end,
            outcome_reported_at = now()
          where id = any(${ids}::uuid[]) and outcome = 'unknown'`;
        const [listing] = await tx<{ status: string; sold_via_site: boolean | null }[]>`
          select status, sold_via_site from public.listings where id = ${answer.listingId} for update`;
        const viaSite = answer.result === "sold_via_site";
        await tx`
          update public.listings set
            status = case when status in ('active', 'expired') then 'sold' else status end,
            sold_at = case when status in ('active', 'expired') then coalesce(sold_at, now()) else sold_at end,
            sold_via_site = ${viaSite}
          where id = ${answer.listingId}`;
        if (listing && ["active", "expired"].includes(listing.status)) {
          await audit(tx, {
            actor: input.actor,
            action: "listing.status",
            listingId: answer.listingId,
            changes: { status: { from: listing.status, to: "sold" } },
            note: `Acompanhamento: ${RESULT_LABELS[answer.result]}`,
          });
        }
      }
      await audit(tx, {
        actor: input.actor,
        action: "lead.followup_answer",
        listingId: answer.listingId,
        changes: {
          result: answer.result,
          leads: leads.map((l) => l.ref_code),
          ...(sold ? { sold_lead: sold.ref_code } : {}),
        },
        note,
      });
    }
    return { ok: true, changed: plan.length };
  });
}
