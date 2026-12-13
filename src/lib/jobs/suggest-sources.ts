/**
 * Suggested accounts (Phase 16): the accounts mentioned ("@loja") in the
 * captions of hashtag listings from Brazil. No API call: it only reads posts
 * already collected. The admin checks each suggestion with Business Discovery
 * and decides (lib/admin/suggestions.ts); nothing is followed automatically.
 *
 * Read: hashtag posts with a listing that is not rejected or removed, whose
 * caption passes the Brazil check for hashtags. Never suggested: the site's
 * own account, Made by Sweden, Volvo's official accounts, accounts already
 * followed, blocklisted accounts and the accounts of removed listings.
 */
import { brazilMarket } from "@/lib/extraction/market";
import { captionMentions } from "@/lib/instagram/mentions";
import { site } from "@/lib/site";

import type { JobContext, JobResult } from "./runner";

export const SUGGEST_ACTOR = "system:suggest-sources";

export async function suggestSources(ctx: JobContext): Promise<JobResult> {
  const posts = await ctx.sql<{ id: string; caption: string | null }[]>`
    select distinct rp.id, rp.caption
    from public.raw_posts rp
    join public.sources s on s.id = rp.source_id and s.type = 'ig_hashtag'
    join public.listing_sources ls on ls.raw_post_id = rp.id
    join public.listings l on l.id = ls.listing_id
    where l.status not in ('rejected', 'removed') and rp.caption like '%@%'`;
  const excluded = new Set(
    (
      await ctx.sql<{ handle: string }[]>`
        select handle from public.sources where type = 'ig_business_account'
        union select value from public.blocklist where kind = 'ig_username'
        union select lower(contact_ig_username) from public.listings
          where status = 'removed' and contact_ig_username is not null`
    ).map((r) => r.handle),
  );

  const evidence = new Map<string, string[]>();
  let foreign = 0;
  for (const post of posts) {
    if (!brazilMarket(post.caption, { origin: "hashtag" }).brazil) {
      foreign++;
      continue;
    }
    for (const handle of captionMentions(post.caption, site.instagramHandle)) {
      if (excluded.has(handle)) continue;
      evidence.set(handle, [...(evidence.get(handle) ?? []), post.id]);
    }
  }

  const written = await ctx.write(async (tx) => {
    let created = 0;
    let newEvidence = 0;
    for (const [handle, postIds] of evidence) {
      const [fresh] = await tx<{ id: string }[]>`
        insert into public.source_suggestions (handle, first_seen_at, last_seen_at)
        values (${handle}, ${ctx.now}, ${ctx.now})
        on conflict (handle) do nothing
        returning id`;
      const [known] = fresh
        ? [fresh]
        : await tx<{ id: string }[]>`
            select id from public.source_suggestions where handle = ${handle}`;
      if (fresh) created++;
      const added = await tx`
        insert into public.source_suggestion_posts (suggestion_id, raw_post_id)
        select ${known!.id}, unnest(${postIds}::uuid[])
        on conflict do nothing
        returning raw_post_id`;
      newEvidence += added.length;
      if (added.length && !fresh) {
        await tx`update public.source_suggestions set last_seen_at = ${ctx.now} where id = ${known!.id}`;
      }
    }
    // Followed through Fontes in the meantime: the suggestion is done.
    const followed = await tx`
      update public.source_suggestions g set status = 'added', source_id = s.id,
        decided_by = coalesce(g.decided_by, ${SUGGEST_ACTOR}), decided_at = coalesce(g.decided_at, ${ctx.now})
      from public.sources s
      where s.type = 'ig_business_account' and s.handle = g.handle and g.status = 'pending'
      returning g.id`;
    // Blocked since it was suggested (a removal, for instance).
    const blocked = await tx`
      update public.source_suggestions g set status = 'dismissed',
        decided_by = ${SUGGEST_ACTOR}, decided_at = ${ctx.now}
      from public.blocklist b
      where b.kind = 'ig_username' and b.value = g.handle and g.status in ('pending', 'personal')
      returning g.id`;
    const [{ pending }] = await tx<{ pending: number }[]>`
      select count(*)::int as pending from public.source_suggestions where status = 'pending'`;
    return { created, newEvidence, followed: followed.length, blocked: blocked.length, pending };
  });

  return {
    status: posts.length ? "succeeded" : "skipped",
    stats: {
      postsWithMentions: posts.length,
      notBrazil: foreign,
      accounts: evidence.size,
      newSuggestions: written.created,
      newEvidence: written.newEvidence,
      followedMeanwhile: written.followed,
      blocked: written.blocked,
      pending: written.pending,
    },
  };
}
