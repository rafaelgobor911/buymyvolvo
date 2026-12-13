/**
 * Cron entry point: GET or POST /api/cron/<job> with
 * `Authorization: Bearer <CRON_SECRET>` (the header Vercel Cron sends).
 * `?dry_run=1` runs without keeping any write; `?retry_errors=1` (process-posts)
 * first puts posts whose extraction failed back in the queue. Each job is idempotent and
 * holds a lease lock, so overlapping triggers are harmless.
 *
 * Phase 17, for the scheduled calls (Supabase Cron and the GitHub workflow):
 * - `?if_due=1`: a daily job runs only if it has not completed in the last 20 h,
 *   so every trigger can call every routine job at any hour.
 * - `?background=1`: answers 202 at once and runs the job after the response
 *   (`after()`, within maxDuration). The caller does not wait minutes for the
 *   answer (pg_net gives up after a few seconds); the result goes to job_runs.
 */
import { timingSafeEqual } from "node:crypto";

import { after } from "next/server";

import { db } from "@/lib/db/client";
import { serverEnv } from "@/lib/env/server";
import { createJobDeps, isJobName, runNamedJob } from "@/lib/jobs";
import { photoUrl } from "@/lib/photos/storage";

export const maxDuration = 300;

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function handle(request: Request, ctx: RouteContext<"/api/cron/[job]">) {
  const env = serverEnv();
  if (!env.CRON_SECRET) {
    return Response.json({ error: "CRON_SECRET não configurado." }, { status: 503 });
  }
  if (!sameSecret(request.headers.get("authorization") ?? "", `Bearer ${env.CRON_SECRET}`)) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }
  const { job } = await ctx.params;
  if (!isJobName(job)) return Response.json({ error: "Job desconhecido." }, { status: 404 });

  const query = new URL(request.url).searchParams;
  const options = {
    dryRun: query.get("dry_run") === "1",
    retryErrors: query.get("retry_errors") === "1",
    ifDue: query.get("if_due") === "1",
    // Leave room under maxDuration: sources not reached stay due for the next call.
    maxSeconds: 240,
  };
  const deps = createJobDeps(env, { photoUrl: (path) => photoUrl(path, 640) });

  if (query.get("background") === "1") {
    after(async () => {
      try {
        const run = await runNamedJob(db(), job, deps, options);
        if (run.status === "failed") console.error(`[cron] ${job} falhou: ${run.error}`);
      } catch (error) {
        console.error(`[cron] ${job} não rodou:`, error instanceof Error ? error.message : error);
      }
    });
    return Response.json({ accepted: true, job }, { status: 202 });
  }

  const run = await runNamedJob(db(), job, deps, options);
  return Response.json(run, { status: run.status === "failed" ? 500 : 200 });
}

export const GET = handle;
export const POST = handle;
