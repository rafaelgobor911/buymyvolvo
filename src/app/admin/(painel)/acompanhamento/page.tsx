import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { AdminSkeleton, formatDateTime, PageTitle, StatusBadge } from "@/components/admin/bits";
import { FollowupActions } from "@/components/admin/followup-actions";
import { requireAdmin } from "@/lib/admin/auth";
import {
  followupAfterDays,
  followupCounts,
  type FollowupGroup,
  followupGroups,
  followupStats,
  type FollowupTab,
  followupTab,
} from "@/lib/admin/followups";
import type { AdminStatus } from "@/lib/admin/listings";
import { db } from "@/lib/db/client";
import {
  FOLLOWUP_MAX_AGE_DAYS,
  followupMessage,
  formatPhoneBR,
  RESULT_LABELS,
} from "@/lib/leads/followup";
import { instagramUrl } from "@/lib/leads/links";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Acompanhamento" };

export default function FollowupPage(props: PageProps<"/admin/acompanhamento">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <FollowupView searchParams={props.searchParams} />
    </Suspense>
  );
}

const TAB_LABELS: Record<FollowupTab, string> = {
  perguntar: "Para perguntar",
  esperando: "Esperando resposta",
  respondidos: "Respondidos",
};

const EMPTY: Record<FollowupTab, string> = {
  perguntar: "Nenhum vendedor para perguntar agora.",
  esperando: "Nenhuma pergunta esperando resposta.",
  respondidos: "Nenhuma resposta nos últimos 60 dias.",
};

const pct = (part: number, total: number) => (total ? `${Math.round((part / total) * 100)}%` : "—");

const daysAgo = (date: Date) => Math.floor((Date.now() - date.getTime()) / 86_400_000);

async function FollowupView({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  await requireAdmin();
  const tab = followupTab((await searchParams).aba);
  const sql = db();
  const [groups, counts, stats, afterDays] = await Promise.all([
    followupGroups(sql, tab),
    followupCounts(sql),
    followupStats(sql),
    followupAfterDays(sql),
  ]);
  const tabCount: Partial<Record<FollowupTab, number>> = {
    perguntar: counts.due,
    esperando: counts.waiting,
  };
  const host = new URL(site.url).host;

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Acompanhamento" />
      <p className="max-w-3xl text-sm text-pretty text-muted-foreground">
        Contatos de {afterDays} a {FOLLOWUP_MAX_AGE_DAYS} dias atrás, por vendedor. Pergunte se a
        venda saiu (a mensagem fala só dos contatos que vieram pelo site, com os códigos que o
        comprador mandou) e registre a resposta. Vendido, o anúncio passa a aparecer como vendido.
        Nenhum dado do comprador é guardado.
      </p>

      <section aria-labelledby="numeros" className="flex flex-col gap-2">
        <h2 id="numeros" className="sr-only">
          Números dos últimos {stats.days} dias
        </h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {[
            ["Anúncios perguntados", stats.asked],
            ["Responderam", `${stats.answered} (${pct(stats.answered, stats.asked)})`],
            ["Venderam pelo site", stats.soldViaSite],
            ["Para outra pessoa", stats.soldOther],
            ["Ainda à venda", stats.available],
            ["Não receberam a mensagem", stats.notReceived],
            ["Sem resposta", stats.noAnswer],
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
        <p className="text-xs text-muted-foreground">
          Últimos {stats.days} dias, por anúncio (a resposta mais recente de cada um).
        </p>
      </section>

      <nav aria-label="Etapas" className="-mx-1 flex gap-1 overflow-x-auto px-1 text-sm">
        {(Object.keys(TAB_LABELS) as FollowupTab[]).map((t) => (
          <Link
            key={t}
            href={`/admin/acompanhamento?aba=${t}`}
            aria-current={t === tab ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 whitespace-nowrap text-muted-foreground hover:bg-muted",
              t === tab && "bg-secondary text-foreground",
            )}
          >
            {TAB_LABELS[t]}
            {tabCount[t] !== undefined && <span className="tabular-nums"> ({tabCount[t]})</span>}
          </Link>
        ))}
      </nav>

      {groups.length === 0 ? (
        <p className="text-muted-foreground">{EMPTY[tab]}</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {groups.map((group, i) => (
            <li key={group.key}>
              <GroupCard group={group} tab={tab} index={i} host={host} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function contactLine(group: FollowupGroup): string {
  if (group.phone) {
    const phone = formatPhoneBR(group.phone);
    return group.name === phone ? "WhatsApp do anúncio" : `WhatsApp ${phone}`;
  }
  if (group.igUsername) return "Sem telefone: pergunte pelo Direct do @buymyvolvo";
  return "Sem telefone nem @ no anúncio";
}

function GroupCard({
  group,
  tab,
  index,
  host,
}: {
  group: FollowupGroup;
  tab: FollowupTab;
  index: number;
  host: string;
}) {
  const headingId = `vendedor-${index}`;
  const days = daysAgo(group.oldestLeadAt);
  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex flex-col gap-0.5">
          <h2 id={headingId} className="font-semibold">
            {group.name}
          </h2>
          <p className="text-sm text-muted-foreground">
            {contactLine(group)}
            {group.igUsername && (
              <>
                {" · "}
                <a
                  href={`https://www.instagram.com/${group.igUsername}/`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-foreground hover:underline"
                >
                  @{group.igUsername} no Instagram
                </a>
              </>
            )}
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          {tab === "respondidos" && group.lastAnsweredAt
            ? `Respondido em ${formatDateTime(group.lastAnsweredAt)}`
            : `Primeiro contato há ${days} ${days === 1 ? "dia" : "dias"}`}
        </p>
      </header>

      <ul className="flex flex-col gap-3">
        {group.listings.map((listing) => {
          const answer = listing.leads.find((l) => l.result)?.result ?? null;
          const note = listing.leads.find((l) => l.note)?.note ?? null;
          const buyer = listing.leads.find((l) => l.outcome === "sold_via_site");
          return (
            <li key={listing.id} className="flex flex-col gap-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/admin/anuncios/${listing.id}`}
                  className="font-medium hover:text-primary"
                >
                  {listing.title}
                </Link>
                <StatusBadge status={listing.status as AdminStatus} />
                <a
                  href={`/anuncio/${listing.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-muted-foreground hover:text-foreground hover:underline"
                >
                  ver no site
                </a>
              </div>
              <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                {listing.leads.map((lead) => (
                  <li key={lead.id}>
                    <span className="font-mono text-foreground">{lead.refCode}</span> ·{" "}
                    {formatDateTime(lead.createdAt)} ·{" "}
                    {lead.channel === "whatsapp" ? "WhatsApp" : "Instagram"}
                    {lead.clicks > 1 && ` · ${lead.clicks} cliques`}
                  </li>
                ))}
              </ul>
              {tab === "respondidos" && answer && (
                <p>
                  <span className="font-medium">{RESULT_LABELS[answer]}</span>
                  {buyer && ` (${buyer.refCode})`}
                  {note && <span className="text-muted-foreground"> · {note}</span>}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      {tab !== "respondidos" && (
        <FollowupActions
          idPrefix={`grupo-${index}`}
          channel={group.channel}
          phone={group.phone}
          directUrl={group.igUsername ? instagramUrl({ username: group.igUsername }) : null}
          message={
            group.channel
              ? followupMessage({
                  site: site.name,
                  host,
                  cars: group.listings.map((l) => ({
                    title: l.title,
                    refs: l.leads.map((lead) => lead.refCode),
                  })),
                })
              : ""
          }
          askedAt={group.lastAskedAt}
          listings={group.listings.map((l) => ({
            id: l.id,
            title: l.title,
            leads: l.leads.map((lead) => ({ id: lead.id, refCode: lead.refCode })),
          }))}
        />
      )}
    </article>
  );
}
