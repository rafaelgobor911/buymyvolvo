import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { AdminSkeleton, PageTitle } from "@/components/admin/bits";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { requireAdmin } from "@/lib/admin/auth";
import {
  moderationCounts,
  moderationModels,
  moderationPage,
  nextInQueue,
} from "@/lib/admin/listings";
import {
  pageLinks,
  parseQueueFilter,
  parseQueuePage,
  QUEUE_PAGE_SIZE,
  QUEUE_STEPS,
  queueQuery,
  withQuery,
} from "@/lib/admin/queue";
import { OUTREACH_LABELS, type OutreachStatus } from "@/lib/authorization/data";
import { db } from "@/lib/db/client";
import { RED_FLAG_LABELS, type RedFlag } from "@/lib/extraction/schema";
import { formatPlace, formatPrice, formatRelativeDays } from "@/lib/listings/format";
import { getModel } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Moderação" };

const OK_MESSAGES: Record<string, string> = {
  aprovado: "Anúncio aprovado e publicado.",
  rejeitado: "Anúncio rejeitado.",
  recusado: "Recusa do vendedor registrada.",
};

const OUTREACH_STYLE: Record<OutreachStatus, string> = {
  to_contact: "border-border text-muted-foreground",
  invited: "border-warning/60 text-warning-foreground",
  authorized: "border-primary/40 text-primary",
  declined: "border-destructive/40 text-destructive",
};

const modelName = (id: string) => getModel(id)?.name ?? id;

/** Page links: 44px targets (also on the phone). */
const PAGE_LINK =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-3 text-primary hover:bg-muted";

export default function ModerationPage(props: PageProps<"/admin/moderacao">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <QueueView searchParams={props.searchParams} />
    </Suspense>
  );
}

async function QueueView({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  await requireAdmin();
  const params = await searchParams;
  const ok = typeof params.ok === "string" ? params.ok : null;
  const filter = parseQueueFilter(params);
  const step = QUEUE_STEPS.find((s) => s.status === filter.outreach) ?? QUEUE_STEPS[0]!;
  const sql = db();
  const [result, counts, allCounts, models, firstId] = await Promise.all([
    moderationPage(sql, filter, parseQueuePage(params)),
    // The tabs count within the model chosen; the title counts the whole queue.
    moderationCounts(sql, filter),
    filter.modelId ? moderationCounts(sql) : null,
    moderationModels(sql, filter),
    nextInQueue(sql, "", filter),
  ]);
  const { items: queue, total: shown, page, pages } = result;
  const sum = (c: Record<OutreachStatus, number>) => Object.values(c).reduce((a, b) => a + b, 0);
  const total = sum(allCounts ?? counts);
  const inModel = sum(counts);
  const query = queueQuery(filter);
  const itemHref = (id: string) => withQuery(`/admin/moderacao/${id}`, query);
  const pageHref = (p: number) =>
    withQuery("/admin/moderacao", queueQuery(filter, p > 1 ? { pagina: String(p) } : {}));
  // A model chosen with nothing at this step still shows in the select.
  const modelOptions =
    filter.modelId && !models.some((m) => m.id === filter.modelId)
      ? [...models, { id: filter.modelId, name: modelName(filter.modelId), count: 0 }]
      : models;
  const firstShown = (page - 1) * QUEUE_PAGE_SIZE + 1;
  const lastShown = firstShown + queue.length - 1;
  const now = new Date();
  return (
    <div className="flex flex-col gap-5">
      <PageTitle title={`Moderação (${total})`}>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/anuncios/novo"
            className={cn(buttonVariants({ variant: "outline" }), "h-10 rounded-xl px-4")}
          >
            Novo anúncio a partir de texto
          </Link>
          {firstId && (
            <Link href={itemHref(firstId)} className={cn(buttonVariants(), "h-10 rounded-xl px-4")}>
              Começar pelo mais antigo
            </Link>
          )}
        </div>
      </PageTitle>
      {ok && OK_MESSAGES[ok] && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg bg-secondary px-3 py-2 text-sm"
        >
          <CheckCircle2 className="size-4 text-primary" aria-hidden />
          {OK_MESSAGES[ok]}{" "}
          {shown > 0
            ? null
            : filter.modelId || step.status
              ? "Não há mais anúncios nesta seleção."
              : "A fila acabou."}
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        Anúncios com dados bons e sinais claros de que são do Brasil vão ao ar sozinhos. Aqui ficam
        os que pedem uma pessoa: revise os dados e aprove ou rejeite.
      </p>
      <form
        action="/admin/moderacao"
        className="flex flex-wrap items-end gap-2"
        aria-label="Filtrar a fila"
      >
        {step.param && <input type="hidden" name="etapa" value={step.param} />}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="fila-modelo" className="text-sm font-medium">
            Modelo
          </label>
          <NativeSelect id="fila-modelo" name="modelo" defaultValue={filter.modelId ?? ""}>
            <NativeSelectOption value="">Todos os modelos</NativeSelectOption>
            {modelOptions.map((m) => (
              <NativeSelectOption key={m.id} value={m.id}>
                {m.name} ({m.count})
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
        {filter.modelId && (
          <Link
            href={withQuery("/admin/moderacao", queueQuery({ ...filter, modelId: null }))}
            className="px-1 py-2 text-sm text-primary hover:underline"
          >
            Limpar filtro
          </Link>
        )}
      </form>
      <nav aria-label="Partes da fila" className="flex flex-wrap gap-1 border-b border-border">
        {QUEUE_STEPS.map((s) => {
          const n = s.status ? counts[s.status] : inModel;
          const current = s === step;
          return (
            <Link
              key={s.param}
              href={withQuery("/admin/moderacao", queueQuery({ ...filter, outreach: s.status }))}
              aria-current={current ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm",
                current
                  ? "border-primary font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {s.label} ({n})
            </Link>
          );
        })}
      </nav>
      {queue.length === 0 ? (
        <p className="text-muted-foreground">
          {filter.modelId || step.status
            ? "Nenhum anúncio nesta seleção."
            : "Nenhum anúncio esperando moderação."}
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {pages > 1 ? `${firstShown}–${lastShown} de ${shown}` : `${shown}`}{" "}
            {shown === 1 ? "anúncio" : "anúncios"}
          </p>
          <ol className="flex flex-col gap-2" start={firstShown}>
            {queue.map((item) => (
              <li key={item.id}>
                <Link
                  href={itemHref(item.id)}
                  className="flex flex-col gap-1.5 rounded-xl border border-border bg-card p-4 hover:border-primary/40 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="font-medium">
                      Volvo {item.title} {item.yearModel ?? ""}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {[formatPrice(item.priceCents), formatPlace(item.city, item.uf)]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    {item.firstIssue && (
                      <span className="text-sm text-warning-foreground">{item.firstIssue}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:justify-end">
                    {(item.outreach === "authorized" || item.outreach === "declined") && (
                      <Badge variant="outline" className={OUTREACH_STYLE[item.outreach]}>
                        {OUTREACH_LABELS[item.outreach]}
                      </Badge>
                    )}
                    {item.redFlags
                      .filter((f) => f !== "sem_contato")
                      .map((f) => (
                        <Badge
                          key={f}
                          variant="outline"
                          className="border-warning/60 text-warning-foreground"
                        >
                          {RED_FLAG_LABELS[f as RedFlag]?.split(" (")[0] ?? f}
                        </Badge>
                      ))}
                    {item.confidence !== null && (
                      <span>confiança {item.confidence.toFixed(2).replace(".", ",")}</span>
                    )}
                    <span>{formatRelativeDays(item.createdAt, now)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ol>
          {pages > 1 && (
            <nav aria-label="Páginas da fila" className="flex flex-wrap items-center gap-1 text-sm">
              {page > 1 && (
                <Link href={pageHref(page - 1)} className={PAGE_LINK}>
                  Anterior
                </Link>
              )}
              {pageLinks(page, pages).map((p, i) =>
                p === null ? (
                  <span key={`gap-${i}`} className="px-1 text-muted-foreground" aria-hidden>
                    …
                  </span>
                ) : p === page ? (
                  <span
                    key={p}
                    aria-current="page"
                    className={cn(PAGE_LINK, "bg-secondary font-medium text-foreground")}
                  >
                    <span className="sr-only">Página </span>
                    {p}
                  </span>
                ) : (
                  <Link key={p} href={pageHref(p)} className={PAGE_LINK}>
                    <span className="sr-only">Página </span>
                    {p}
                  </Link>
                ),
              )}
              {page < pages && (
                <Link href={pageHref(page + 1)} className={PAGE_LINK}>
                  Próxima
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
