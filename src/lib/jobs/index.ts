/**
 * Job registry shared by the CLI (`npm run job`) and the cron routes
 * (/api/cron/<job>). Jobs take `sql` and their deps as parameters, so they run
 * the same way from scripts, tests and Next.js.
 */
import {
  pendingRawPostCount,
  prefilterOrigin,
  processPendingRawPosts,
  requeueFailedRawPosts,
  reprocessEditedCaptions,
} from "@/lib/extraction/pipeline";
import { sendSearchAlerts } from "@/lib/alerts/send";
import { addUsage } from "@/lib/extraction/cost";
import { prefilter } from "@/lib/extraction/prefilter";

import { collectBusinessDiscovery, collectHashtags } from "./collect";
import type { JobDeps, JobOptions } from "./deps";
import { holdUnusualValues } from "./hold-unusual";
import { pingIndexNow } from "./indexnow";
import { expireListings, tokenHealth } from "./maintenance";
import { publishQueue } from "./publish-queue";
import { purgeStaleQueue } from "./purge";
import { suggestSources } from "./suggest-sources";
import {
  type JobContext,
  type JobResult,
  type JobRun,
  numberSetting,
  runJob,
  type Sql,
} from "./runner";

export { createJobDeps, type JobDeps, type JobOptions } from "./deps";
export type { JobRun } from "./runner";

/** Time budget of a process-posts run when the caller gives none (the cron route gives 240 s). */
const PROCESS_SECONDS = 240;
/** Captions edited on Instagram re-read per run, when there is still time. */
const EDITS_PER_RUN = 20;
/** A queue this long after a run means the runs are not keeping up (Phase 17). */
const QUEUE_ALERT_AT = 300;

/**
 * Extraction of pending posts (Phase 2 pipeline) as a job. Since Phase 17 a
 * run works through the whole queue until its time budget is spent, instead
 * of stopping at 50 posts (`--limit=N` still caps it).
 */
async function processPosts(
  ctx: JobContext,
  deps: JobDeps,
  options: JobOptions,
): Promise<JobResult> {
  const started = Date.now();
  const deadline = started + (options.maxSeconds ?? PROCESS_SECONDS) * 1000;
  const limit = options.limit ?? Number.POSITIVE_INFINITY;
  const maxAgeDays = await numberSetting(ctx.sql, "queue_max_age_days", 20);
  if (ctx.dryRun) {
    // No AI calls in a dry run: report what would be sent to extraction (the whole queue).
    const pending = await ctx.sql<
      { caption: string | null; source_type: string | null; posted_at: Date | null }[]
    >`
      select rp.caption, s.type as source_type, rp.posted_at from public.raw_posts rp
      left join public.sources s on s.id = rp.source_id
      where rp.processing_status = 'pending' and rp.gone_at is null
      order by rp.fetched_at, rp.id`;
    const cutoff = maxAgeDays ? ctx.now.getTime() - maxAgeDays * 86_400_000 : null;
    const isOld = (p: { posted_at: Date | null }) =>
      cutoff !== null && p.posted_at !== null && p.posted_at.getTime() < cutoff;
    const tooOld = pending.filter(isOld).length;
    const toExtract = pending.filter(
      (p) => !isOld(p) && prefilter(p.caption, { origin: prefilterOrigin(p.source_type) }).pass,
    ).length;
    const [edited] = await ctx.sql<{ n: number }[]>`
      select count(*)::int as n from public.raw_posts rp
      join public.listing_sources ls on ls.raw_post_id = rp.id and ls.is_primary
      join public.listings l on l.id = ls.listing_id
      where rp.caption_changed_at is not null
        and (rp.reprocessed_at is null or rp.reprocessed_at < rp.caption_changed_at)
        and rp.processing_status = 'extracted' and rp.gone_at is null
        and l.status in ('active', 'pending_review') and not l.is_claimed`;
    const [failed] = await ctx.sql<{ n: number }[]>`
      select count(*)::int as n from public.raw_posts
      where processing_status = 'error' and gone_at is null
        and fetched_at > now() - interval '14 days'`;
    return {
      stats: {
        pending: pending.length,
        tooOld,
        wouldExtract: toExtract,
        editedCaptions: edited?.n ?? 0,
        failedRetryable: failed?.n ?? 0,
      },
    };
  }
  const pipelineDeps = { extract: deps.extract(), now: () => ctx.now };
  // Like the pipeline itself, this writes directly (process-posts never runs as a dry run here).
  const requeued = options.retryErrors ? await requeueFailedRawPosts(ctx.sql) : 0;
  const result = await processPendingRawPosts(ctx.sql, pipelineDeps, {
    limit,
    maxAgeDays,
    deadline,
  });
  // Captions edited after extraction: price and km follow the post (history in
  // audit_log). Each one is an AI call, so only while there is time left.
  const edits = await reprocessEditedCaptions(ctx.sql, pipelineDeps, {
    limit: deadline - Date.now() > 30_000 ? EDITS_PER_RUN : 0,
  });
  const pendingLeft = await pendingRawPostCount(ctx.sql);
  const u = addUsage(result.usage, edits.usage);
  const worked = result.processed + edits.checked;
  const alerts: string[] = [];
  if (result.outcomes.error) {
    alerts.push(
      `${result.outcomes.error} post(s) com erro na extração (ficam fora do site até reprocessar): ${result.errorMessages.join(" | ")}`,
    );
  }
  if (pendingLeft >= QUEUE_ALERT_AT) {
    alerts.push(
      `${pendingLeft} posts ainda esperando o processamento: as execuções agendadas podem não estar rodando de hora em hora.`,
    );
  }
  return {
    status: worked ? "succeeded" : "skipped",
    alerts,
    stats: {
      processed: result.processed,
      pendingLeft,
      ...(options.retryErrors ? { requeued } : {}),
      ...result.outcomes,
      ...(edits.checked
        ? {
            captionsRechecked: edits.checked,
            captionUpdates: edits.updated,
            captionErrors: edits.errors,
          }
        : {}),
    },
    tokensIn: u.inputTokens + u.cacheReadTokens + u.cacheWriteTokens,
    tokensOut: u.outputTokens,
    aiCostUsd: Math.round((result.costUsd + edits.costUsd) * 10_000) / 10_000,
  };
}

/** Daily jobs: scheduled calls skip them for 20 h after a completed run. */
const DAILY = 20 * 60;

interface JobSpec {
  description: string;
  lockSeconds: number;
  /**
   * With `ifDue` (the scheduled calls, Phase 17): skip the job when it last
   * completed less than this many minutes ago. Manual runs always run.
   */
  minIntervalMinutes?: number;
  run: (ctx: JobContext, deps: JobDeps, options: JobOptions) => Promise<JobResult>;
}

export const JOBS = {
  "collect-business-discovery": {
    description: "Lê os posts recentes das contas de lojas (a cada 2–3h)",
    lockSeconds: 900,
    run: collectBusinessDiscovery,
  },
  "collect-hashtags": {
    description: "Lê as hashtags das últimas 24h dentro do orçamento de 30 por 7 dias (a cada 1h)",
    lockSeconds: 900,
    run: collectHashtags,
  },
  "process-posts": {
    description: "Pré-filtro + extração com IA dos posts pendentes",
    lockSeconds: 900,
    run: processPosts,
  },
  "suggest-sources": {
    description:
      "Junta as contas citadas (@) nas legendas dos anúncios de hashtag do Brasil, para o admin conferir e seguir (a cada 1h, sem chamar a API)",
    lockSeconds: 120,
    run: (ctx: JobContext) => suggestSources(ctx),
  },
  "token-health": {
    description: "Confere validade, vencimento e permissões do token (diário)",
    lockSeconds: 120,
    minIntervalMinutes: DAILY,
    run: (ctx: JobContext, deps: JobDeps) => tokenHealth(ctx, deps),
  },
  "expire-listings": {
    description: "Expira anúncios só de hashtag após o prazo configurado (diário)",
    lockSeconds: 120,
    minIntervalMinutes: DAILY,
    run: (ctx: JobContext) => expireListings(ctx),
  },
  "send-search-alerts": {
    description:
      "Envia os alertas de busca com os anúncios novos, os avisos de renovação e apaga alertas vencidos ou não confirmados (a cada 1h)",
    lockSeconds: 600,
    run: (ctx: JobContext, deps: JobDeps) => sendSearchAlerts(ctx, deps),
  },
  "ping-indexnow": {
    description:
      "Avisa o Bing (IndexNow) dos anúncios que entraram, foram vendidos ou removidos desde a última vez (a cada 1h)",
    lockSeconds: 120,
    run: (ctx: JobContext, deps: JobDeps) => pingIndexNow(ctx, deps),
  },
  "purge-stale-queue": {
    description:
      "Apaga de vez a fila antiga: anúncios nunca publicados e sem autorização, e posts com mais dias que o limite (diário)",
    lockSeconds: 300,
    minIntervalMinutes: DAILY,
    run: (ctx: JobContext) => purgeStaleQueue(ctx),
  },
  "publish-queue": {
    description:
      "Publica de uma vez a fila da moderação, com as checagens que ainda pedem uma pessoa (uma vez, na volta ao contato direto)",
    lockSeconds: 300,
    run: (ctx: JobContext) => publishQueue(ctx),
  },
  "hold-unusual-values": {
    description:
      "Devolve à moderação os anúncios no ar com preço ou km fora do comum (uma vez, na Fase 15a)",
    lockSeconds: 300,
    run: (ctx: JobContext) => holdUnusualValues(ctx),
  },
} satisfies Record<string, JobSpec>;

export type JobName = keyof typeof JOBS;
export const JOB_NAMES = Object.keys(JOBS) as JobName[];
export const isJobName = (value: string): value is JobName => value in JOBS;
/** Run once by hand (admin or workflow), never by `npm run job -- all`. */
export const ONE_OFF_JOBS: readonly JobName[] = ["publish-queue", "hold-unusual-values"];
/** What `all` runs: collection, processing and maintenance, in this order. */
export const ROUTINE_JOB_NAMES = JOB_NAMES.filter((name) => !ONE_OFF_JOBS.includes(name));

/**
 * When the job last finished its work (a real run that succeeded, or found
 * nothing to do; a run skipped because another one held the lock does not count).
 */
export async function lastCompletedRun(sql: Sql, name: JobName): Promise<Date | null> {
  const [row] = await sql<{ at: Date | null }[]>`
    select max(started_at) as at from public.job_runs
    where job_name = ${name} and not dry_run
      and (status = 'succeeded' or (status = 'skipped' and coalesce(stats->>'reason', '') <> 'locked'))`;
  return row?.at ?? null;
}

export async function runNamedJob(
  sql: Sql,
  name: JobName,
  deps: JobDeps,
  options: JobOptions = {},
): Promise<JobRun> {
  const job: JobSpec = JOBS[name];
  if (options.ifDue && job.minIntervalMinutes) {
    // Scheduled calls of a daily job: the first call of the day runs it, the
    // rest return at once (no job_runs row), whatever hour the trigger fires.
    const last = await lastCompletedRun(sql, name);
    const now = options.now ?? new Date();
    if (last && now.getTime() - last.getTime() < job.minIntervalMinutes * 60_000) {
      return {
        id: null,
        job: name,
        status: "skipped",
        dryRun: options.dryRun ?? false,
        durationMs: 0,
        stats: { reason: "not_due", lastRunAt: last.toISOString() },
        alerts: [],
      };
    }
  }
  return runJob(sql, name, (ctx) => job.run(ctx, deps, options), {
    dryRun: options.dryRun,
    now: options.now,
    log: options.log,
    lockSeconds: job.lockSeconds,
  });
}
