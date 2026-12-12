import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { holdUnusualValues } from "@/lib/jobs/hold-unusual";
import type { JobContext } from "@/lib/jobs/runner";

const url = process.env.TEST_DATABASE_URL;
const NOW = new Date("2026-12-12T12:00:00-03:00");
const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)("hold-unusual-values job (database)", () => {
  let sql: postgres.Sql;

  beforeAll(() => {
    sql = postgres(url!, { max: 2, onnotice: () => {} });
  });
  afterAll(() => sql.end());

  /** Runs the job on test listings inside a transaction that is rolled back. */
  const runRolledBack = (
    dryRun: boolean,
    check: (
      tx: postgres.TransactionSql,
      ids: Record<string, string>,
      result: Awaited<ReturnType<typeof holdUnusualValues>>,
    ) => Promise<void>,
  ) =>
    sql
      .begin(async (tx) => {
        const ids: Record<string, string> = {};
        const add = async (
          name: string,
          opts: { price?: number; km?: number; origin?: string; claimed?: boolean } = {},
        ) => {
          const [{ id }] = await tx<{ id: string }[]>`
            insert into listings (slug, status, origin, model_id, engine_id, year_fab, year_model,
              km, price_cents, city, uf, is_claimed, confidence)
            values (${`volvo-xc60-t8-2019-teste-hu${name}`}, 'active', ${opts.origin ?? "instagram"},
              'xc60', 't8', 2019, 2019, ${opts.km ?? 60000}, ${(opts.price ?? 1_750_000) * 100},
              'Curitiba', 'PR', ${opts.claimed ?? false}, 0.9)
            returning id`;
          ids[name] = id;
        };
        await add("price");
        await add("km", { price: 200_000, km: 20 });
        await add("normal", { price: 200_000 });
        // Out of the ordinary too (20 km), but a person vouched for them. Their
        // prices are normal, so they do not raise the reference of the others.
        const vouched = { price: 200_000, km: 20 };
        await add("claimed", { ...vouched, claimed: true });
        await add("pasted", { ...vouched, origin: "admin" });
        await add("approved", vouched);
        await tx`
          insert into audit_log (actor, action, entity, entity_id, changes)
          values ('admin:moderador@example.com', 'listing.approve', 'listing', ${ids.approved!},
            ${tx.json({ status: { from: "pending_review", to: "active" } })})`;

        const ctx = {
          sql: tx as unknown as postgres.Sql,
          dryRun,
          now: NOW,
          log: () => {},
          write: (fn: (t: postgres.TransactionSql) => Promise<unknown>) => fn(tx),
        } as unknown as JobContext;
        await check(tx, ids, await holdUnusualValues(ctx));
        throw ROLLBACK;
      })
      .catch((error) => {
        if (error !== ROLLBACK) throw error;
      });

  it("takes the listings out of the ordinary back to moderation, with the reason", async () => {
    await runRolledBack(false, async (tx, ids, result) => {
      const statuses = await tx<{ id: string; status: string; review_note: string | null }[]>`
        select id, status, review_note from listings where id = any(${Object.values(ids)})`;
      const byName = Object.fromEntries(
        Object.entries(ids).map(([name, id]) => [name, statuses.find((s) => s.id === id)!]),
      );
      expect(byName.price!.status).toBe("pending_review");
      expect(byName.price!.review_note).toMatch(/^Preço fora do comum para o XC60/);
      expect(byName.km!.status).toBe("pending_review");
      expect(byName.km!.review_note).toBe("Km baixa demais para um carro 2019: 20 km.");
      // Normal values, the seller's own listing, one pasted or approved by the admin: untouched.
      for (const name of ["normal", "claimed", "pasted", "approved"]) {
        expect(byName[name]!.status).toBe("active");
      }
      expect(result.stats).toMatchObject({ held: 2 });
      expect(result.alerts?.[0]).toMatch(/^2 anúncio\(s\) voltaram para a moderação/);

      const audit = await tx<{ actor: string; action: string; changes: unknown }[]>`
        select actor, action, changes from audit_log
        where entity = 'listing' and entity_id = ${ids.price!}`;
      expect(audit).toEqual([
        {
          actor: "system:hold-unusual-values",
          action: "listing.hold",
          changes: { status: { from: "active", to: "pending_review" } },
        },
      ]);
    });
  });

  it("dry run: the alert lists the codes", async () => {
    await runRolledBack(true, async (_tx, _ids, result) => {
      expect(result.alerts?.[0]).toMatch(/^2 anúncio\(s\) voltariam para a moderação .*hu/);
    });
  });
});
