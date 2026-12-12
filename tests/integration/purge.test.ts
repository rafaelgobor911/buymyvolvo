import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { parseServerEnv } from "@/lib/env/schema";
import { processRawPost } from "@/lib/extraction/pipeline";
import { createJobDeps, runNamedJob } from "@/lib/jobs";
import { upsertPosts } from "@/lib/jobs/ingest";

const url = process.env.TEST_DATABASE_URL;
// The purge is global: a clock well before the seed's dates (November 2026)
// makes only this file's rows old, so the shared fictitious data stays intact.
const NOW = new Date("2026-03-02T12:00:00-03:00");
const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);

describe.skipIf(!url)("queue age limit and purge (database)", () => {
  let sql: postgres.Sql;
  let sourceId: string;
  const listings: Record<string, string> = {};
  const deps = createJobDeps(parseServerEnv({}), {});

  const post = async (name: string, postedDaysAgo: number, status = "extracted") => {
    const [{ id }] = await sql<{ id: string }[]>`
      insert into raw_posts (ig_media_id, source_id, permalink, caption, posted_at, fetched_at,
        processing_status)
      values (${`pg_${name}`}, ${sourceId}, ${`https://instagram.example/p/pg_${name}`},
        ${`Volvo XC60 ${name}`}, ${daysAgo(postedDaysAgo)}, ${daysAgo(postedDaysAgo)}, ${status})
      returning id`;
    return id;
  };

  /** A listing backed by posts published `postDays` ago (one per entry). */
  const listing = async (
    name: string,
    opts: {
      postDays?: number[];
      status?: string;
      authorized?: boolean;
      origin?: string;
      createdDaysAgo?: number;
    },
  ) => {
    const created = daysAgo(opts.createdDaysAgo ?? 0);
    const [{ id }] = await sql<{ id: string }[]>`
      insert into listings (slug, status, origin, model_id, year_model, price_cents, authorized_at,
        removed_at, created_at, first_seen_at)
      values (${`volvo-xc60-2020-purga-${name.replaceAll("_", "-")}`}, ${opts.status ?? "pending_review"},
        ${opts.origin ?? "instagram"}, 'xc60', 2020, 20000000,
        ${opts.authorized ? daysAgo(1) : null}, ${opts.status === "removed" ? daysAgo(1) : null},
        ${created}, ${created})
      returning id`;
    listings[name] = id;
    for (const [i, days] of (opts.postDays ?? []).entries()) {
      const rawPostId = await post(`${name}_${i}`, days);
      await sql`
        insert into listing_sources (listing_id, raw_post_id, is_primary)
        values (${id}, ${rawPostId}, ${i === 0})`;
    }
    return id;
  };

  const exists = async (name: string) =>
    (await sql`select 1 from listings where id = ${listings[name]!}`).length === 1;
  const postExists = async (name: string) =>
    (await sql`select 1 from raw_posts where ig_media_id = ${`pg_${name}`}`).length === 1;

  beforeAll(async () => {
    sql = postgres(url!, { max: 2, onnotice: () => {} });
    await sql`update app_settings set value = '20' where key = 'queue_max_age_days'`;
    [{ id: sourceId }] = await sql<{ id: string }[]>`
      insert into sources (type, handle, active) values ('ig_business_account', 'purga_test_demo', false)
      returning id`;

    await listing("old", { postDays: [30] });
    await listing("fresh", { postDays: [5] });
    await listing("reposted", { postDays: [40, 3] });
    await listing("authorized", { postDays: [30], status: "active", authorized: true });
    // Published without authorization (Phase 14), then expired: it was on the site, so it stays.
    const published = await listing("published", { postDays: [30], status: "active" });
    await sql`update listings set status = 'expired', expires_at = ${daysAgo(1)} where id = ${published}`;
    await listing("removed", { postDays: [30], status: "removed" });
    await listing("rejected", { postDays: [25], status: "rejected" });
    await listing("pasted", { origin: "admin", createdDaysAgo: 30 });
    const withLead = await listing("with_lead", { postDays: [30] });
    await sql`insert into leads (listing_id, ref_code, channel) values (${withLead}, 'VX-PURG1', 'whatsapp')`;
    const invited = await listing("invited", { postDays: [30] });
    await sql`
      insert into listing_outreach (listing_id, status, invited_at)
      values (${invited}, 'invited', ${daysAgo(2)})`;
    await post("loose_old", 25, "not_listing");
    await post("loose_fresh", 2, "not_listing");
  });

  afterAll(async () => {
    await sql.begin(async (tx) => {
      await tx`set local buymyvolvo.allow_lead_delete = 'on'`;
      await tx`delete from leads where ref_code = 'VX-PURG1'`;
    });
    await sql`delete from listings where slug like 'volvo-xc60-2020-purga-%'`;
    await sql`delete from raw_posts where source_id = ${sourceId}`;
    await sql`delete from sources where id = ${sourceId}`;
    await sql`delete from job_runs where job_name = 'purge-stale-queue'`;
    await sql`delete from job_locks where job_name = 'purge-stale-queue'`;
    await sql.end();
  });

  it("a dry run counts what would go and deletes nothing", async () => {
    const run = await runNamedJob(sql, "purge-stale-queue", deps, {
      now: NOW,
      force: true,
      dryRun: true,
    });
    expect(run.stats).toMatchObject({
      maxAgeDays: 20,
      listings: 3,
      // The old queue listing and the pasted one (also waiting in the queue).
      pendingReview: 2,
      rejected: 1,
      pastedByAdmin: 1,
    });
    // The old listing's and the rejected one's posts, plus the loose old post.
    expect(Number(run.stats.rawPosts)).toBeGreaterThanOrEqual(3);
    expect(await exists("old")).toBe(true);
    expect(await postExists("loose_old")).toBe(true);
  });

  it("deletes for good what was never published and is older than the limit", async () => {
    const run = await runNamedJob(sql, "purge-stale-queue", deps, { now: NOW, force: true });
    expect(run.status).toBe("succeeded");
    expect(Number(run.stats.listings)).toBe(3);
    for (const gone of ["old", "rejected", "pasted"]) expect(await exists(gone)).toBe(false);
    expect(await postExists("old_0")).toBe(false);
    expect(await postExists("rejected_0")).toBe(false);
    expect(await postExists("loose_old")).toBe(false);
  });

  it("keeps fresh, reposted, authorized, published, removed, contacted and recently invited listings", async () => {
    for (const kept of [
      "fresh",
      "reposted",
      "authorized",
      "published",
      "removed",
      "with_lead",
      "invited",
    ]) {
      expect(await exists(kept), kept).toBe(true);
    }
    // Old posts that back a kept listing stay with it.
    expect(await postExists("authorized_0")).toBe(true);
    expect(await postExists("reposted_0")).toBe(true);
    expect(await postExists("loose_fresh")).toBe(true);
  });

  it("does not store an unknown old post again, but keeps updating known ones", async () => {
    const media = (name: string, days: number) => ({
      id: `pg_${name}`,
      permalink: `https://instagram.example/p/pg_${name}`,
      caption: `Volvo XC60 ${name}`,
      timestamp: daysAgo(days).toISOString(),
    });
    const result = await sql.begin((tx) =>
      upsertPosts(tx, {
        sourceId,
        username: "purga_test_demo",
        media: [media("old_0", 30), media("authorized_0", 30), media("new_fresh", 1)],
        now: NOW,
        maxAgeDays: 20,
      }),
    );
    expect(result).toMatchObject({ skippedOld: 1, inserted: 1 });
    expect(result.seenIds).toHaveLength(2);
    expect(await postExists("old_0")).toBe(false);
    expect(await postExists("new_fresh")).toBe(true);
  });

  it("drops a pending post older than the limit before any AI call", async () => {
    const id = await post("pending_old", 30, "pending");
    const outcome = await processRawPost(
      sql,
      {
        id,
        ig_media_id: "pg_pending_old",
        caption: "Volvo XC60 2020 R$ 200.000",
        ig_username: "purga_test_demo",
        posted_at: daysAgo(30),
        source_type: "ig_business_account",
        bio: null,
        default_city: null,
        default_uf: null,
      },
      {
        extract: () => {
          throw new Error("must not call the AI");
        },
        now: () => NOW,
      },
      0.85,
      { maxAgeDays: 20 },
    );
    expect(outcome.outcome).toBe("too_old");
    const [row] = await sql<{ processing_status: string }[]>`
      select processing_status from raw_posts where id = ${id}`;
    expect(row!.processing_status).toBe("not_listing");
  });
});
