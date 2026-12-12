/**
 * Queue age limit (Phase 12, owner decision of 04/12/2026): what the site
 * never published and no seller authorized is deleted for good once its most
 * recent post is older than `queue_max_age_days` (20). Old posts that never
 * became a kept listing go too (third-party captions are not kept forever).
 *
 * Kept, whatever the age: anything authorized or ever published, listings
 * removed at the seller's request (the blocklist trail), and any listing with
 * a contact, a photo, a claim or a removal request. The collectors no longer
 * store unknown posts older than the limit, so nothing deleted here comes back.
 */
import { type JobContext, type JobResult, numberSetting } from "./runner";

export async function purgeStaleQueue(ctx: JobContext): Promise<JobResult> {
  const days = await numberSetting(ctx.sql, "queue_max_age_days", 20);
  if (!(days > 0)) return { status: "skipped", stats: { maxAgeDays: days } };
  const cutoff = new Date(ctx.now.getTime() - days * 86_400_000);

  const result = await ctx.write(async (tx) => {
    // The age of a listing is its most recent post (a repost renews it), or a
    // newer invitation; pasted listings count from when they were created.
    const listings = await tx<
      { id: string; status: string; origin: string; corrections: number }[]
    >`
      select l.id, l.status, l.origin,
        (select count(*)::int from public.extraction_corrections c
          where c.listing_id = l.id) as corrections
      from public.listings l
      left join public.listing_outreach o on o.listing_id = l.id
      where l.authorized_at is null and l.published_at is null
        and l.status in ('pending_review', 'rejected', 'expired')
        and not exists (select 1 from public.leads x where x.listing_id = l.id)
        and not exists (select 1 from public.listing_photos x where x.listing_id = l.id)
        and not exists (select 1 from public.listing_claims x where x.listing_id = l.id)
        and not exists (select 1 from public.removal_requests x where x.listing_id = l.id)
        and greatest(
          coalesce(
            (select max(rp.posted_at) from public.listing_sources ls
              join public.raw_posts rp on rp.id = ls.raw_post_id
              where ls.listing_id = l.id),
            case when l.origin = 'instagram' then l.first_seen_at else l.created_at end
          ),
          o.invited_at
        ) < ${cutoff}
      for update of l`;
    const ids = listings.map((l) => l.id);

    const backing = ids.length
      ? await tx<{ id: string }[]>`
          select raw_post_id as id from public.listing_sources where listing_id = any(${ids})`
      : [];
    // Sources, outreach, pasted text, corrections and view counters go with the listing (cascade).
    if (ids.length) await tx`delete from public.listings where id = any(${ids})`;

    const posts = await tx<{ id: string }[]>`
      delete from public.raw_posts rp
      where not exists (select 1 from public.listing_sources ls where ls.raw_post_id = rp.id)
        and (rp.id = any(${backing.map((b) => b.id)})
          or coalesce(rp.posted_at, rp.fetched_at) < ${cutoff})
      returning rp.id`;

    return { listings, posts: posts.length };
  });

  const count = (status: string) => result.listings.filter((l) => l.status === status).length;
  return {
    status: result.listings.length || result.posts ? "succeeded" : "skipped",
    stats: {
      maxAgeDays: days,
      cutoff: cutoff.toISOString().slice(0, 10),
      listings: result.listings.length,
      pendingReview: count("pending_review"),
      rejected: count("rejected"),
      expired: count("expired"),
      pastedByAdmin: result.listings.filter((l) => l.origin === "admin").length,
      withCorrections: result.listings.filter((l) => l.corrections > 0).length,
      rawPosts: result.posts,
    },
  };
}
