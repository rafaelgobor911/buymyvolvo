import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getAdminListing } from "@/lib/admin/listings";
import {
  checkSuggestion,
  countPostsWithoutAccount,
  followSuggestion,
  listPostsWithoutAccount,
  listSuggestions,
  setSuggestionStatus,
  skipPostAuthor,
  suggestFromPost,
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
    const graph = () => ({ client: deps.graph(), igUserId: deps.igUserId() });
    const aurora = (await suggestion("aurora.multimarcas.demo"))!;
    const checked = await checkSuggestion(sql, {
      id: aurora.id,
      graph,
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
      graph,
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

  describe("assisted suggestions (Phase 16.4)", () => {
    const listed = async () =>
      (await listPostsWithoutAccount(sql, 500)).filter((r) => r.permalink.includes("fxm_"));
    const checkedAt = async (mediaId: string) => {
      const [row] = await sql<{ at: Date | null; by: string | null }[]>`
        select author_checked_at as at, author_checked_by as by
        from public.raw_posts where ig_media_id = ${mediaId}`;
      return row!;
    };

    it("lists only the hashtag listings with no account known", async () => {
      // tag_02 now belongs to the followed shop and tag_05 mentions @joana: only
      // tag_01 (it mentions the site, which never counts) is left.
      const tag01 = await listingOf("fxm_tag_01");
      const rows = await listed();
      expect(rows.map((r) => r.listingId)).toEqual([tag01.id]);
      expect(rows[0]).toMatchObject({ hashtag: "volvoavenda_demo", posts: 1 });
      expect(rows[0]!.title).toMatch(/^Volvo XC60/);
      expect(await countPostsWithoutAccount(sql)).toBeGreaterThanOrEqual(1);
    });

    it("turns the account the admin typed into a suggestion, with the post as evidence", async () => {
      const tag01 = await listingOf("fxm_tag_01");
      const [row] = await listed();
      const base = { listingId: tag01.id, postId: row!.postId, actor: ACTOR, now: NOW };

      expect(await suggestFromPost(sql, { ...base, handle: "loja x" })).toMatchObject({
        ok: false,
        error: expect.stringContaining("não parece"),
      });
      expect(await suggestFromPost(sql, { ...base, handle: "@buymyvolvo" })).toMatchObject({
        ok: false,
      });
      // A post of another listing is refused.
      const tag05 = await listingOf("fxm_tag_05");
      expect(
        await suggestFromPost(sql, { ...base, listingId: tag05.id, handle: "nova.loja.demo" }),
      ).toMatchObject({ ok: false, error: "Post de hashtag não encontrado neste anúncio." });

      expect(
        await suggestFromPost(sql, {
          ...base,
          handle: "https://www.instagram.com/Nova.Loja.Demo/",
        }),
      ).toEqual({
        ok: true,
        message: "@nova.loja.demo entrou em Contas sugeridas, para conferir.",
      });
      expect(await suggestion("nova.loja.demo")).toMatchObject({ status: "pending", posts: 1 });
      expect(await checkedAt("fxm_tag_01")).toMatchObject({ by: ACTOR });
      expect(await listed()).toEqual([]);
      const audit = await sql<{ action: string; entity: string }[]>`
        select action, entity from public.audit_log
        where actor = ${ACTOR} and action in ('source_suggestion.suggest', 'listing.post_author')
          and (entity_id = ${tag01.id} or entity_id = (
            select id::text from public.source_suggestions where handle = 'nova.loja.demo'))
        order by action`;
      expect(audit).toEqual([
        { action: "listing.post_author", entity: "listing" },
        { action: "source_suggestion.suggest", entity: "source_suggestion" },
      ]);

      // Typed again from the listing page: one more look, the same evidence.
      expect(await suggestFromPost(sql, { ...base, handle: "nova.loja.demo" })).toMatchObject({
        ok: true,
        message: expect.stringContaining("já estava em Contas sugeridas"),
      });
      expect(await suggestion("nova.loja.demo")).toMatchObject({ posts: 1 });
      expect((await getAdminListing(sql, tag01.id))!.post!.accounts).toEqual([
        { handle: "nova.loja.demo", status: "pending" },
      ]);
    });

    it("reopens a dismissed account, records a followed one and refuses a blocked one", async () => {
      const tag01 = await listingOf("fxm_tag_01");
      const [post] = await sql<{ id: string }[]>`
        select id from public.raw_posts where ig_media_id = 'fxm_tag_01'`;
      const base = { listingId: tag01.id, postId: post!.id, actor: ACTOR, now: NOW };

      const nova = (await suggestion("nova.loja.demo"))!;
      await setSuggestionStatus(sql, { id: nova.id, status: "dismissed", actor: ACTOR });
      expect(await suggestFromPost(sql, { ...base, handle: "nova.loja.demo" })).toMatchObject({
        ok: true,
        message: "@nova.loja.demo tinha sido dispensada e voltou para conferir.",
      });
      expect(await suggestion("nova.loja.demo")).toMatchObject({ status: "pending" });

      expect(
        await suggestFromPost(sql, { ...base, handle: "aurora.multimarcas.demo" }),
      ).toMatchObject({ ok: true, message: expect.stringContaining("já é acompanhada") });
      expect(await suggestion("aurora.multimarcas.demo")).toMatchObject({
        status: "added",
        posts: 2,
      });

      await sql`insert into public.blocklist (kind, value, reason)
                values ('ig_username', 'bloqueada.demo', 'teste')`;
      expect(await suggestFromPost(sql, { ...base, handle: "bloqueada.demo" })).toEqual({
        ok: false,
        error: "@bloqueada.demo está na blocklist.",
      });
      expect(await suggestion("bloqueada.demo")).toBeUndefined();
    });

    it("skips a listing, and a repost of the car brings it back", async () => {
      const tag01 = await listingOf("fxm_tag_01");
      // Back to "nobody looked": no evidence, not checked.
      await sql`
        delete from public.source_suggestion_posts where raw_post_id in (
          select id from public.raw_posts where ig_media_id = 'fxm_tag_01')`;
      await sql`update public.raw_posts set author_checked_at = null, author_checked_by = null
                where ig_media_id = 'fxm_tag_01'`;
      const [row] = await listed();
      expect(row).toMatchObject({ listingId: tag01.id });

      expect(
        await skipPostAuthor(sql, {
          listingId: tag01.id,
          postId: row!.postId,
          actor: ACTOR,
          now: NOW,
        }),
      ).toMatchObject({ ok: true });
      expect(await listed()).toEqual([]);
      const [skip] = await sql`
        select note from public.audit_log
        where entity_id = ${tag01.id} and action = 'listing.post_author_skip'`;
      expect(skip).toBeDefined();

      // The same car posted again with the hashtag: a new post nobody looked at.
      const [tag] = await sql<{ id: string }[]>`
        select id from public.sources where type = 'ig_hashtag' and handle = 'volvoavenda_demo'`;
      const [repost] = await sql<{ id: string }[]>`
        insert into public.raw_posts (ig_media_id, source_id, permalink, caption, posted_at,
          processing_status)
        values ('fxm_tag_repost', ${tag!.id}, 'https://www.instagram.com/p/fxm_tag_repost/',
          'XC60 de novo', ${NOW}, 'extracted')
        returning id`;
      await sql`insert into public.listing_sources (listing_id, raw_post_id)
                values (${tag01.id}, ${repost!.id})`;
      expect(await listed()).toMatchObject([{ listingId: tag01.id, postId: repost!.id, posts: 2 }]);
    });
  });
});
