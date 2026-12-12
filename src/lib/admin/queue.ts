/**
 * The moderation queue's filter as the URL carries it (`?etapa=autorizados&modelo=xc60`): shared by
 * the queue page, the listing page (previous/next) and the actions that open the next listing.
 * Pure.
 */
import type { OutreachStatus } from "@/lib/authorization/data";
import { getModel } from "@/lib/taxonomy";

/** Listings per page of the queue. */
export const QUEUE_PAGE_SIZE = 50;

/**
 * Tabs (`?etapa=`): the whole queue, and what a seller authorized (listing
 * form, or an invitation of the intermediated model). Since Phase 14 there
 * are no invitations, so "A contatar" and "Convite enviado" are gone.
 */
export const QUEUE_STEPS: { param: string; status: OutreachStatus | null; label: string }[] = [
  { param: "", status: null, label: "Todos" },
  { param: "autorizados", status: "authorized", label: "Autorizados" },
];

export interface QueueFilter {
  outreach: OutreachStatus | null;
  modelId: string | null;
}

export const NO_FILTER: QueueFilter = { outreach: null, modelId: null };

/**
 * What a decision on a listing page carries to the action (hidden fields `queue` and
 * `queue_next`): the filter's query string and the listing after this one, so the next listing
 * opened stays in the filter and follows the order the moderator was seeing.
 */
export interface QueueContext {
  query: string;
  nextId: string | null;
}

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

const read = (params: Params, key: string) => {
  const value = params instanceof URLSearchParams ? params.get(key) : params[key];
  return typeof value === "string" ? value : "";
};

/** The filter in the URL; unknown steps and models are ignored (= all). */
export function parseQueueFilter(params: Params): QueueFilter {
  const step = QUEUE_STEPS.find((s) => s.param === read(params, "etapa"));
  const modelo = read(params, "modelo");
  return {
    outreach: step?.status ?? null,
    modelId: modelo && getModel(modelo) ? modelo : null,
  };
}

/** The 1-based page in the URL (`?pagina=`), at least 1. */
export function parseQueuePage(params: Params): number {
  const page = Number(read(params, "pagina"));
  return Number.isInteger(page) && page > 1 ? page : 1;
}

/**
 * The page links of the queue: every page up to 9, else the first, the last and two on each
 * side of the current one, with null for the gaps ([1, null, 4, 5, 6, 7, 8, null, 12]).
 */
export function pageLinks(page: number, pages: number): (number | null)[] {
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (pages <= 9) return range(1, pages);
  // Five pages around the current one, kept between the first and the last.
  const from = Math.min(Math.max(2, page - 2), pages - 5);
  const to = from + 4;
  return [
    1,
    ...(from > 2 ? [null] : []),
    ...range(from, to),
    ...(to < pages - 1 ? [null] : []),
    pages,
  ];
}

/** "etapa=autorizados&modelo=xc60" (empty for the whole queue), plus extra parameters. */
export function queueQuery(filter: QueueFilter, extra: Record<string, string> = {}): string {
  const sp = new URLSearchParams();
  const step = QUEUE_STEPS.find((s) => s.status === filter.outreach && s.param);
  if (step) sp.set("etapa", step.param);
  if (filter.modelId) sp.set("modelo", filter.modelId);
  for (const [key, value] of Object.entries(extra)) if (value) sp.set(key, value);
  return sp.toString();
}

/** A path with the filter's query string ("/admin/moderacao?modelo=xc60"). */
export const withQuery = (path: string, query: string) => (query ? `${path}?${query}` : path);

/** "XC60 · Autorizados", or null for the whole queue. */
export function queueFilterLabel(filter: QueueFilter): string | null {
  const parts = [
    filter.modelId ? (getModel(filter.modelId)?.name ?? filter.modelId) : null,
    QUEUE_STEPS.find((s) => s.status === filter.outreach && s.param)?.label ?? null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}
