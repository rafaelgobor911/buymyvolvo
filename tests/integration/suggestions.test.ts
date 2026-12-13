import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  listSuggestions,
  checkSuggestion,
  followSuggestion,
  setSuggestionStatus,
} from "@/lib/admin/suggestions";
import { parseServerEnv } from "@/lib/env/schema";
import { emptyUsage } from "@/lib/extraction/cost";
import type { ExtractResult } from "@/lib/extraction/extract";
import type { Extraction } from "@/lib/extraction/schema";
import { createFixtureWorld, type FixtureWorld } from "@/lib/instagram/fixtures";
import { createJobDeps, type JobDeps, runNamedJob } from "@/lib/jobs";

const url = process.env.TEST_DATABASE_URL;
const NOW = new Date("2026-12-13T12:00:00-03:00");
const ACTOR = "admin:teste";

/** Each fixture caption with a model and an "R$" price is a listing. */
function stubExtraction(caption: string): Extraction {
  const model = /\b(XC\d0|S\d0|V\d0)\b/.exec(caption)?.[1] ?? null;
  const price = /R\$\s*([\d.]+)/.exec(caption);
  const year = [...caption.matchAll(/\b(20[0-2]\d)\b/g)].at(-1)?.[1];
  const forSale = !!model && !!price;
  return {
    is_vehicle_for_sale: forSale,
    confidence: 0.95,
    model: forSale ? model : null,
    engine: null,
    trim: null,
    version_text: null,
    year_fab: null,
    year_model: forSale && year ? Number(year) : null,
    km: null,
    km_text: null,
    price: null,
    price_text: forSale ? price[0] : null,
    city: null,
    uf: null,
    color: null,
    transmission: null,
    fuel: null,
    options: [],
    seller_type: "particular",
    phones: [],
    summary_ptbr: forSale ? "Carro em bom estado, com manutenção em dia." : "",
    red_flags: [],
  };
}

describe.skipIf(!url)("suggested accounts (fixtures)", () => {
  let sql: postgres.Sql;
  let world: FixtureWorld;
  let deps: JobDeps;

  const cleanup = async () => {
    const fx = sql`select id from public.raw_posts where ig_media_id like 'fx%'`;
    const listings = sql`select listing_id from public.listing_sources where raw_post_id in (${fx})`;
    await sql`delete from public.listings where id in (${listings})`;
    await sql`delete from public.raw_posts where ig_media_id like 'fx%'`;
    await sql`delete from public.source_suggestions where handle ~ '[._]demo$'`;
    await sql`delete from public.sources where handle ~ '[._]demo$'`;
    await sql`delete from public.blocklist where kind = 'ig_username' and value ~ '[._]demo$'`;
    await sql`delete from public.hashtag_budget where ig_user_id like 'fx%'`;
    await sql`delete from public.job_runs`;
    await sql`delete from public.job_locks`;
  };
  const run = (name: Parameters<typeof runNamedJob>[1], options = {}) =>
    runNamedJob(sql, name, deps, { now: NOW, force: true, ...options });
  const suggestion = async (handle: string) => {
    const [row] = await sql<{ id: string; status: string; posts: number }[]>`
      select g.id, g.status,
        (select count(*)::int from public.source_suggestion_posts p where p.suggestion_id = g.id) as posts
      from public.source_suggestions g where g.handle = ${handle}`;
    return row;
  };
  const listingOf = async (mediaId: string) => {
    const [row] = await sql<{ id: string; contact_ig_username: string | null; source: string }[]>`
      select l.id, l.contact_ig_username, s.handle as source from public.listings l
      join public.listing_sources ls on ls.listing_id = l.id
      join public.raw_posts rp on rp.id = ls.raw_post_id
      join public.sources s on s.id = rp.source_id
      where rp.ig_media_id = ${mediaId}`;
    return row!;
  };

  beforeAll(async () => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
    await cleanup();
    world = createFixtureWorld(NOW);
    deps = createJobDeps(parseServerEnv({}), {
      fixtures: world,
      extract: async (input): Promise<ExtractResult> => ({
        output: stubExtraction(input.caption),
        model: "stub",
        usage: emptyUsage(),
        attempts: 1,
      }),
    });
    for (const tag of Object.keys(world.hashtags)) {
      await sql`insert into public.sources (type, handle, poll_interval_minutes) values ('ig_hashtag', ${tag}, 1440)`;
    }
    await run("collect-hashtags");
    await run("process-posts", { limit: 100 });
  });

  afterAll(async () => {
    await cleanup();
    await sql.end();
  });

  it("suggests the accounts mentioned in Brazilian hashtag listings, never the site's own", async () => {
    const dry = await run("suggest-sources", { dryRun: true });
    expect(dry.stats).toMatchObject({ newSuggestions: 2 });
    expect(await suggestion("aurora.multimarcas.demo")).toBeUndefined();

    const first = await run("suggest-sources");
    expect(first.status).toBe("succeeded");
    expect(first.stats).toMatchObject({
      accounts: 2,
      newSuggestions: 2,
      newEvidence: 2,
      pending: 2,
    });
    expect(await suggestion("aurora.multimarcas.demo")).toMatchObject({
      status: "pending",
      posts: 1,
    });
    expect(await suggestion("joana.particular.demo")).toMatchObject({
      status: "pending",
      posts: 1,
    });
    expect(await suggestion("buymyvolvo")).toBeUndefined();

    const again = await run("suggest-sources");
    expect(again.stats).toMatchObject({ newSuggestions: 0, newEvidence: 0, pending: 2 });

    const [aurora] = (await listSuggestions(sql, "pending")).filter(
      (s) => s.handle === "aurora.multimarcas.demo",
    );
    expect(aurora!.listings).toHaveLength(1);
    expect(aurora!.listings[0]!.title).toMatch(/^Volvo XC40/);
  });

  it("never suggests a blocklisted account", async () => {
    await sql`insert into public.blocklist (kind, value, reason)
              values ('ig_username', 'joana.particular.demo', 'teste')`;
    const result = await run("suggest-sources");
    expect(result.stats).toMatchObject({ blocked: 1, pending: 1 });
    expect(await suggestion("joana.particular.demo")).toMatchObject({ status: "dismissed" });
    await sql`delete from public.blocklist where value = 'joana.particular.demo'`;
    await sql`update public.source_suggestions set status = 'pending', decided_by = null, decided_at = null
              where handle = 'joana.particular.demo'`;
  });

  it("checks an account with Business Discovery: profile and counts, or personal", async () => {
    const client = deps.graph();
    const aurora = (await suggestion("aurora.multimarcas.demo"))!;
    const checked = await checkSuggestion(sql, {
      id: aurora.id,
      client,
      igUserId: deps.igUserId(),
      actor: ACTOR,
      now: NOW,
    });
    expect(checked).toMatchObject({ ok: true });
    const [profile] = await sql`
      select ig_name, recent_posts, recent_listing_posts, last_post_at, status
      from public.source_suggestions where id = ${aurora.id}`;
    // 3 cars (the hashtag post and two more) and a store-hours post.
    expect(profile).toMatchObject({
      ig_name: "Aurora Multimarcas (demo)",
      recent_posts: 4,
      recent_listing_posts: 3,
      status: "pending",
    });

    const joana = (await suggestion("joana.particular.demo"))!;
    const personal = await checkSuggestion(sql, {
      id: joana.id,
      client,
      igUserId: deps.igUserId(),
      actor: ACTOR,
      now: NOW,
    });
    expect(personal).toMatchObject({ ok: true });
    expect(await suggestion("joana.particular.demo")).toMatchObject({ status: "personal" });
  });

  it("dismisses and reopens, and never follows twice", async () => {
    const joana = (await suggestion("joana.particular.demo"))!;
    expect(
      await setSuggestionStatus(sql, { id: joana.id, status: "dismissed", actor: ACTOR }),
    ).toMatchObject({ ok: true });
    expect(await suggestion("joana.particular.demo")).toMatchObject({ status: "dismissed" });
    await setSuggestionStatus(sql, { id: joana.id, status: "pending", actor: ACTOR });
    expect(await suggestion("joana.particular.demo")).toMatchObject({ status: "pending" });
    expect(
      await setSuggestionStatus(sql, { id: "not-a-uuid", status: "dismissed", actor: ACTOR }),
    ).toMatchObject({ ok: false });
  });

  it("follows an account, which then adopts its hashtag post: re-read, credited, with the @", async () => {
    const before = await listingOf("fxm_tag_02");
    expect(before).toMatchObject({ contact_ig_username: null, source: "volvoavenda_demo" });

    const aurora = (await suggestion("aurora.multimarcas.demo"))!;
    expect(await followSuggestion(sql, { id: aurora.id, actor: ACTOR })).toMatchObject({
      ok: true,
    });
    expect(await followSuggestion(sql, { id: aurora.id, actor: ACTOR })).toMatchObject({
      ok: false,
    });
    const [source] = await sql<{ id: string; ig_name: string | null; poll: number }[]>`
      select id, ig_name, poll_interval_minutes as poll from public.sources
      where type = 'ig_business_account' and handle = 'aurora.multimarcas.demo'`;
    expect(source).toMatchObject({ ig_name: "Aurora Multimarcas (demo)", poll: 180 });
    const [audit] = await sql`
      select action from public.audit_log where entity = 'source' and entity_id = ${source!.id}`;
    expect(audit).toMatchObject({ action: "source.add" });

    const collect = await run("collect-business-discovery");
    expect(collect.stats).toMatchObject({ scanned: 1, adopted: 1 });
    const after = await listingOf("fxm_tag_02");
    expect(after).toMatchObject({
      id: before.id,
      contact_ig_username: "aurora.multimarcas.demo",
      source: "aurora.multimarcas.demo",
    });
    const [adopted] = await sql`
      select actor from public.audit_log
      where entity = 'listing' and entity_id = ${before.id} and action = 'listing.source_adopted'`;
    expect(adopted).toMatchObject({ actor: "system:collect-business-discovery" });

    // Followed now: no longer suggested, and a second scan adopts nothing new.
    expect(await suggestion("aurora.multimarcas.demo")).toMatchObject({ status: "added" });
    expect((await run("collect-business-discovery")).stats).toMatchObject({ adopted: 0 });
    // Its hashtag post is no longer read by suggest-sources (it belongs to the shop).
    expect((await run("suggest-sources")).stats).toMatchObject({ accounts: 1 });
  });
});
