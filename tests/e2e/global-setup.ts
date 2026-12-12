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
  delete from public.leads where ref_code in ('EE-FUP001', 'EE-FUP002');
  commit;
  update public.app_settings set value = '3' where key = 'lead_followup_after_days';
  insert into public.leads (listing_id, ref_code, channel, created_at, last_clicked_at) values
    ('00000000-0000-4000-8000-000000000063', 'EE-FUP001', 'whatsapp',
      now() - interval '5 days', now() - interval '5 days'),
    ('00000000-0000-4000-8000-000000000063', 'EE-FUP002', 'whatsapp',
      now() - interval '6 days', now() - interval '6 days');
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
  } finally {
    await sql.end();
  }
}
