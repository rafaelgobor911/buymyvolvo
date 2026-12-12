import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { publishQueue } from "@/lib/jobs/publish-queue";
import type { JobContext } from "@/lib/jobs/runner";

const url = process.env.TEST_DATABASE_URL;
const NOW = new Date("2026-12-11T12:00:00-03:00");
const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)("publish-queue job (database)", () => {
  let sql: postgres.Sql;
  const sources: Record<string, string> = {};
  const ids: Record<string, string> = {};

  const listing = async (
    name: string,
    opts: {
      origin?: string;
      source?: "shop" | "hashtag";
      caption?: string;
      yearModel?: number | null;
      summary?: string;
      redFlags?: string[];
      declined?: boolean;
      phone?: string;
    } = {},
  ) => {
    const [{ id }] = await sql<{ id: string }[]>`
      insert into listings (slug, status, origin, model_id, engine_id, year_fab, year_model, km,
        price_cents, city, uf, contact_phone_e164, summary_ptbr, red_flags, confidence)
      values (${`volvo-xc60-t8-2021-teste-pq${name}`}, 'pending_review', ${opts.origin ?? "instagram"},
        'xc60', 't8', 2020, ${opts.yearModel === undefined ? 2021 : opts.yearModel}, 30000,
        26000000, 'Curitiba', 'PR', ${opts.phone ?? null},
        ${opts.summary ?? "SUV híbrido com revisões em dia."}, ${opts.redFlags ?? []}, 0.4)
      returning id`;
    ids[name] = id;
    if (opts.caption !== undefined) {
      const [{ id: postId }] = await sql<{ id: string }[]>`
        insert into raw_posts (ig_media_id, source_id, permalink, caption, posted_at, media_type)
        values (${`pq_${name}`}, ${sources[opts.source ?? "shop"]!},
          ${`https://www.instagram.com/p/pq_${name}/`}, ${opts.caption}, ${NOW}, 'IMAGE')
        returning id`;
      await sql`insert into listing_sources (listing_id, raw_post_id, is_primary)
                values (${id}, ${postId}, true)`;
    }
    if (opts.declined) {
      await sql`insert into listing_outreach (listing_id, status, responded_at, decline_reason)
                values (${id}, 'declined', ${NOW}, 'Não quis a intermediação')`;
    }
  };

  /** Runs the job inside a transaction that is rolled back: the seed's queue stays as it is. */
  const runRolledBack = async (
    check: (
      tx: postgres.TransactionSql,
      result: Awaited<ReturnType<typeof publishQueue>>,
    ) => Promise<void>,
  ) => {
    await sql
      .begin(async (tx) => {
        const ctx = {
          sql: tx as unknown as postgres.Sql,
          dryRun: false,
          now: NOW,
          log: () => {},
          write: (fn: (t: postgres.TransactionSql) => Promise<unknown>) => fn(tx),
        } as unknown as JobContext;
        await check(tx, await publishQueue(ctx));
        throw ROLLBACK;
      })
      .catch((error) => {
        if (error !== ROLLBACK) throw error;
      });
  };

  beforeAll(async () => {
    sql = postgres(url!, { max: 2, onnotice: () => {} });
    [{ id: sources.shop! }] = await sql<{ id: string }[]>`
      insert into sources (type, handle, active) values ('ig_business_account', 'pq_shop', false)
      returning id`;
    [{ id: sources.hashtag! }] = await sql<{ id: string }[]>`
      insert into sources (type, handle, active) values ('ig_hashtag', 'pqhashtag', false)
      returning id`;
    await listing("ok", { source: "shop", caption: "XC60 T8 2021, 30 mil km. R$ 260 mil" });
    await listing("br", {
      source: "hashtag",
      caption: "Vendo XC60 T8 2021, 30 mil km, R$ 260 mil. (41) 99999-0000",
    });
    await listing("es", {
      source: "hashtag",
      caption: "Vendo Volvo XC60 T8 2021 único dueño, permuto. 11 2345-6789",
    });
    await listing("year", { source: "shop", caption: "XC60 T8, R$ 260 mil", yearModel: null });
    await listing("phone", {
      source: "shop",
      caption: "XC60 T8 2021, R$ 260 mil",
      summary: "SUV híbrido. Ligue (41) 99999-0000.",
    });
    await listing("sinal", {
      source: "shop",
      caption: "Repasse XC60 T8 2021, R$ 200 mil, sinal pra reservar",
      redFlags: ["repasse", "pedido_de_sinal"],
    });
    await listing("declined", {
      source: "shop",
      caption: "XC60 T8 2021, R$ 260 mil",
      declined: true,
    });
    await listing("form", { origin: "direct", phone: "+5541900000977" });
    await sql`insert into blocklist (kind, value, reason) values ('phone', '+5541900000978', 'pq-test')`;
    await listing("blocked", { origin: "direct", phone: "+5541900000978" });
  });

  afterAll(async () => {
    await sql`delete from listings where id = any(${Object.values(ids)})`;
    await sql`delete from raw_posts where source_id = any(${Object.values(sources)})`;
    await sql`delete from sources where id = any(${Object.values(sources)})`;
    await sql`delete from blocklist where reason = 'pq-test'`;
    await sql.end();
  });

  it("publishes the queue whatever the confidence, holding what still needs a person", async () => {
    await runRolledBack(async (tx, result) => {
      const rows = await tx<{ id: string; status: string; review_note: string | null }[]>`
        select id, status, review_note from listings where id = any(${Object.values(ids)})`;
      const byName = Object.fromEntries(
        Object.entries(ids).map(([name, id]) => [name, rows.find((r) => r.id === id)!]),
      );
      for (const name of ["ok", "br", "form"]) expect(byName[name]!.status, name).toBe("active");
      for (const name of ["es", "year", "phone", "sinal", "declined", "blocked"]) {
        expect(byName[name]!.status, name).toBe("pending_review");
      }
      expect(byName.es!.review_note).toMatch(/^Pode não ser um anúncio do Brasil \(espanhol/);
      expect(byName.year!.review_note).toBeNull();

      expect(result.status).toBe("succeeded");
      expect(Number(result.stats.published)).toBeGreaterThanOrEqual(3);
      expect(result.stats).toMatchObject({
        held_not_brazil: expect.any(Number),
        held_minimum_fields: expect.any(Number),
        held_summary_contact: expect.any(Number),
        held_repasse_com_sinal: expect.any(Number),
        held_seller_declined: expect.any(Number),
        held_blocklisted: expect.any(Number),
      });
      expect(result.alerts?.[0]).toMatch(/talvez não serem do Brasil/);

      const [audit] = await tx<{ actor: string; changes: unknown }[]>`
        select actor, changes from audit_log
        where entity = 'listing' and entity_id = ${ids.ok!} and action = 'listing.publish'`;
      expect(audit).toEqual({
        actor: "system:publish-queue",
        changes: { status: { from: "pending_review", to: "active" } },
      });
      // published_at is set by the trigger: alerts and the "new" ordering see them.
      const [published] = await tx<{ published_at: Date | null }[]>`
        select published_at from listings where id = ${ids.ok!}`;
      expect(published?.published_at).not.toBeNull();
    });
    // Rolled back: nothing changed for the other tests.
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from listings
      where id = any(${Object.values(ids)}) and status = 'pending_review'`;
    expect(n).toBe(Object.keys(ids).length);
  });
});
