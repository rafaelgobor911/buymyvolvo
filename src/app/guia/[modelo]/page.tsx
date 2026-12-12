import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AlertForm } from "@/components/alerts/alert-form";
import { JsonLd } from "@/components/json-ld";
import { ListingGrid } from "@/components/listing-card";
import { PriceSummary } from "@/components/price-summary";
import { Skeleton } from "@/components/ui/skeleton";
import { MADE_BY_SWEDEN_URL } from "@/content/checklists";
import { GUIDES, type GuideContent } from "@/content/guides";
import { RECALLS_SINCE, VOLVO_RECALLS_URL } from "@/content/recalls";
import { alertLabel, alertParams } from "@/lib/alerts/filters";
import { alertsAvailable } from "@/lib/alerts/server";
import {
  GUIDE_ROOT,
  guideBySlug,
  type GuideFacts,
  guideFacts,
  guidePath,
  guideTitle,
} from "@/lib/guides/guide";
import { formatInteger } from "@/lib/listings/format";
import { searchListings, searchStats } from "@/lib/listings/queries";
import { resolveSearch } from "@/lib/search/filters";
import { articleJsonLd, breadcrumbJsonLd } from "@/lib/seo/json-ld";
import { shareImageMetadata } from "@/lib/seo/share-image";
import { absoluteUrl, site } from "@/lib/site";

const GUIDE_LISTINGS = 6;

const dateBr = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

/** The guides are content files: every one is prerendered (src/proxy.ts 404s the rest). */
export function generateStaticParams() {
  return GUIDES.map((g) => ({ modelo: g.slug }));
}

function describe(guide: GuideContent, facts: GuideFacts) {
  return `${guideTitle(guide)}: gerações, motores e versões vendidos no Brasil (${facts.years}), recalls e o que conferir antes de comprar.`;
}

export async function generateMetadata(props: PageProps<"/guia/[modelo]">): Promise<Metadata> {
  const { modelo } = await props.params;
  const guide = guideBySlug(modelo);
  if (!guide) return { title: "Página não encontrada", robots: { index: false } };
  const title = guideTitle(guide);
  const description = describe(guide, guideFacts(guide));
  return {
    title,
    description,
    alternates: { canonical: guidePath(guide) },
    // Drafts render for review but stay out of the index until the owner approves them.
    robots: guide.reviewed ? undefined : { index: false, follow: true },
    openGraph: {
      title,
      description,
      type: "article",
      url: guidePath(guide),
      images: shareImageMetadata(`/og${guidePath(guide)}`, title),
    },
  };
}

export default async function GuidePage(props: PageProps<"/guia/[modelo]">) {
  const { modelo } = await props.params;
  const guide = guideBySlug(modelo);
  if (!guide) notFound();
  const facts = guideFacts(guide);
  const title = guideTitle(guide);
  const url = absoluteUrl(guidePath(guide));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-6 sm:px-6 sm:py-8">
      <JsonLd
        data={articleJsonLd({
          url,
          headline: title,
          description: describe(guide, facts),
          dateModified: guide.updatedAt,
          site: { name: site.name, url: absoluteUrl("/") },
          about: facts.models.map((m) => `Volvo ${m.name}`),
          image: absoluteUrl(`/og${guidePath(guide)}`),
        })}
      />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", url: absoluteUrl("/") },
          { name: "Guias", url: absoluteUrl(GUIDE_ROOT) },
          { name: title, url },
        ])}
      />
      <nav aria-label="Navegação estrutural" className="text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="-my-3 inline-flex py-3 hover:text-foreground">
              Início
            </Link>
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden>/</span>
            <Link href={GUIDE_ROOT} className="-my-3 inline-flex py-3 hover:text-foreground">
              Guias
            </Link>
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden>/</span>
            <span aria-current="page" className="text-foreground">
              {guide.name}
            </span>
          </li>
        </ol>
      </nav>

      {!guide.reviewed && (
        <p role="note" className="rounded-xl bg-secondary p-4 text-sm text-pretty">
          <strong className="font-medium">Rascunho em revisão.</strong> Este guia ainda não foi
          revisado pela nossa equipe e pode mudar.
        </p>
      )}

      <header className="@container flex flex-col gap-5 rounded-2xl bg-accent p-6 sm:p-10">
        <span
          aria-hidden
          className="text-[length:min(16cqi,5.5rem)] leading-[0.85] font-semibold tracking-[-0.04em] text-primary/70 dark:text-primary/60"
        >
          {facts.models
            .filter((m) => !m.parentId || !guide.modelIds.includes(m.parentId))
            .map((m) => m.name)
            .join(" · ")}
        </span>
        <div className="flex max-w-3xl flex-col gap-3">
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            {title}
          </h1>
          {guide.intro.map((p) => (
            <p key={p} className="text-lg text-pretty text-accent-foreground">
              {p}
            </p>
          ))}
          <p className="text-sm text-accent-foreground">Atualizado em {dateBr(guide.updatedAt)}</p>
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-2xl border border-border p-5 sm:grid-cols-4 sm:p-6">
        <Fact term="Carroceria">{facts.body}</Fact>
        <Fact term="Anos-modelo no Brasil">{facts.years}</Fact>
        <Fact term="Gerações">{formatInteger(facts.generations.length)}</Fact>
        <Fact term="Combustíveis">{facts.fuels.join(", ") || "—"}</Fact>
      </dl>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-10">
          <Section id="geracoes" title="Gerações">
            <ol className="flex flex-col gap-3">
              {facts.generations.map((g) => (
                <li key={g.id} className="flex flex-col gap-1 rounded-2xl border border-border p-4">
                  <p className="font-medium">{g.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {g.body} · anos-modelo {g.years}
                  </p>
                  {g.note && <p className="text-pretty text-muted-foreground">{g.note}</p>}
                </li>
              ))}
            </ol>
          </Section>

          <Section id="motores" title="Motores vendidos no Brasil">
            <p className="text-pretty text-muted-foreground">
              O código do motor vem no nome do carro ({engineExample(facts)}, por exemplo) e diz o
              tipo de motor. O mesmo código pode esconder mecânicas diferentes conforme a geração e
              o ano: as observações dizem quando.
            </p>
            {facts.engineGenerations.map((gen) => (
              <div key={gen.id} className="flex flex-col gap-3">
                <h3 className="font-medium">
                  {gen.name}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    · anos-modelo {gen.years}
                  </span>
                </h3>
                <ul className="flex flex-col gap-3">
                  {gen.engines.map((e) => (
                    <li key={e.id ?? e.name} className="flex flex-col gap-1">
                      <p>
                        <span className="font-medium">{e.name}</span>
                        <span className="text-muted-foreground">: {e.explanation}</span>
                      </p>
                      {e.years && (
                        <p className="text-sm text-muted-foreground">
                          No Brasil, anos-modelo {e.years}.
                        </p>
                      )}
                      {e.notes.length > 0 && (
                        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-pretty marker:text-primary">
                          {e.notes.map((note) => (
                            <li key={note}>{note}</li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
                {gen.note && (
                  <p className="text-sm text-pretty text-muted-foreground">{gen.note}</p>
                )}
              </div>
            ))}
            {facts.generationsWithoutEngines.length > 0 && (
              <p className="text-sm text-muted-foreground">
                Os motores do {facts.generationsWithoutEngines.join(", ")} ainda não estão nesta
                lista.
              </p>
            )}
          </Section>

          <Section id="versoes" title="Versões">
            <p className="text-pretty text-muted-foreground">{facts.trimNote}</p>
            {facts.trimEras.map((era) => (
              <div key={era.label ?? "versoes"} className="flex flex-col gap-2">
                {era.label && (
                  <h3 className="text-sm font-medium text-muted-foreground">{era.label}</h3>
                )}
                <ul className="flex flex-wrap gap-2">
                  {era.items.map((t) => (
                    <li
                      key={t.id}
                      className="inline-flex flex-wrap items-baseline gap-x-1.5 rounded-full border border-border px-3 py-1.5 text-sm"
                    >
                      <span className="font-medium">{t.name}</span>
                      <span className="text-muted-foreground">
                        {t.years}
                        {t.onlyIn.length > 0 && `, só ${t.onlyIn.join(", ")}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Section>
        </div>

        <Section id="checar" title="O que checar antes de comprar">
          <ul className="flex list-disc flex-col gap-2 pl-5 text-pretty text-muted-foreground marker:text-primary">
            {facts.checklist.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            Dúvidas sobre o modelo? Pergunte na comunidade{" "}
            <a
              href={MADE_BY_SWEDEN_URL}
              className="font-medium text-primary underline-offset-4 hover:underline"
              target="_blank"
              rel="noopener"
            >
              Made by Sweden
            </a>
            .
          </p>
          <p className="text-sm text-muted-foreground">
            Confira também os{" "}
            <a
              href="#recalls"
              className="-my-3 inline-flex py-3 font-medium text-primary underline-offset-4 hover:underline"
            >
              recalls do {guide.name}
            </a>
            .
          </p>
        </Section>
      </div>

      <Recalls facts={facts} />

      <Suspense fallback={<MarketSkeleton />}>
        <GuideMarket guide={guide} facts={facts} />
      </Suspense>

      <OtherGuides current={guide} />
    </div>
  );
}

/** "XC90 T8": the guide's first model with one of its engine codes. */
function engineExample(facts: GuideFacts) {
  const names = facts.engineGenerations.flatMap((g) => g.engines.map((e) => e.name));
  const code = names.find((n) => /^[TDP]\d$/.test(n)) ?? names[0];
  return code ? `${facts.models[0]!.name} ${code}` : facts.models[0]!.name;
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{term}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-xl font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Volvo Car Brasil's recall campaigns, by generation, in our words (content/recalls.ts). */
function Recalls({ facts }: { facts: GuideFacts }) {
  const empty = facts.recalls.filter((g) => !g.items.length && !g.fewUnits).map((g) => g.name);
  return (
    <Section id="recalls" title="Recalls">
      <div className="flex max-w-3xl flex-col gap-2 text-pretty text-muted-foreground">
        <p>
          As convocações da Volvo Car Brasil desde {RECALLS_SINCE}, resumidas por nós. Cada campanha
          vale só para os chassis listados no comunicado: os anos dizem onde procurar, não que todo
          carro desses anos foi convocado.
        </p>
        <p>
          O reparo é gratuito e o recall acompanha o carro, não o dono. Peça ao vendedor o
          comprovante ou consulte o chassi na{" "}
          <a
            href={VOLVO_RECALLS_URL}
            className="font-medium text-primary underline-offset-4 hover:underline"
            target="_blank"
            rel="noopener"
          >
            página de recalls da Volvo
          </a>
          , onde também estão os comunicados completos.
        </p>
      </div>
      {facts.recalls
        .filter((g) => g.items.length > 0 || g.fewUnits)
        .map((gen) => (
          <div key={gen.id} className="flex flex-col gap-3">
            <h3 className="font-medium">
              {gen.name}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                · anos-modelo {gen.years}
              </span>
            </h3>
            {gen.items.length > 0 && (
              <ul className="grid gap-3 md:grid-cols-2">
                {gen.items.map((r) => (
                  <li
                    key={r.number}
                    className="flex flex-col gap-1.5 rounded-2xl border border-border p-4"
                  >
                    <p className="font-medium text-balance">{r.part}</p>
                    <p className="text-sm text-muted-foreground">
                      Anos-modelo {r.years}
                      {r.only && `, só ${r.only}`}
                    </p>
                    <p className="text-pretty">{r.problem}</p>
                    <p className="text-sm text-pretty text-muted-foreground">
                      <span className="font-medium text-foreground">Reparo:</span> {r.repair}
                    </p>
                    {r.meanwhile && (
                      <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-pretty">
                        <span className="font-medium">Até o reparo:</span> {r.meanwhile}
                      </p>
                    )}
                    <p className="mt-auto pt-1 text-sm text-muted-foreground">
                      Comunicado nº {r.number}
                      {r.start && ` · ${r.start}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {gen.fewUnits && (
              <p className="text-sm text-pretty text-muted-foreground">
                {gen.fewUnits} A consulta pelo chassi diz se o carro foi convocado.
              </p>
            )}
          </div>
        ))}
      {empty.length > 0 && (
        <p className="text-sm text-pretty text-muted-foreground">
          Nenhum comunicado desde {RECALLS_SINCE} inclui o {empty.join(" nem o ")}. Recalls mais
          antigos podem existir: a consulta pelo chassi mostra.
        </p>
      )}
    </Section>
  );
}

/** What is on sale now: our asking prices, the newest listings and the alert. */
async function GuideMarket({ guide, facts }: { guide: GuideContent; facts: GuideFacts }) {
  await connection();
  const filters = resolveSearch(facts.searchParams);
  const [stats, result] = await Promise.all([searchStats(filters), searchListings(filters)]);
  const now = new Date();
  const total = stats.total;
  const alert = alertsAvailable() ? alertParams(filters) : null;
  const searchHref = { pathname: "/busca", query: facts.searchParams };

  return (
    <>
      <section aria-labelledby="a-venda" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <h2 id="a-venda" className="text-xl font-semibold tracking-tight">
            {guide.name} à venda no {site.name}
          </h2>
          {total > 0 && (
            <Link
              href={searchHref}
              className="-my-3 inline-flex items-center gap-1 py-3 text-sm font-medium text-primary"
            >
              {total > GUIDE_LISTINGS ? `Ver os ${formatInteger(total)} anúncios` : "Ver na busca"}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>
        {total > 0 ? (
          <>
            <PriceSummary stats={stats} />
            <ListingGrid listings={result.items.slice(0, GUIDE_LISTINGS)} now={now} />
          </>
        ) : (
          <p className="rounded-2xl border border-dashed border-border p-6 text-muted-foreground">
            Nenhum {guide.name} ativo no momento. Os anúncios entram e saem todos os dias.
          </p>
        )}
        <ul className="flex flex-wrap gap-2">
          {facts.landingLinks.map((link) => (
            <li key={link.path}>
              <Link
                href={link.path}
                className="inline-flex h-11 items-center rounded-full border border-border px-4 text-sm hover:border-primary/40 hover:bg-accent sm:h-9"
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {alert && (
        <AlertForm
          params={alert}
          label={alertLabel(alert)}
          source="guia"
          heading={
            total === 0
              ? `Avise-me quando entrar um ${guide.name}`
              : `Receba os próximos por e-mail`
          }
        />
      )}
    </>
  );
}

function MarketSkeleton() {
  return (
    <div
      className="flex min-h-svh flex-col gap-4"
      aria-busy="true"
      aria-label="Carregando anúncios"
    >
      <Skeleton className="h-7 w-64" />
      <Skeleton className="h-32 rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-80 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

function OtherGuides({ current }: { current: GuideContent }) {
  // Drafts link only to drafts (for review); reviewed guides only to reviewed ones.
  const others = GUIDES.filter((g) => g.slug !== current.slug && g.reviewed === current.reviewed);
  if (!others.length) return null;
  return (
    <section aria-labelledby="outros-guias" className="flex flex-col gap-3">
      <h2 id="outros-guias" className="text-xl font-semibold tracking-tight">
        Outros guias
      </h2>
      <ul className="flex flex-wrap gap-2">
        {others.map((g) => (
          <li key={g.slug}>
            <Link
              href={guidePath(g)}
              className="inline-flex h-11 items-center rounded-full border border-border px-4 text-sm hover:border-primary/40 hover:bg-accent sm:h-9"
            >
              {guideTitle(g)}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
