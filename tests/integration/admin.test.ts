import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { loadDashboard } from "@/lib/admin/dashboard";
import { parseListingForm } from "@/lib/admin/listing-form";
import {
  getAdminListing,
  listingHistory,
  moderationCounts,
  moderationModels,
  moderationPage,
  moderationQueue,
  NEEDS_AUTHORIZATION,
  nextInQueue,
  queueNeighbors,
  saveListing,
  searchAdminListings,
  setListingStatus,
} from "@/lib/admin/listings";
import { NO_FILTER, QUEUE_PAGE_SIZE, type QueueFilter } from "@/lib/admin/queue";
import { readSettings, saveSettings } from "@/lib/admin/settings";

const url = process.env.TEST_DATABASE_URL;
const ADMIN = { actor: "admin:admin.teste@example.com", adminEmail: "admin.teste@example.com" };

describe.skipIf(!url)("admin (database)", () => {
  let sql: postgres.Sql;
  let sourceId: string;
  let pendingId: string;
  let otherPendingId: string;
  let thirdPendingId: string;
  let activeId: string;

  beforeAll(async () => {
    sql = postgres(url!, { max: 2, onnotice: () => {} });
    [{ id: sourceId }] = await sql<{ id: string }[]>`
      insert into sources (type, handle, active) values ('ig_business_account', 'admin_test', false)
      returning id`;
    const listing = async (suffix: string, status: string, createdAgo: string) => {
      const [{ id }] = await sql<{ id: string }[]>`
        insert into listings (slug, status, origin, model_id, engine_id, year_fab, year_model, km,
          price_cents, city, uf, contact_phone_e164, confidence, created_at, authorized_at)
        values (${`volvo-xc40-t5-2019-teste-${suffix}`}, ${status}, 'instagram', 'xc40', 't5',
          2018, 2019, 52000, 14500000, 'Curitiba', 'PR', '+5541900000301', 0.6,
          now() - ${createdAgo}::interval, ${status === "pending_review" ? null : new Date()})
        returning id`;
      return id;
    };
    // Older than anything in the seed, so they lead the queue.
    pendingId = await listing("adm001", "pending_review", "400 days");
    otherPendingId = await listing("adm002", "pending_review", "399 days");
    thirdPendingId = await listing("adm004", "pending_review", "398 days");
    activeId = await listing("adm003", "active", "1 day");
    const [{ id: postId }] = await sql<{ id: string }[]>`
      insert into raw_posts (ig_media_id, source_id, permalink, caption, processing_status, extraction_json)
      values ('admin-test-media', ${sourceId}, 'https://www.instagram.com/p/AdminTest/',
        'Vendo XC40 T5 2019 R$ 145 mil', 'extracted',
        ${sql.json({ normalized: { issues: [{ code: "year_invalid", message: "Ano incoerente." }] } })})
      returning id`;
    await sql`insert into listing_sources (listing_id, raw_post_id, is_primary) values (${pendingId}, ${postId}, true)`;
  });

  afterAll(async () => {
    const ids = [pendingId, otherPendingId, thirdPendingId, activeId];
    await sql`delete from listings where id = any(${ids})`;
    await sql`delete from raw_posts where source_id = ${sourceId}`;
    await sql`delete from sources where id = ${sourceId}`;
    await sql`update app_settings set value = '10' where key = 'token_alert_days'`;
    await sql.end();
  });

  it("lists the moderation queue oldest first (authorized ones first), with the post and its issues", async () => {
    const toContact = await moderationQueue(sql, { outreach: "to_contact" });
    expect(toContact.slice(0, 2).map((q) => q.id)).toEqual([pendingId, otherPendingId]);
    expect(toContact[0]).toMatchObject({
      title: "XC40 T5",
      firstIssue: "Ano incoerente.",
      outreach: "to_contact",
    });
    // Listings the seller already authorized (the seed has one) lead the full queue.
    const authorized = await moderationQueue(sql, { outreach: "authorized" });
    const queue = await moderationQueue(sql);
    expect(queue.slice(0, authorized.length).every((q) => q.outreach === "authorized")).toBe(true);
    expect(await nextInQueue(sql, pendingId)).toBe(authorized[0]?.id ?? otherPendingId);
    const counts = await moderationCounts(sql);
    expect(counts.to_contact).toBeGreaterThanOrEqual(2);

    const listing = await getAdminListing(sql, pendingId);
    expect(listing?.post).toMatchObject({
      caption: "Vendo XC40 T5 2019 R$ 145 mil",
      issues: [{ code: "year_invalid", message: "Ano incoerente." }],
    });
    expect(await getAdminListing(sql, "not-a-uuid")).toBeNull();
  });

  it("pages the queue, filters it by model and keeps previous/next within the filter", async () => {
    const filter: QueueFilter = { outreach: "to_contact", modelId: "xc40" };
    const [second] = await moderationQueue(sql, { ...filter, limit: 1, offset: 1 });
    expect(second?.id).toBe(otherPendingId);

    const first = await moderationPage(sql, filter, 1);
    expect(first.items.slice(0, 3).map((q) => q.id)).toEqual([
      pendingId,
      otherPendingId,
      thirdPendingId,
    ]);
    expect(first.items.every((q) => q.title.startsWith("XC40"))).toBe(true);
    expect(first.items.length).toBe(Math.min(first.total, QUEUE_PAGE_SIZE));
    const counts = await moderationCounts(sql, { modelId: "xc40" });
    expect(first.total).toBe(counts.to_contact);
    // A page past the end shows the last one.
    const past = await moderationPage(sql, filter, 999);
    expect(past.page).toBe(past.pages);

    // The models in the queue, by name, with the count at the step.
    const models = await moderationModels(sql, { outreach: "to_contact" });
    expect(models.find((m) => m.id === "xc40")?.count).toBe(counts.to_contact);
    const names = models.map((m) => m.name);
    expect(names).toEqual(
      [...names].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true })),
    );
    const all = await moderationModels(sql);
    expect(all.reduce((n, m) => n + m.count, 0)).toBe(
      Object.values(await moderationCounts(sql)).reduce((a, b) => a + b, 0),
    );

    // Previous/next stay in the filter; outside it, no place and "next" is its first listing.
    expect(await queueNeighbors(sql, otherPendingId, filter)).toEqual({
      total: first.total,
      position: 2,
      prevId: pendingId,
      nextId: thirdPendingId,
    });
    expect(await queueNeighbors(sql, pendingId, filter)).toMatchObject({
      position: 1,
      prevId: null,
    });
    const xc90: QueueFilter = { outreach: null, modelId: "xc90" };
    const outside = await queueNeighbors(sql, pendingId, xc90);
    expect(outside.position).toBeNull();
    expect(outside.nextId).toBe(await nextInQueue(sql, "", xc90));
    expect(await queueNeighbors(sql, activeId, NO_FILTER)).toMatchObject({ position: null });

    // After a decision: the listing after it on the moderator's page, else the filter's first.
    expect(await nextInQueue(sql, pendingId, filter, thirdPendingId)).toBe(thirdPendingId);
    expect(await nextInQueue(sql, pendingId, filter, activeId)).toBe(otherPendingId);
    expect(await nextInQueue(sql, pendingId, { outreach: "authorized", modelId: "xc40" })).not.toBe(
      pendingId,
    );
  });

  it("approving saves the fixes, rebuilds the slug, publishes and records everything", async () => {
    const current = (await getAdminListing(sql, pendingId))!;
    const parsed = parseListingForm(
      {
        modelo: "xc40",
        motor: "t5",
        versao: "r-design",
        ano_fab: "2018",
        ano_modelo: "2019",
        km: "52.000",
        preco: "139.900",
        cidade: "Curitiba",
        uf: "PR",
        vendedor: "particular",
        telefone: current.phone!,
        alertas: [],
      },
      current,
    );
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
    // Nothing goes public without the seller's authorization (Phase 8a).
    expect(
      await saveListing(sql, { id: pendingId, patch: parsed.patch, approve: true, ...ADMIN }),
    ).toEqual({ ok: false, error: NEEDS_AUTHORIZATION });
    await sql`update listings set authorized_at = now() where id = ${pendingId}`;
    const result = await saveListing(sql, {
      id: pendingId,
      patch: parsed.patch,
      approve: true,
      ...ADMIN,
    });
    expect(result.ok).toBe(true);

    const after = (await getAdminListing(sql, pendingId))!;
    expect(after).toMatchObject({
      status: "active",
      trimId: "r-design",
      priceCents: 13_990_000,
      sellerType: "particular",
      slug: `volvo-xc40-t5-r-design-2019-curitiba-pr-${current.shortId}`,
      shortId: current.shortId,
    });

    const [history] = await listingHistory(sql, pendingId);
    expect(history).toMatchObject({ actor: ADMIN.actor, action: "listing.approve" });
    expect(history!.changes).toMatchObject({
      trimId: { from: null, to: "r-design" },
      priceCents: { from: 14_500_000, to: 13_990_000 },
      status: { from: "pending_review", to: "active" },
    });

    const corrections = await sql<{ field: string; extracted: unknown; corrected: unknown }[]>`
      select field, extracted, corrected from extraction_corrections
      where listing_id = ${pendingId} order by field`;
    expect(corrections.map((c) => c.field)).toEqual(["priceCents", "sellerType", "trimId"]);
    expect(corrections.find((c) => c.field === "priceCents")).toMatchObject({
      extracted: 14_500_000,
      corrected: 13_990_000,
    });
  });

  it("publishing needs the minimum fields; rejecting needs a reason", async () => {
    const current = (await getAdminListing(sql, otherPendingId))!;
    const noYear = parseListingForm({ modelo: "xc40", ano_modelo: "" }, current);
    if (!noYear.ok) throw new Error("expected a valid form");
    expect(
      await saveListing(sql, {
        id: otherPendingId,
        patch: { ...noYear.patch, phone: null },
        approve: true,
        ...ADMIN,
      }),
    ).toEqual({ ok: false, error: "Para publicar, informe o ano-modelo e o preço ou um contato." });

    expect(
      await setListingStatus(sql, { id: otherPendingId, status: "rejected", actor: ADMIN.actor }),
    ).toEqual({
      ok: false,
      error: "Diga o motivo da rejeição.",
    });
    expect(
      await setListingStatus(sql, {
        id: otherPendingId,
        status: "rejected",
        actor: ADMIN.actor,
        note: "Não é anúncio de venda",
      }),
    ).toEqual({ ok: true, changed: 1 });
    const [row] = await sql<{ status: string; rejected_at: Date | null; review_note: string }[]>`
      select status, rejected_at, review_note from listings where id = ${otherPendingId}`;
    expect(row).toMatchObject({ status: "rejected", review_note: "Não é anúncio de venda" });
    expect(row!.rejected_at).toBeInstanceOf(Date);

    // A published listing keeps its slug when edited (links must not break).
    const active = (await getAdminListing(sql, activeId))!;
    const edit = parseListingForm(
      {
        modelo: "xc40",
        motor: "t5",
        ano_modelo: "2019",
        cidade: "Londrina",
        uf: "PR",
        preco: "145.000",
      },
      active,
    );
    if (!edit.ok) throw new Error("expected a valid form");
    await saveListing(sql, {
      id: activeId,
      patch: { ...edit.patch, phone: active.phone },
      ...ADMIN,
    });
    expect((await getAdminListing(sql, activeId))?.slug).toBe(active.slug);
    // Not from moderation: no extraction correction recorded.
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from extraction_corrections where listing_id = ${activeId}`;
    expect(n).toBe(0);
  });

  it("finds listings by short code and status", async () => {
    const active = (await getAdminListing(sql, activeId))!;
    const byCode = await searchAdminListings(sql, { q: active.shortId });
    expect(byCode.items.map((i) => i.id)).toEqual([activeId]);
    const rejected = await searchAdminListings(sql, { status: "rejected" });
    expect(rejected.items.map((i) => i.id)).toContain(otherPendingId);
    expect(rejected.items.every((i) => i.status === "rejected")).toBe(true);
  });

  it("saves settings with an audit entry", async () => {
    const values = await readSettings(sql);
    expect(await saveSettings(sql, { ...values, token_alert_days: 12 }, ADMIN.actor)).toBe(1);
    expect((await readSettings(sql)).token_alert_days).toBe(12);
    expect(await saveSettings(sql, { ...values, token_alert_days: 12 }, ADMIN.actor)).toBe(0);
    const [entry] = await sql<{ entity_id: string; changes: unknown }[]>`
      select entity_id, changes from audit_log where entity = 'app_settings' order by at desc, id desc limit 1`;
    expect(entry).toEqual({
      entity_id: "token_alert_days",
      changes: { value: { from: 10, to: 12 } },
    });
  });

  it("the dashboard counts the queue; the audit trail is append-only and private", async () => {
    const dashboard = await loadDashboard(sql);
    expect(dashboard.pending).toBeGreaterThan(0);
    const hrefs = dashboard.alerts.map((a) => a.href);
    expect(hrefs).toContain("/admin/moderacao?etapa=contatar");
    // The seed's commission is not defined: inviting sellers is blocked until it is.
    expect(dashboard.alerts.map((a) => a.text).join(" ")).toMatch(/comissão fixa/);

    await expect(sql`update audit_log set note = 'x'`).rejects.toThrow(/append-only/);
    await expect(sql`delete from audit_log`).rejects.toThrow(/append-only/);
    for (const table of ["audit_log", "extraction_corrections"]) {
      await expect(
        sql.begin(async (tx) => {
          await tx`set local role anon`;
          return tx`select * from ${tx(table)} limit 1`;
        }),
      ).rejects.toThrow(/permission denied/);
    }
  });
});
