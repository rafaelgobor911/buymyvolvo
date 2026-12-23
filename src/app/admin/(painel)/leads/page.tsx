import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { AdminSkeleton, formatDateTime, PageTitle, StatusBadge } from "@/components/admin/bits";
import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/admin/auth";
import {
  contactFunnel,
  type ContactFunnel,
  leadsByDay,
  leadsByListing,
  leadsBySeller,
  recentLeads,
  type RecentLead,
  REPORT_DAYS,
  reportDays,
} from "@/lib/admin/leads-report";
import type { AdminStatus } from "@/lib/admin/listings";
import { db } from "@/lib/db/client";
import { BOUNCE_LABELS } from "@/lib/leads/click-check";
import { type FollowupResult, RESULT_LABELS } from "@/lib/leads/followup";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Leads" };

export default function LeadsPage(props: PageProps<"/admin/leads">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <LeadsView searchParams={props.searchParams} />
    </Suspense>
  );
}

const pct = (rate: number | null) =>
  rate === null ? "—" : `${(rate * 100).toFixed(1).replace(".", ",")}%`;

const dayLabel = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

async function LeadsView({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  await requireAdmin();
  const { dias, contatos } = await searchParams;
  const days = reportDays(dias);
  const showUnconfirmed = contatos === "nao-confirmados";
  const sql = db();
  const [byDay, byListing, bySeller, funnel, recent] = await Promise.all([
    leadsByDay(sql, days),
    leadsByListing(sql, days),
    leadsBySeller(sql, days),
    contactFunnel(sql, days),
    recentLeads(sql, { days, confirmed: !showUnconfirmed }),
  ]);
  const totals = byDay.reduce(
    (acc, d) => ({
      leads: acc.leads + d.leads,
      clicks: acc.clicks + d.clicks,
      views: acc.views + d.views,
    }),
    { leads: 0, clicks: 0, views: 0 },
  );
  const maxLeads = Math.max(1, ...byDay.map((d) => d.leads));

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Leads">
        <a
          href={`/admin/leads/csv?dias=${days}`}
          className={cn(buttonVariants({ variant: "outline" }), "h-10 rounded-xl px-4")}
        >
          <Download aria-hidden />
          Exportar CSV
        </a>
      </PageTitle>

      <nav aria-label="Período" className="flex gap-1 text-sm">
        {REPORT_DAYS.map((d) => (
          <Link
            key={d}
            href={`/admin/leads?dias=${d}`}
            aria-current={d === days ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 text-muted-foreground hover:bg-muted",
              d === days && "bg-secondary text-foreground",
            )}
          >
            {d} dias
          </Link>
        ))}
      </nav>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Contatos confirmados", totals.leads],
          ["Cliques", totals.clicks],
          ["Visitas aos anúncios", totals.views],
          ["Taxa de contato", pct(totals.views ? totals.leads / totals.views : null)],
        ].map(([label, value]) => (
          <div
            key={label}
            className="flex flex-col gap-1 rounded-xl border border-border bg-card p-4"
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="-mt-3 text-xs text-muted-foreground">
        Contato confirmado = clique no botão que o navegador confirmou ter vindo da página do
        anúncio (cliques repetidos do mesmo aparelho em 24 h contam uma vez). Visitas são contadas
        pelo navegador depois que a página carrega. Taxa = contatos ÷ visitas.
      </p>

      <FunnelSection funnel={funnel} days={days} />

      <RecentSection
        recent={recent}
        days={days}
        showUnconfirmed={showUnconfirmed}
        funnel={funnel}
      />

      <section aria-labelledby="por-anuncio" className="flex flex-col gap-3">
        <h2 id="por-anuncio" className="text-lg font-semibold">
          Por anúncio
        </h2>
        {byListing.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma visita ou contato no período.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Anúncio</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 text-right font-medium">Visitas</th>
                  <th className="px-3 py-2 text-right font-medium">Contatos</th>
                  <th className="px-3 py-2 text-right font-medium">Cliques</th>
                  <th className="px-3 py-2 text-right font-medium">Taxa</th>
                </tr>
              </thead>
              <tbody>
                {byListing.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="px-3 py-2">
                      <Link
                        href={`/admin/anuncios/${r.id}`}
                        className="font-medium hover:text-primary"
                      >
                        Volvo {r.title}
                      </Link>{" "}
                      <span className="font-mono text-xs text-muted-foreground">{r.shortId}</span>
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={r.status as AdminStatus} />
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.views}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.leads}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.clicks}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{pct(r.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="por-dia" className="flex flex-col gap-3">
          <h2 id="por-dia" className="text-lg font-semibold">
            Por dia
          </h2>
          <ol className="grid grid-cols-[6rem_1fr_auto] gap-x-3 gap-y-1 text-sm">
            {byDay.map((d) => (
              <li key={d.day} className="col-span-3 grid grid-cols-subgrid items-center">
                <span className="text-muted-foreground tabular-nums">{dayLabel(d.day)}</span>
                <span className="h-2 rounded-full bg-muted" aria-hidden>
                  <span
                    className="block h-2 rounded-full bg-primary"
                    style={{ width: `${(d.leads / maxLeads) * 100}%` }}
                  />
                </span>
                <span className="tabular-nums">
                  {d.leads} contato(s) · {d.views} visita(s)
                  {d.unconfirmed + d.bounced > 0 && (
                    <span className="text-muted-foreground">
                      {" "}
                      · {d.unconfirmed + d.bounced} filtrado(s)
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>
        <section aria-labelledby="por-vendedor" className="flex flex-col gap-3">
          <h2 id="por-vendedor" className="text-lg font-semibold">
            Por vendedor
          </h2>
          {bySeller.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum contato no período.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {bySeller.map((s) => (
                <li
                  key={s.sellerId ?? "none"}
                  className="flex justify-between rounded-lg border border-border px-3 py-2"
                >
                  <span>
                    {s.name}{" "}
                    <span className="text-muted-foreground">({s.listings} anúncio(s))</span>
                  </span>
                  <span className="tabular-nums">
                    {s.leads} contato(s) · {s.clicks} clique(s)
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

const share = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 100)}% dos contatos` : null;

/**
 * Phase 18: from the visit to the sale, and what was filtered out. The message
 * signals are a measure, not proof: an app may not build the preview, and the
 * link may be opened by the buyer on another network.
 */
function FunnelSection({ funnel, days }: { funnel: ContactFunnel; days: number }) {
  const steps: { label: string; value: number; note: string | null }[] = [
    { label: "Visitas aos anúncios", value: funnel.views, note: null },
    { label: "Contatos confirmados", value: funnel.contacts, note: null },
    {
      label: "Mensagem montada no aplicativo",
      value: funnel.preview,
      note: share(funnel.preview, funnel.contacts),
    },
    {
      label: "Link da mensagem aberto em outra rede",
      value: funnel.opened,
      note: share(funnel.opened, funnel.contacts),
    },
    { label: "Vendas pelo site", value: funnel.soldViaSite, note: null },
  ];
  const filtered = funnel.unconfirmed + funnel.bounced.reduce((sum, b) => sum + b.count, 0);
  return (
    <section aria-labelledby="funil" className="flex flex-col gap-3">
      <h2 id="funil" className="text-lg font-semibold">
        Do clique à venda ({days} dias)
      </h2>
      <ol className="grid gap-2 sm:grid-cols-5">
        {steps.map((step) => (
          <li key={step.label} className="flex flex-col gap-1 rounded-xl border border-border p-3">
            <span className="text-xs text-muted-foreground">{step.label}</span>
            <span className="text-xl font-semibold tabular-nums">{step.value}</span>
            {step.note && <span className="text-xs text-muted-foreground">{step.note}</span>}
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">
        A mensagem montada no aplicativo é o WhatsApp (ou o Instagram) buscando a prévia do link que
        vai na mensagem, um por contato. O link aberto em outra rede é, quase sempre, o vendedor
        tocando nele. Os dois indicam que a mensagem existiu, mas nem todo aplicativo monta a
        prévia: a falta deles não prova que o contato foi falso.
      </p>
      <details className="rounded-xl border border-border p-3 text-sm">
        <summary className="cursor-pointer font-medium">
          Filtrados: {filtered} clique(s) não contam como contato
        </summary>
        <ul className="mt-2 flex flex-col gap-1">
          <li className="flex justify-between gap-3">
            <span>Passaram sem a confirmação do navegador (recebem o contato, não contam)</span>
            <span className="tabular-nums">{funnel.unconfirmed}</span>
          </li>
          {funnel.bounced.map((b) => (
            <li key={b.reason} className="flex justify-between gap-3">
              <span>Barrados: {BOUNCE_LABELS[b.reason]}</span>
              <span className="tabular-nums">{b.count}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">
          Barrado volta para a página do anúncio, sem contato e sem o telefone do vendedor; uma
          pessoa só precisa tocar no botão de novo.
        </p>
      </details>
    </section>
  );
}

function signalsOf(lead: RecentLead): string[] {
  const out: string[] = [];
  if (lead.fetchSite === "same-origin") out.push("Clique confirmado pelo navegador");
  else if (lead.fromListingPage) out.push("Veio da página do anúncio");
  else out.push("Sem confirmação do navegador");
  if (lead.previewAt) {
    const app =
      lead.previewApp === "whatsapp"
        ? "WhatsApp"
        : lead.previewApp === "meta"
          ? "Instagram ou Facebook"
          : "Telegram";
    out.push(`Mensagem montada no ${app}`);
  }
  if (lead.linkOpenedAt) out.push("Link aberto em outra rede");
  return out;
}

function RecentSection({
  recent,
  days,
  showUnconfirmed,
  funnel,
}: {
  recent: RecentLead[];
  days: number;
  showUnconfirmed: boolean;
  funnel: ContactFunnel;
}) {
  const tab = (unconfirmed: boolean, label: string) => (
    <Link
      href={`/admin/leads?dias=${days}${unconfirmed ? "&contatos=nao-confirmados" : ""}#ultimos`}
      aria-current={unconfirmed === showUnconfirmed ? "page" : undefined}
      className={cn(
        "rounded-lg px-3 py-1.5 text-muted-foreground hover:bg-muted",
        unconfirmed === showUnconfirmed && "bg-secondary text-foreground",
      )}
    >
      {label}
    </Link>
  );
  return (
    <section aria-labelledby="ultimos" className="flex flex-col gap-3">
      <h2 id="ultimos" className="text-lg font-semibold">
        Últimos contatos
      </h2>
      <nav aria-label="Quais contatos" className="flex flex-wrap gap-1 text-sm">
        {tab(false, `Confirmados (${funnel.contacts})`)}
        {tab(true, `Não confirmados (${funnel.unconfirmed})`)}
      </nav>
      {recent.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum contato no período.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {recent.map((lead) => (
            <li
              key={lead.id}
              className="flex flex-col gap-1 rounded-xl border border-border px-3 py-2 text-sm"
            >
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-mono font-medium">{lead.refCode}</span>
                <Link href={`/admin/anuncios/${lead.listingId}`} className="hover:text-primary">
                  Volvo {lead.title}
                </Link>
                <span className="text-muted-foreground">
                  {formatDateTime(lead.createdAt)} ·{" "}
                  {lead.channel === "whatsapp" ? "WhatsApp" : "Instagram"}
                  {lead.clickCount > 1 && ` · ${lead.clickCount} cliques`}
                </span>
              </p>
              <ul className="flex flex-wrap gap-1.5" aria-label="O que sabemos deste contato">
                {signalsOf(lead).map((signal) => (
                  <li key={signal} className="rounded-md bg-muted px-2 py-0.5 text-xs">
                    {signal}
                  </li>
                ))}
                {lead.followup && (
                  <li className="rounded-md bg-secondary px-2 py-0.5 text-xs">
                    {RESULT_LABELS[lead.followup as FollowupResult] ?? lead.followup}
                  </li>
                )}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
