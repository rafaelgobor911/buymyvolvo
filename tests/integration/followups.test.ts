import { randomBytes } from "node:crypto";

import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  dismissFollowups,
  followupCounts,
  followupGroups,
  followupStats,
  markAsked,
  recordAnswers,
} from "@/lib/admin/followups";

const url = process.env.TEST_DATABASE_URL;
const ACTOR = "admin:admin.teste@example.com";
const DAY = 86_400_000;

describe.skipIf(!url)("follow-up with sellers (database)", () => {
  let sql: postgres.Sql;
  const listings: string[] = [];
  const run = randomBytes(3).toString("hex");

  const listing = async (
    suffix: string,
    fields: { status?: string; phone?: string | null; ig?: string | null } = {},
  ) => {
    const [{ id }] = await sql<{ id: string }[]>`
      insert into listings (slug, status, origin, model_id, engine_id, year_model, price_cents,
        contact_phone_e164, contact_ig_username, removed_at, authorized_at)
      values (${`volvo-xc60-t5-2019-fup${run}${suffix}`}, ${fields.status ?? "active"}, 'instagram',
        'xc60', 't5', 2019, 15000000, ${fields.phone ?? null}, ${fields.ig ?? null},
        ${fields.status === "removed" ? new Date() : null}, now())
      returning id`;
    listings.push(id);
    return id;
  };

  let refCounter = 0;
  const lead = async (
    listingId: string,
    daysAgo: number,
    fields: { routed?: boolean; outcome?: string; confirmed?: boolean } = {},
  ) => {
    refCounter += 1;
    const ref = `TF-${run.toUpperCase().slice(0, 4)}${String(refCounter).padStart(2, "0")}`;
    const [{ id }] = await sql<{ id: string }[]>`
      insert into leads (listing_id, ref_code, channel, created_at, last_clicked_at, routed_to, outcome,
        confirmed)
      values (${listingId}, ${ref}, 'whatsapp', ${new Date(Date.now() - daysAgo * DAY)},
        ${new Date(Date.now() - daysAgo * DAY)}, ${fields.routed ? "+5511900000000" : null},
        ${fields.outcome ?? "unknown"}, ${fields.confirmed ?? true})
      returning id`;
    return { id, ref };
  };

  const mine = async (tab: "perguntar" | "esperando" | "respondidos") =>
    (await followupGroups(sql, tab))
      .map((g) => ({ ...g, listings: g.listings.filter((l) => listings.includes(l.id)) }))
      .filter((g) => g.listings.length > 0);

  beforeAll(async () => {
    sql = postgres(url!, { max: 2, onnotice: () => {} });
    await sql`update app_settings set value = '3' where key = 'lead_followup_after_days'`;
  });

  afterAll(async () => {
    await sql.begin(async (tx) => {
      await tx`set local buymyvolvo.allow_lead_delete = 'on'`;
      await tx`delete from leads where listing_id = any(${listings})`;
    });
    await sql`delete from listings where id = any(${listings})`;
    await sql.end();
  });

  it("lists contacts from 3 to 30 days ago that reached the seller, grouped by seller", async () => {
    const phone = `+55419${run.replace(/\D/g, "1").padEnd(8, "7").slice(0, 8)}`;
    const a = await listing("a", { phone });
    const b = await listing("b", { phone });
    const c = await listing("c", { ig: `loja_fup_${run}` });
    const removed = await listing("d", { status: "removed", phone: "+5541900000999" });

    const la = await lead(a, 5);
    const lb1 = await lead(b, 4);
    const lb2 = await lead(b, 6);
    const lc = await lead(c, 10);
    await lead(a, 1); // too recent
    await lead(a, 40); // too old
    await lead(b, 5, { routed: true }); // intermediated (Phase 8a): went to Buy My Volvo
    await lead(c, 5, { outcome: "not_sold" }); // the seller already said
    await lead(removed, 5);
    await lead(a, 5, { confirmed: false }); // not confirmed by the browser (Phase 18)

    const groups = await mine("perguntar");
    expect(groups).toHaveLength(2);
    const byPhone = groups.find((g) => g.key === phone)!;
    expect(byPhone.channel).toBe("whatsapp");
    // Oldest contact first, inside the group too.
    expect(byPhone.listings.map((l) => l.id)).toEqual([b, a]);
    expect(byPhone.listings[0]!.leads.map((l) => l.id)).toEqual([lb2.id, lb1.id]);
    expect(byPhone.listings[1]!.leads.map((l) => l.id)).toEqual([la.id]);
    expect(byPhone.listings[0]!.title).toBe("Volvo XC60 T5 2019");

    const byIg = groups.find((g) => g.key === `@loja_fup_${run}`)!;
    expect(byIg).toMatchObject({ channel: "instagram", phone: null, name: `@loja_fup_${run}` });
    expect(byIg.listings[0]!.leads.map((l) => l.id)).toEqual([lc.id]);

    const before = await followupCounts(sql);
    expect(before.due).toBeGreaterThanOrEqual(2);

    // Asking moves the seller to "Esperando resposta".
    const asked = await markAsked(sql, {
      leadIds: [la.id, lb1.id, lb2.id],
      channel: "whatsapp",
      actor: ACTOR,
    });
    expect(asked).toEqual({ ok: true, changed: 3 });
    expect((await mine("perguntar")).map((g) => g.key)).toEqual([`@loja_fup_${run}`]);
    const waiting = await mine("esperando");
    expect(waiting.map((g) => g.key)).toEqual([phone]);
    expect(waiting[0]!.lastAskedAt).toBeInstanceOf(Date);
    const after = await followupCounts(sql);
    expect(after.due).toBe(before.due - 1);
    expect(after.waiting).toBeGreaterThanOrEqual(1);

    // A sale needs the buyer when the listing has several contacts.
    const missing = await recordAnswers(sql, {
      leadIds: [la.id, lb1.id, lb2.id],
      answers: [{ listingId: b, result: "sold_via_site" }],
      actor: ACTOR,
    });
    expect(missing).toEqual({ ok: false, error: "Diga qual contato comprou o carro." });

    const answered = await recordAnswers(sql, {
      leadIds: [la.id, lb1.id, lb2.id],
      answers: [
        { listingId: b, result: "sold_via_site", soldLeadId: lb1.id },
        { listingId: a, result: "available" },
      ],
      actor: ACTOR,
      note: "Vendeu na sexta",
    });
    expect(answered).toEqual({ ok: true, changed: 2 });

    const outcomes = await sql<{ id: string; outcome: string }[]>`
      select id, outcome from leads where id = any(${[la.id, lb1.id, lb2.id]})`;
    const outcome = Object.fromEntries(outcomes.map((o) => [o.id, o.outcome]));
    expect(outcome).toEqual({
      [lb1.id]: "sold_via_site",
      [lb2.id]: "not_sold",
      [la.id]: "unknown",
    });
    const states = await sql<{ id: string; status: string; sold_via_site: boolean | null }[]>`
      select id, status, sold_via_site from listings where id = any(${[a, b]})`;
    expect(Object.fromEntries(states.map((s) => [s.id, [s.status, s.sold_via_site]]))).toEqual({
      [a]: ["active", null],
      [b]: ["sold", true],
    });
    const audit = await sql<{ action: string; changes: Record<string, unknown> }[]>`
      select action, changes from audit_log where entity = 'listing' and entity_id = ${b}
      order by id`;
    expect(audit.map((r) => r.action)).toEqual([
      "lead.followup_ask",
      "listing.status",
      "lead.followup_answer",
    ]);
    expect(audit[2]!.changes).toMatchObject({ result: "sold_via_site", sold_lead: lb1.ref });

    expect(await mine("esperando")).toEqual([]);
    const done = await mine("respondidos");
    expect(done.map((g) => g.key)).toEqual([phone]);
    expect(done[0]!.listings.find((l) => l.id === a)!.leads[0]).toMatchObject({
      result: "available",
      note: "Vendeu na sexta",
    });

    // Dismissing the Instagram seller leaves the list.
    expect(await dismissFollowups(sql, { leadIds: [lc.id], actor: ACTOR, note: "teste" })).toEqual({
      ok: true,
      changed: 1,
    });
    expect(await mine("perguntar")).toEqual([]);
    const [row] = await sql<{ result: string; asked_at: Date | null }[]>`
      select result, asked_at from lead_followups where lead_id = ${lc.id}`;
    expect(row).toEqual({ result: "dismissed", asked_at: null });

    const stats = await followupStats(sql);
    expect(stats.asked).toBeGreaterThanOrEqual(2);
    expect(stats.soldViaSite).toBeGreaterThanOrEqual(1);
  });

  it("refuses unknown contacts and answers", async () => {
    expect(
      await markAsked(sql, {
        leadIds: ["00000000-0000-4000-8000-00000000ffff", "x"],
        channel: "whatsapp",
        actor: ACTOR,
      }),
    ).toEqual({ ok: false, error: "Nenhum contato para perguntar." });
    expect(
      await recordAnswers(sql, {
        leadIds: [],
        answers: [{ listingId: listings[0]!, result: "sold_other" }],
        actor: ACTOR,
      }),
    ).toEqual({ ok: false, error: "Contato não encontrado para este anúncio." });
  });

  it("a sale to someone else closes every contact of the listing", async () => {
    const id = await listing("e", { phone: "+5541900000998", status: "expired" });
    const one = await lead(id, 7);
    const two = await lead(id, 8);
    expect(
      await recordAnswers(sql, {
        leadIds: [one.id, two.id],
        answers: [{ listingId: id, result: "sold_other" }],
        actor: ACTOR,
      }),
    ).toEqual({ ok: true, changed: 1 });
    const rows = await sql<{ outcome: string }[]>`
      select outcome from leads where listing_id = ${id}`;
    expect(rows.map((r) => r.outcome)).toEqual(["not_sold", "not_sold"]);
    const [l] = await sql<{ status: string; sold_via_site: boolean }[]>`
      select status, sold_via_site from listings where id = ${id}`;
    expect(l).toEqual({ status: "sold", sold_via_site: false });
    // Answered without the button: the answer counts as the question too.
    const [f] = await sql<{ asked_at: Date | null }[]>`
      select asked_at from lead_followups where lead_id = ${one.id}`;
    expect(f!.asked_at).toBeInstanceOf(Date);
  });
});
