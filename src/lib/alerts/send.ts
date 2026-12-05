/**
 * Job `send-search-alerts` (hourly): for each confirmed alert, the listings
 * published since its last run that match its search (the same WHERE as the
 * site, run as `anon`, so only what the public sees) go out in one e-mail.
 * It also sends renewal notices, deletes alerts that were never confirmed
 * (48 h) or that ended (6 months without renewal), and clears the device
 * hashes after 24 hours. A dry run counts without sending.
 */
import type { JobDeps } from "@/lib/jobs/deps";
import type { JobContext, JobResult } from "@/lib/jobs/runner";
import { formatKm, formatPlace, formatPrice, formatYears } from "@/lib/listings/format";
import { searchWhere } from "@/lib/search/where";
import { site } from "@/lib/site";

import type { AlertRow } from "./data";
import { type AlertEmailListing, matchesEmail, renewalEmail } from "./email";
import {
  ALERT_CONFIRM_HOURS,
  ALERT_MAX_LISTINGS,
  ALERT_RENEWAL_NOTICE_DAYS,
  ALERT_VALID_MONTHS,
  alertFilters,
  alertLabel,
} from "./filters";
import { alertLinks, alertListingUrl, alertSearchUrl, unsubscribeHeaders } from "./links";

/** Listings approved in the last minutes may still be committing: leave them for the next run. */
const SETTLE_MS = 2 * 60_000;
/** Stop starting new e-mails after this; the rest go in the next run. */
const BUDGET_MS = 200_000;

interface MatchRow {
  slug: string;
  model_name: string;
  engine_name: string | null;
  trim_name: string | null;
  year_fab: number | null;
  year_model: number | null;
  km: number | null;
  price_cents: string | null;
  city: string | null;
  uf: string | null;
  cover_path: string | null;
  total: number;
}

export async function sendSearchAlerts(ctx: JobContext, deps: JobDeps): Promise<JobResult> {
  const started = Date.now();
  const windowEnd = new Date(ctx.now.getTime() - SETTLE_MS);

  const cleanup = await ctx.write(async (tx) => {
    const unconfirmed = await tx`
      delete from public.search_alerts
      where confirmed_at is null
        and created_at < ${ctx.now}::timestamptz - make_interval(hours => ${ALERT_CONFIRM_HOURS})
      returning id`;
    const ended = await tx`
      delete from public.search_alerts
      where confirmed_at is not null and expires_at <= ${ctx.now}
      returning id`;
    await tx`
      update public.search_alerts set ip_hash = null
      where ip_hash is not null and created_at < ${ctx.now}::timestamptz - interval '24 hours'`;
    return { unconfirmed: unconfirmed.length, ended: ended.length };
  });

  const alerts = await ctx.sql<AlertRow[]>`
    select * from public.search_alerts
    where confirmed_at is not null and expires_at > ${ctx.now}
    order by checked_until, id`;

  const stats = {
    activeAlerts: alerts.length,
    alertsWithNews: 0,
    emailsSent: 0,
    listingsSent: 0,
    renewalsSent: 0,
    unconfirmedDeleted: cleanup.unconfirmed,
    endedDeleted: cleanup.ended,
    leftForNextRun: 0,
    errors: 0,
  };
  const errors: string[] = [];
  if (!alerts.length) {
    return { status: cleanup.unconfirmed || cleanup.ended ? "succeeded" : "skipped", stats };
  }

  const mailer = ctx.dryRun ? null : deps.mailer();
  const key = deps.alertKey();
  const siteUrl = deps.siteUrl();
  const emailSite = { name: site.name, url: siteUrl, disclaimer: site.brandDisclaimer };
  const absolute = (url: string | null) =>
    url === null ? null : url.startsWith("/") ? `${siteUrl}${url}` : url;

  const send = async (message: Parameters<NonNullable<typeof mailer>["send"]>[0]) => {
    if (!mailer) return true;
    try {
      await mailer.send(message);
      return true;
    } catch (error) {
      stats.errors++;
      if (errors.length < 3) errors.push((error as Error).message.slice(0, 200));
      return false;
    }
  };

  for (const alert of alerts) {
    if (Date.now() - started > BUDGET_MS) {
      stats.leftForNextRun++;
      continue;
    }
    const links = alertLinks(siteUrl, key, alert.id);
    const label = alertLabel(alert.filters);

    // Renewal notice, once, in the last days of the alert.
    if (
      !alert.renewal_sent_at &&
      alert.expires_at!.getTime() - ctx.now.getTime() < ALERT_RENEWAL_NOTICE_DAYS * 86_400_000
    ) {
      const email = renewalEmail({
        site: emailSite,
        label,
        expiresAt: alert.expires_at!,
        months: ALERT_VALID_MONTHS,
        manageUrl: links.manage,
        cancelUrl: links.cancel,
      });
      const ok = await send({
        to: alert.email,
        ...email,
        headers: unsubscribeHeaders(links.oneClick),
        idempotencyKey: `alert-renewal:${alert.id}:${alert.expires_at!.toISOString()}`,
      });
      if (ok) {
        stats.renewalsSent++;
        await ctx.write(
          (tx) =>
            tx`update public.search_alerts set renewal_sent_at = ${ctx.now} where id = ${alert.id}`,
        );
      }
    }

    if (alert.checked_until! >= windowEnd) continue;
    const filters = alertFilters(alert.filters, ctx.now);
    const rows = await ctx.sql.begin(async (tx) => {
      // As the public: RLS and column grants apply (only authorized, active listings).
      await tx`set local role anon`;
      return tx<MatchRow[]>`
        select l.slug, m.name as model_name, e.name as engine_name, t.name as trim_name,
          l.year_fab, l.year_model, l.km, l.price_cents, l.city, l.uf,
          (select p.storage_path from public.listing_photos p where p.listing_id = l.id
            order by p.position, p.id limit 1) as cover_path,
          count(*) over ()::int as total
        from public.listings l
        join public.vehicle_models m on m.id = l.model_id
        left join public.vehicle_engines e on e.id = l.engine_id
        left join public.vehicle_trims t on t.id = l.trim_id
        where ${searchWhere(tx, filters)}
          and l.published_at > ${alert.checked_until} and l.published_at <= ${windowEnd}
        order by l.published_at desc, l.id
        limit ${ALERT_MAX_LISTINGS}`;
    });

    let sent = false;
    if (rows.length) {
      stats.alertsWithNews++;
      const listings: AlertEmailListing[] = rows.map((r) => ({
        url: alertListingUrl(siteUrl, r.slug),
        title: [r.model_name, r.engine_name, r.trim_name].filter(Boolean).join(" "),
        years: formatYears(r.year_fab, r.year_model),
        price: formatPrice(r.price_cents === null ? null : Number(r.price_cents)),
        km: formatKm(r.km),
        place: formatPlace(r.city, r.uf),
        photoUrl: r.cover_path ? absolute(deps.photoUrl(r.cover_path)) : null,
      }));
      const total = rows[0]!.total;
      const email = matchesEmail({
        site: emailSite,
        label,
        listings,
        total,
        searchUrl: alertSearchUrl(siteUrl, alert.filters),
        manageUrl: links.manage,
        cancelUrl: links.cancel,
      });
      sent = await send({
        to: alert.email,
        ...email,
        headers: unsubscribeHeaders(links.oneClick),
        idempotencyKey: `alert-matches:${alert.id}:${windowEnd.toISOString()}`,
      });
      // A failed e-mail keeps the window: the same listings go in the next run.
      if (!sent) continue;
      stats.emailsSent++;
      stats.listingsSent += total;
    }
    await ctx.write(
      (tx) => tx`
        update public.search_alerts
        set checked_until = ${windowEnd},
          last_sent_at = case when ${sent} then ${ctx.now}::timestamptz else last_sent_at end,
          sent_count = sent_count + ${sent ? 1 : 0}
        where id = ${alert.id}`,
    );
  }

  const worked =
    stats.emailsSent || stats.renewalsSent || stats.unconfirmedDeleted || stats.endedDeleted;
  return {
    status: worked || (ctx.dryRun && stats.alertsWithNews) ? "succeeded" : "skipped",
    stats,
    alerts: errors.length
      ? [`${stats.errors} e-mail(s) de alerta não enviados: ${errors.join(" | ")}`]
      : [],
  };
}
