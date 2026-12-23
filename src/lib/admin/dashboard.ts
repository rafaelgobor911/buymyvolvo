/**
 * Admin home: counts and the alerts that need attention. Receives `sql` by
 * parameter.
 */
import type postgres from "postgres";

import { followupCounts } from "./followups";
import { contactSpikes } from "./leads-report";

type Sql = postgres.Sql;

export interface DashboardAlert {
  tone: "warning" | "error";
  text: string;
  href?: string;
}

export interface Dashboard {
  pending: number;
  active: number;
  newToday: number;
  /** Confirmed contacts (Phase 18). */
  leads7d: number;
  clicks7d: number;
  /** Clicks sent back to the listing page in 7 days (no contact, no phone), bots apart. */
  bounced7d: number;
  /** Sellers to ask whether the car was sold (Acompanhamento). */
  followupDue: number;
  /** Sales to buyers who came through the site, reported in the last 30 days. */
  soldViaSite30d: number;
  alerts: DashboardAlert[];
}

export async function loadDashboard(sql: Sql): Promise<Dashboard> {
  const [counts] = await sql<
    {
      pending: number;
      active: number;
      new_today: number;
      leads: number;
      clicks: number;
      bounced: number;
      sold_via_site: number;
    }[]
  >`
    select
      (select count(*)::int from public.listings where status = 'pending_review') as pending,
      (select count(*)::int from public.listings where status = 'active') as active,
      (select count(*)::int from public.listings where created_at > now() - interval '24 hours') as new_today,
      (select count(*)::int from public.leads
        where confirmed and created_at > now() - interval '7 days') as leads,
      (select coalesce(sum(click_count), 0)::int from public.leads
        where confirmed and created_at > now() - interval '7 days') as clicks,
      (select coalesce(sum(count), 0)::int from public.contact_bounces_daily
        where reason <> 'bot' and day > (now() at time zone 'America/Sao_Paulo')::date - 7) as bounced,
      (select count(*)::int from public.leads where outcome = 'sold_via_site'
        and outcome_reported_at > now() - interval '30 days') as sold_via_site`;
  const followups = await followupCounts(sql);

  const alerts: DashboardAlert[] = [];

  const [steps] = await sql<{ authorized: number }[]>`
    select count(*) filter (where o.status = 'authorized')::int as authorized
    from public.listings l
    left join public.listing_outreach o on o.listing_id = l.id
    where l.status = 'pending_review'`;
  if (steps && steps.authorized > 0) {
    alerts.push({
      tone: "warning",
      text: `${steps.authorized} anúncio(s) cadastrado(s) ou autorizado(s) pelo vendedor esperando a sua aprovação.`,
      href: "/admin/moderacao?etapa=autorizados",
    });
  }
  if (followups.due > 0) {
    alerts.push({
      tone: "warning",
      text: `${followups.due} vendedor(es) para perguntar se a venda saiu.`,
      href: "/admin/acompanhamento",
    });
  }
  for (const spike of await contactSpikes(sql)) {
    const zone = { timeZone: "America/Sao_Paulo" } as const;
    const date = spike.hour.toLocaleDateString("pt-BR", {
      ...zone,
      day: "2-digit",
      month: "2-digit",
    });
    const hour = spike.hour.toLocaleString("pt-BR", { ...zone, hour: "2-digit", hour12: false });
    alerts.push({
      tone: "warning",
      text: `Pico de contatos: ${spike.contacts} em uma hora (${date}, a partir das ${hour}h). Confira em Leads se são pessoas.`,
      href: "/admin/leads?dias=7",
    });
  }
  if (counts!.pending > 0) {
    alerts.push({
      tone: "warning",
      text: `${counts!.pending} anúncio(s) em moderação.`,
      href: "/admin/moderacao",
    });
  }

  // Alerts and failures from each job's latest real run (dry runs do not count).
  const runs = await sql<
    {
      job_name: string;
      status: string;
      error: string | null;
      alerts: string[] | null;
      started_at: Date;
    }[]
  >`
    select distinct on (job_name) job_name, status, error, stats->'alerts' as alerts, started_at
    from public.job_runs
    where not dry_run and started_at > now() - interval '3 days' and status <> 'skipped'
    order by job_name, started_at desc`;
  for (const run of runs) {
    if (run.status === "failed") {
      alerts.push({
        tone: "error",
        text: `O job ${run.job_name} falhou: ${run.error ?? "erro sem mensagem"}`,
        href: `/admin/jobs?job=${run.job_name}`,
      });
    }
    for (const text of run.alerts ?? []) {
      alerts.push({ tone: "warning", text, href: `/admin/jobs?job=${run.job_name}` });
    }
  }

  const failing = await sql<{ handle: string; type: string; last_error: string | null }[]>`
    select handle, type, last_error from public.sources
    where active and consecutive_failures >= 3 order by handle`;
  for (const s of failing) {
    const name = s.type === "ig_hashtag" ? `#${s.handle}` : `@${s.handle}`;
    alerts.push({
      tone: "error",
      text: `A fonte ${name} falhou 3 vezes seguidas: ${s.last_error ?? ""}`.trim(),
      href: "/admin/fontes",
    });
  }

  const [budget] = await sql<{ used: number; max: number }[]>`
    select count(distinct hashtag)::int as used,
      coalesce((select (value #>> '{}')::int from public.app_settings where key = 'hashtag_budget_max'), 25) as max
    from public.hashtag_budget where window_started_at > now() - interval '7 days'`;
  if (budget && budget.used >= budget.max - 2) {
    alerts.push({
      tone: "warning",
      text: `Orçamento de hashtags: ${budget.used} de ${budget.max} usadas nos últimos 7 dias.`,
      href: "/admin/fontes",
    });
  }

  const [suggested] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.source_suggestions where status = 'pending'`;
  if (suggested && suggested.n > 0) {
    alerts.push({
      tone: "warning",
      text: `${suggested.n} conta(s) sugerida(s) para conferir (citadas em anúncios de hashtag).`,
      href: "/admin/fontes/sugeridas",
    });
  }

  const [claims] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.listing_claims where status = 'pending'`;
  if (claims && claims.n > 0) {
    alerts.push({
      tone: "warning",
      text: `${claims.n} reivindicação(ões) de anúncio esperando confirmação.`,
      href: "/admin/reivindicacoes",
    });
  }

  const [removals] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.removal_requests where status = 'pending'`;
  if (removals && removals.n > 0) {
    alerts.push({
      tone: "error",
      text: `${removals.n} pedido(s) de remoção para confirmar (prazo de 48h).`,
      href: "/admin/remocoes",
    });
  }

  return {
    pending: counts!.pending,
    active: counts!.active,
    newToday: counts!.new_today,
    leads7d: counts!.leads,
    clicks7d: counts!.clicks,
    bounced7d: counts!.bounced,
    followupDue: followups.due,
    soldViaSite30d: counts!.sold_via_site,
    alerts,
  };
}
