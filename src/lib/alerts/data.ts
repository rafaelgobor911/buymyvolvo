/**
 * Search alerts in the database. Receives `sql` by parameter and does not
 * import `server-only` (like the jobs): the same code runs in Next, the CLI
 * and the tests. The table is private (no grants to anon); the e-mail serves
 * only the alerts and goes away with the alert.
 */
import type postgres from "postgres";
import { z } from "zod";

import { numberSetting } from "@/lib/jobs/runner";
import { getModel } from "@/lib/taxonomy";

import {
  ALERT_CONFIRM_HOURS,
  ALERT_MAX_PER_EMAIL,
  ALERT_VALID_MONTHS,
  type AlertParams,
  type AlertSource,
} from "./filters";

type Sql = postgres.Sql;

export interface AlertRow {
  id: string;
  email: string;
  filters: AlertParams;
  source: AlertSource;
  created_at: Date;
  confirmation_sent_at: Date | null;
  confirmed_at: Date | null;
  checked_until: Date | null;
  expires_at: Date | null;
  renewal_sent_at: Date | null;
  last_sent_at: Date | null;
  sent_count: number;
}

/** Minimum time between two confirmation e-mails for the same alert. */
const RESEND_CONFIRMATION_MINUTES = 10;
const emailSchema = z.email().max(254);

export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return emailSchema.safeParse(email).success ? email : null;
}

export type CreateAlertOutcome =
  | { ok: true; status: "created" | "pending" | "active" }
  | {
      ok: false;
      code: "invalid_email" | "rate_limited" | "too_many" | "send_failed";
      error: string;
    };

/**
 * Creates an alert waiting for confirmation and sends the confirmation e-mail
 * (inside the transaction: if the e-mail fails, nothing is kept). Asking again
 * for an existing alert re-sends the e-mail (at most every 10 minutes), and an
 * active one gets an "already active" e-mail, so the page never reveals
 * whether an address already has alerts.
 */
export async function createAlert(
  sql: Sql,
  input: {
    email: string;
    params: AlertParams;
    source: AlertSource;
    ipHash: string | null;
    now: Date;
  },
  send: (alert: AlertRow, kind: "confirm" | "already_active") => Promise<void>,
): Promise<CreateAlertOutcome> {
  const email = normalizeEmail(input.email);
  if (!email) return { ok: false, code: "invalid_email", error: "Confira o e-mail." };

  if (input.ipHash) {
    const perDay = await numberSetting(sql, "search_alerts_per_day", 5);
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.search_alerts
      where ip_hash = ${input.ipHash}
        and created_at > ${input.now}::timestamptz - interval '24 hours'`;
    if (perDay > 0 && n >= perDay) {
      return {
        ok: false,
        code: "rate_limited",
        error: "Muitos alertas criados neste aparelho hoje. Tente de novo amanhã.",
      };
    }
  }

  try {
    return await sql.begin(async (tx) => {
      // One alert per address at a time from here on (concurrent requests wait).
      await tx`select pg_advisory_xact_lock(hashtext(${`search_alert:${email}`}))`;
      const [existing] = await tx<AlertRow[]>`
        select * from public.search_alerts
        where email = ${email} and filters = ${tx.json(input.params)}`;

      if (existing) {
        const active =
          existing.confirmed_at && existing.expires_at && existing.expires_at > input.now;
        const recent =
          existing.confirmation_sent_at &&
          input.now.getTime() - existing.confirmation_sent_at.getTime() <
            RESEND_CONFIRMATION_MINUTES * 60_000;
        if (!recent) {
          // A pending (or lapsed) alert starts a new confirmation window.
          await (active
            ? tx`
                update public.search_alerts set confirmation_sent_at = ${input.now}
                where id = ${existing.id}`
            : tx`
                update public.search_alerts
                set confirmation_sent_at = ${input.now}, created_at = ${input.now},
                  confirmed_at = null, checked_until = null, expires_at = null,
                  renewal_sent_at = null
                where id = ${existing.id}`);
          await send(existing, active ? "already_active" : "confirm");
        }
        return { ok: true, status: active ? "active" : "pending" } as const;
      }

      const [{ n }] = await tx<{ n: number }[]>`
        select count(*)::int as n from public.search_alerts where email = ${email}`;
      if (n >= ALERT_MAX_PER_EMAIL) {
        return {
          ok: false,
          code: "too_many",
          error: `Este e-mail já tem ${ALERT_MAX_PER_EMAIL} alertas. Cancele um deles pelo link de qualquer e-mail de alerta para criar outro.`,
        } as const;
      }
      const [created] = await tx<AlertRow[]>`
        insert into public.search_alerts
          (email, filters, source, ip_hash, created_at, confirmation_sent_at)
        values (${email}, ${tx.json(input.params)}, ${input.source}, ${input.ipHash},
          ${input.now}, ${input.now})
        returning *`;
      await send(created!, "confirm");
      return { ok: true, status: "created" } as const;
    });
  } catch (error) {
    console.error("[alerts] confirmation e-mail failed:", (error as Error).message);
    return {
      ok: false,
      code: "send_failed",
      error: "Não conseguimos enviar o e-mail agora. Tente de novo em alguns minutos.",
    };
  }
}

export async function getAlert(sql: Sql, id: string): Promise<AlertRow | null> {
  const [row] = await sql<AlertRow[]>`select * from public.search_alerts where id = ${id}`;
  return row ?? null;
}

/** The alert behind a link and the other alerts of the same address. */
export async function alertsOfSameEmail(sql: Sql, id: string): Promise<AlertRow[]> {
  return sql<AlertRow[]>`
    select a.* from public.search_alerts a
    where a.email = (select email from public.search_alerts where id = ${id})
    order by a.created_at, a.id`;
}

export type ConfirmOutcome = "confirmed" | "already" | "expired" | "not_found";

/** Confirms within the 48-hour window; listings published from now on count. */
export async function confirmAlert(sql: Sql, id: string, now: Date): Promise<ConfirmOutcome> {
  const [row] = await sql<{ confirmed_at: Date | null; created_at: Date }[]>`
    select confirmed_at, created_at from public.search_alerts where id = ${id}`;
  if (!row) return "not_found";
  if (row.confirmed_at) return "already";
  if (now.getTime() - row.created_at.getTime() > ALERT_CONFIRM_HOURS * 3_600_000) return "expired";
  await sql`
    update public.search_alerts
    set confirmed_at = ${now}, checked_until = ${now},
      expires_at = ${now}::timestamptz + make_interval(months => ${ALERT_VALID_MONTHS})
    where id = ${id} and confirmed_at is null`;
  return "confirmed";
}

/** Keeps a confirmed alert for another full period from now. */
export async function renewAlert(sql: Sql, id: string, now: Date): Promise<boolean> {
  const rows = await sql`
    update public.search_alerts
    set expires_at = ${now}::timestamptz + make_interval(months => ${ALERT_VALID_MONTHS}),
      renewal_sent_at = null
    where id = ${id} and confirmed_at is not null
    returning id`;
  return rows.length === 1;
}

/** Cancelling deletes the alert (and, with the last alert, the address). */
export async function deleteAlert(sql: Sql, id: string): Promise<boolean> {
  const rows = await sql`delete from public.search_alerts where id = ${id} returning id`;
  return rows.length === 1;
}

/** Every alert of the address behind this alert. */
export async function deleteAlertsOfSameEmail(sql: Sql, id: string): Promise<number> {
  const rows = await sql`
    delete from public.search_alerts
    where email = (select email from public.search_alerts where id = ${id})
    returning id`;
  return rows.length;
}

// ---------------------------------------------------------------------------
// Admin: demand counts (no addresses) and deletion on request
// ---------------------------------------------------------------------------

export interface AlertDemand {
  active: number;
  pending: number;
  emails: number;
  byModel: Array<{ label: string; count: number }>;
  byUf: Array<{ uf: string; count: number }>;
}

/** What buyers are waiting for: active alerts by model and by state. */
export async function alertDemand(sql: Sql, now: Date): Promise<AlertDemand> {
  const rows = await sql<{ filters: AlertParams; active: boolean; email: string }[]>`
    select filters, email,
      (confirmed_at is not null and expires_at > ${now}) as active
    from public.search_alerts`;
  const active = rows.filter((r) => r.active);
  const tally = (keys: string[]) => {
    const counts = new Map<string, number>();
    for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"));
  };
  const modelOf = (f: AlertParams) => {
    const ids = (f.modelo ?? "").split(",").filter(Boolean);
    // Variants come with their parent (V40 brings V40 Cross Country): count the parent.
    const base = ids.find((id) => !getModel(id)?.parentId) ?? ids[0];
    return base ? (getModel(base)?.name ?? base) : "Qualquer modelo";
  };
  return {
    active: active.length,
    pending: rows.filter((r) => !r.active).length,
    emails: new Set(active.map((r) => r.email)).size,
    byModel: tally(active.map((r) => modelOf(r.filters))).map(([label, count]) => ({
      label,
      count,
    })),
    byUf: tally(active.map((r) => r.filters.uf ?? "Qualquer estado")).map(([uf, count]) => ({
      uf,
      count,
    })),
  };
}

/** Deletes every alert of an address (data subject request); the log keeps no address. */
export async function deleteAlertsByEmail(
  sql: Sql,
  rawEmail: string,
  actor: string,
): Promise<number | null> {
  const email = normalizeEmail(rawEmail);
  if (!email) return null;
  return sql.begin(async (tx) => {
    const rows = await tx`delete from public.search_alerts where email = ${email} returning id`;
    await tx`
      insert into public.audit_log (actor, action, entity, entity_id, changes, note)
      values (${actor}, 'search_alert.delete_by_email', 'search_alert', null,
        ${tx.json({ deleted: rows.length })}, 'Pedido do titular (e-mail não registrado)')`;
    return rows.length;
  });
}
