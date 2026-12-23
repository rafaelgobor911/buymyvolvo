import { readFileSync } from "node:fs";
import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";

import postgres from "postgres";

/**
 * Re-applies the fictitious seed before the suite: admin tests approve and
 * reject demo listings, and each run must start from the same state. Only the
 * seed's own rows are touched (upserts by fixed ids).
 */
const E2E_SELLER = "vendedor.teste@example.com";
/** Addresses of the search alerts created in alerts.spec.ts. */
const E2E_ALERT_DOMAIN = "alertas-e2e.example.com";
const OUTBOX_DIR = path.join(process.cwd(), ".data", "emails");
/** The seller who authorizes a demo listing in authorization.spec.ts. */
const E2E_AUTHORIZING_PHONE = "+5548900000966";
/** The seller who sends a listing through the public form in public-listing.spec.ts. */
const E2E_FORM_PHONE = "+5548900000988";
const E2E_CLEANUP = `
  delete from public.listings where seller_id in
    (select id from public.sellers where phone_e164 = '${E2E_FORM_PHONE}');
  delete from public.terms_acceptances
    where seller_id in (select id from public.sellers where phone_e164 = '${E2E_FORM_PHONE}');
  delete from public.sellers where phone_e164 = '${E2E_FORM_PHONE}';
  delete from public.terms_acceptances
    where seller_id in (select id from public.sellers where phone_e164 = '${E2E_AUTHORIZING_PHONE}');
  update public.listings set seller_id = null
    where seller_id in (select id from public.sellers where phone_e164 = '${E2E_AUTHORIZING_PHONE}');
  delete from public.sellers where phone_e164 = '${E2E_AUTHORIZING_PHONE}';
  delete from public.listing_photos where listing_id::text like '00000000-0000-4000-8000-%';
  delete from public.listing_claims
    where seller_id in (select id from public.sellers where email = '${E2E_SELLER}');
  delete from public.terms_acceptances
    where seller_id in (select id from public.sellers where email = '${E2E_SELLER}');
  delete from public.sellers where email = '${E2E_SELLER}';
  delete from public.blocklist where removal_request_id in (
    select id from public.removal_requests
    where listing_id::text like '00000000-0000-4000-8000-%'
      and id <> '00000000-0000-4000-c000-000000000001');
  delete from public.removal_requests
    where listing_id::text like '00000000-0000-4000-8000-%'
      and id <> '00000000-0000-4000-c000-000000000001';
  delete from public.search_alerts where email like '%@${E2E_ALERT_DOMAIN}';
`;

/**
 * Two contacts from days ago on an expired demo listing (d63, not used by the
 * other specs), for the follow-up screen in admin-followup.spec.ts. Recreated
 * each run (their answers go with them); the seed puts d63 back to expired.
 */
const E2E_FOLLOWUP = `
  begin;
  set local buymyvolvo.allow_lead_delete = 'on';
  delete from public.leads where ref_code in ('EE-FUP001', 'EE-FUP002', 'EE-NCF001');
  commit;
  update public.app_settings set value = '3' where key = 'lead_followup_after_days';
  insert into public.leads (listing_id, ref_code, channel, created_at, last_clicked_at, confirmed,
      fetch_site, fetch_user, from_listing_page, message_preview_at, message_preview_app,
      link_opened_at) values
    ('00000000-0000-4000-8000-000000000063', 'EE-FUP001', 'whatsapp',
      now() - interval '5 days', now() - interval '5 days', true, 'same-origin', true, true,
      now() - interval '5 days', 'whatsapp', now() - interval '5 days'),
    ('00000000-0000-4000-8000-000000000063', 'EE-FUP002', 'whatsapp',
      now() - interval '6 days', now() - interval '6 days', true, 'same-origin', true, true,
      null, null, null),
    -- Phase 18: a click that got through without the browser's word; never asked about.
    ('00000000-0000-4000-8000-000000000063', 'EE-NCF001', 'whatsapp',
      now() - interval '4 days', now() - interval '4 days', false, null, null, false,
      null, null, null);
`;

/**
 * Two suggested accounts of the fictitious Instagram (Phase 16), mentioned in
 * the post of a demo listing, for admin-suggestions.spec.ts: a shop that
 * "Conferir" reads and a personal account the API does not read. Recreated
 * each run, together with the source the spec follows. Also two hashtag
 * listings whose account nobody typed yet (Phase 16.4).
 */
const E2E_SUGGESTIONS = `
  delete from public.source_suggestions where handle ~ '[._]demo$';
  delete from public.sources where type = 'ig_business_account' and handle = 'aurora.multimarcas.demo';
  insert into public.source_suggestions (id, handle, first_seen_at, last_seen_at) values
    ('00000000-0000-4000-d000-000000000001', 'aurora.multimarcas.demo',
      now() - interval '2 days', now() - interval '3 hours'),
    ('00000000-0000-4000-d000-000000000002', 'joana.particular.demo',
      now() - interval '1 day', now() - interval '1 day');
  insert into public.source_suggestion_posts (suggestion_id, raw_post_id) values
    ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-a000-000000000021'),
    ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-a000-000000000012');

  -- Phase 16.4: two old demo listings posted with a fictitious hashtag, account
  -- unknown ("Anúncios sem conta"). The source is inactive and never read.
  insert into public.sources (id, type, handle, active, poll_interval_minutes, notes)
  values ('00000000-0000-4000-b000-000000000002', 'ig_hashtag', 'e2esemconta_demo', false, 1440,
    'Hashtag fictícia do e2e: anúncios sem conta')
  on conflict do nothing;
  insert into public.raw_posts (id, ig_media_id, source_id, permalink, caption, media_type,
    posted_at, processing_status)
  values
    ('00000000-0000-4000-a000-000000000152', 'e2e-tag-52', '00000000-0000-4000-b000-000000000002',
      'https://www.instagram.com/p/E2ETAG52/', 'Legenda fictícia: V70 T5 2004 #volvoavenda',
      'IMAGE', now() - interval '2 days', 'extracted'),
    ('00000000-0000-4000-a000-000000000156', 'e2e-tag-56', '00000000-0000-4000-b000-000000000002',
      'https://www.instagram.com/p/E2ETAG56/', 'Legenda fictícia: Volvo 240 1992 #volvoavenda',
      'IMAGE', now() - interval '3 days', 'extracted')
  on conflict (id) do update set author_checked_at = null, author_checked_by = null;
  insert into public.listing_sources (listing_id, raw_post_id, is_primary) values
    ('00000000-0000-4000-8000-000000000052', '00000000-0000-4000-a000-000000000152', true),
    ('00000000-0000-4000-8000-000000000056', '00000000-0000-4000-a000-000000000156', true)
  on conflict do nothing;
`;

/** The local outbox (demo mode): e-mails to the e2e alert addresses are removed. */
async function cleanOutbox() {
  const files = await readdir(OUTBOX_DIR).catch(() => [] as string[]);
  for (const file of files.filter((f) => f.endsWith(".json"))) {
    const full = path.join(OUTBOX_DIR, file);
    const to = (JSON.parse(await readFile(full, "utf8")) as { to?: string }).to ?? "";
    if (to.endsWith(`@${E2E_ALERT_DOMAIN}`)) await rm(full);
  }
}

export default async function globalSetup() {
  for (const file of [".env.local", ".env"]) {
    try {
      process.loadEnvFile(path.join(process.cwd(), file));
    } catch {
      // file not present
    }
  }
  await cleanOutbox();
  const url = process.env.DATABASE_URL;
  if (!url) return;
  const sql = postgres(url, { max: 1, onnotice: () => {}, prepare: false });
  try {
    // What earlier e2e runs created around the demo listings (test seller, its
    // claims, removal requests); then the seed puts the listings back.
    await sql.unsafe(E2E_CLEANUP);
    await sql.unsafe(readFileSync(path.join(process.cwd(), "supabase/seed.sql"), "utf8"));
    await sql.unsafe(E2E_FOLLOWUP);
    await sql.unsafe(E2E_SUGGESTIONS);
  } finally {
    await sql.end();
  }
}
