/**
 * Tells Bing, through IndexNow, which pages changed since the last successful
 * run (Phase 15a, every hour): listings that went on the site, were sold or
 * were removed, their model pages and the home page. Only on the public site
 * (`canAnnounce`); the first run looks back one day. A failed request fails
 * the run, so the next one sends the same pages again.
 */
import { canAnnounce, indexNowKey, INDEXNOW_MAX_URLS, submitIndexNow } from "@/lib/seo/indexnow";
import { landingPath } from "@/lib/seo/landing";

import type { JobDeps } from "./deps";
import type { JobContext, JobResult } from "./runner";

export const INDEXNOW_JOB = "ping-indexnow";

export async function pingIndexNow(ctx: JobContext, deps: JobDeps): Promise<JobResult> {
  const siteUrl = deps.siteUrl();
  if (deps.mode === "fixtures" || !canAnnounce(siteUrl)) {
    return { status: "skipped", stats: { reason: "not_public_site" } };
  }
  const [last] = await ctx.sql<{ at: Date | null }[]>`
    select max(started_at) as at from public.job_runs
    where job_name = ${INDEXNOW_JOB} and status = 'succeeded' and not dry_run`;
  const since = last?.at ?? new Date(ctx.now.getTime() - 86_400_000);

  const changed = await ctx.sql<{ slug: string; model_id: string | null; status: string }[]>`
    select l.slug, l.model_id, l.status from public.listings l
    where (l.status = 'active' and l.published_at > ${since})
      or (l.status = 'sold' and l.sold_at > ${since})
      or (l.status = 'removed' and l.removed_at > ${since})
    order by l.slug
    limit ${INDEXNOW_MAX_URLS - 200}`;
  const url = (path: string) => new URL(path, siteUrl).toString();
  const urls = new Set<string>();
  if (changed.length) urls.add(url("/"));
  for (const row of changed) {
    urls.add(url(`/anuncio/${row.slug}`));
    if (row.model_id) urls.add(url(landingPath({ modelId: row.model_id })));
  }
  const stats = {
    since: since.toISOString(),
    published: changed.filter((r) => r.status === "active").length,
    sold: changed.filter((r) => r.status === "sold").length,
    removed: changed.filter((r) => r.status === "removed").length,
    urls: urls.size,
  };
  if (!urls.size || ctx.dryRun) return { status: "succeeded", stats };

  const result = await submitIndexNow([...urls], {
    siteUrl,
    key: indexNowKey(deps.alertKey()),
    fetch: deps.fetch,
  });
  if (result.status !== 200 && result.status !== 202) {
    throw new Error(
      `IndexNow respondeu HTTP ${result.status} (403/422: a chave em /indexnow-key.txt ou o domínio não conferem; 429: muitas chamadas).`,
    );
  }
  return { status: "succeeded", stats: { ...stats, httpStatus: result.status } };
}
