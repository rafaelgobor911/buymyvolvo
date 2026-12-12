import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { parseServerEnv } from "@/lib/env/schema";
import { createJobDeps } from "@/lib/jobs";
import { pingIndexNow } from "@/lib/jobs/indexnow";
import type { JobContext } from "@/lib/jobs/runner";
import { indexNowKey } from "@/lib/seo/indexnow";

const url = process.env.TEST_DATABASE_URL;
const SALT = "indexnow-test-salt-not-a-secret-0000000";
const SITE = "https://buymyvolvo.example";
/** After every date in the seed, so only this test's listings count. */
const LAST_RUN = new Date("2030-01-01T12:00:00Z");
const NOW = new Date("2030-01-01T15:00:00Z");
const ROLLBACK = Symbol("rollback");

describe.skipIf(!url)("ping-indexnow job (database)", () => {
  let sql: postgres.Sql;

  beforeAll(() => {
    sql = postgres(url!, { max: 2, onnotice: () => {} });
  });
  afterAll(() => sql.end());

  const run = (
    options: { siteUrl?: string; dryRun?: boolean; status?: number },
    check: (
      result: Awaited<ReturnType<typeof pingIndexNow>>,
      fetch: ReturnType<typeof vi.fn>,
    ) => void,
  ) =>
    sql
      .begin(async (tx) => {
        await tx`delete from job_runs where job_name = 'ping-indexnow'`;
        await tx`insert into job_runs (job_name, status, dry_run, started_at)
                 values ('ping-indexnow', 'succeeded', false, ${LAST_RUN})`;
        const add = (name: string, status: string, at: Date) => tx`
          insert into listings (slug, status, origin, model_id, year_model, price_cents,
            published_at, sold_at, removed_at)
          values (${`volvo-xc60-2021-teste-in${name}`}, ${status}, 'instagram', 'xc60', 2021,
            20000000, ${status === "active" ? at : new Date("2029-12-01T00:00:00Z")},
            ${status === "sold" ? at : null}, ${status === "removed" ? at : null})`;
        const after = new Date(LAST_RUN.getTime() + 3600_000);
        await add("new", "active", after);
        await add("sold", "sold", after);
        await add("removed", "removed", after);
        await add("old", "active", new Date(LAST_RUN.getTime() - 3600_000));

        const fetch = vi.fn(async () => new Response(null, { status: options.status ?? 200 }));
        const deps = createJobDeps(parseServerEnv({ HASH_SALT: SALT }), {
          siteUrl: options.siteUrl ?? SITE,
          fetch,
        });
        const ctx = {
          sql: tx as unknown as postgres.Sql,
          dryRun: options.dryRun ?? false,
          now: NOW,
          log: () => {},
          write: (fn: (t: postgres.TransactionSql) => Promise<unknown>) => fn(tx),
        } as unknown as JobContext;
        let result: Awaited<ReturnType<typeof pingIndexNow>> | Error;
        try {
          result = await pingIndexNow(ctx, deps);
        } catch (error) {
          result = error as Error;
        }
        check(result as Awaited<ReturnType<typeof pingIndexNow>>, fetch);
        throw ROLLBACK;
      })
      .catch((error) => {
        if (error !== ROLLBACK) throw error;
      });

  it("announces what went on the site, was sold or removed since the last run", async () => {
    await run({}, (result, fetch) => {
      expect(result.stats).toMatchObject({ published: 1, sold: 1, removed: 1, urls: 5 });
      expect(fetch).toHaveBeenCalledTimes(1);
      const body = JSON.parse((fetch.mock.calls[0]![1] as RequestInit).body as string);
      expect(body.host).toBe("buymyvolvo.example");
      expect(body.key).toBe(indexNowKey(SALT));
      expect(body.keyLocation).toBe(`${SITE}/indexnow-key.txt`);
      expect([...body.urlList].sort()).toEqual(
        [
          `${SITE}/`,
          `${SITE}/anuncio/volvo-xc60-2021-teste-innew`,
          `${SITE}/anuncio/volvo-xc60-2021-teste-insold`,
          `${SITE}/anuncio/volvo-xc60-2021-teste-inremoved`,
          `${SITE}/volvo/xc60`,
        ].sort(),
      );
    });
  });

  it("dry run, a local site or a refused ping", async () => {
    await run({ dryRun: true }, (result, fetch) => {
      expect(result.stats).toMatchObject({ urls: 5 });
      expect(fetch).not.toHaveBeenCalled();
    });
    await run({ siteUrl: "http://localhost:3000" }, (result, fetch) => {
      expect(result.status).toBe("skipped");
      expect(fetch).not.toHaveBeenCalled();
    });
    // A refusal fails the run: the next one sends the same pages again.
    await run({ status: 403 }, (result) => {
      expect(result).toBeInstanceOf(Error);
      expect((result as unknown as Error).message).toMatch(/HTTP 403/);
    });
  });
});
