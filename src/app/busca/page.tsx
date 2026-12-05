import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { AlertForm } from "@/components/alerts/alert-form";
import { TrackEvent } from "@/components/analytics/analytics";
import { ListingGrid } from "@/components/listing-card";
import { FiltersForm } from "@/components/search/filters-form";
import { FiltersSheet } from "@/components/search/filters-sheet";
import { InterpretedChips, Pagination, SortLinks } from "@/components/search/results-nav";
import { SearchBox } from "@/components/search/search-box";
import { Skeleton } from "@/components/ui/skeleton";
import { POPULAR_SEARCHES } from "@/content/popular";
import { alertLabel, alertParams } from "@/lib/alerts/filters";
import { alertsAvailable } from "@/lib/alerts/server";
import { formatInteger } from "@/lib/listings/format";
import { searchListings } from "@/lib/listings/queries";
import {
  describeFilters,
  type FilterChip,
  type RawParams,
  removeChipHref,
  resolveSearch,
} from "@/lib/search/filters";

/** Search terms go to Google Analytics: drop anything that looks like an e-mail or phone. */
const withoutContacts = (q: string) =>
  q
    .replace(/\S+@\S+/g, "")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "")
    .trim();

export async function generateMetadata(props: PageProps<"/busca">): Promise<Metadata> {
  const q = (await props.searchParams).q;
  const term = typeof q === "string" && q.trim() ? q.trim().slice(0, 60) : null;
  return {
    title: term ? `“${term}”: Volvo à venda` : "Buscar Volvo à venda",
    description:
      "Busque Volvo seminovos e usados por modelo, versão, ano, km, preço e cidade, em anúncios de lojas e particulares.",
    // The indexable form of model/version/state filters is /volvo/... (src/lib/seo/landing.ts).
    robots: { index: false, follow: true },
  };
}

export default function SearchPage(props: PageProps<"/busca">) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<ResultsSkeleton />}>
        <SearchResults searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function SearchResults({ searchParams }: { searchParams: Promise<RawParams> }) {
  await connection();
  const params = await searchParams;
  const now = new Date();
  const filters = resolveSearch(params, { now });
  const chips = describeFilters(filters);
  const result = await searchListings(filters);
  const alert = alertsAvailable() ? alertParams(filters) : null;
  const alertForm = alert && (
    <AlertForm
      params={alert}
      label={alertLabel(alert)}
      source="busca"
      heading={
        result.total === 0 ? "Avise-me quando entrar um assim" : "Receba os próximos por e-mail"
      }
    />
  );

  return (
    <>
      {filters.q && (
        <TrackEvent
          name="search"
          id={filters.q}
          params={{ search_term: withoutContacts(filters.q), results: result.total }}
        />
      )}
      <div className="flex flex-col gap-4">
        <SearchBox defaultValue={filters.q} size="md" />
        <InterpretedChips chips={chips} params={params} filters={filters} />
      </div>

      <div className="grid gap-8 lg:grid-cols-[17rem_1fr]">
        <aside className="hidden lg:block" aria-label="Filtros">
          <div className="sticky top-20 rounded-2xl border border-border p-5">
            <FiltersForm filters={filters} idPrefix="desktop" />
          </div>
        </aside>

        <section aria-labelledby="resultados" className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center justify-between gap-3">
              <h1
                id="resultados"
                className="text-xl font-semibold tracking-tight"
                aria-live="polite"
              >
                {result.total === 0
                  ? "Nenhum anúncio encontrado"
                  : `${formatInteger(result.total)} ${result.total === 1 ? "anúncio" : "anúncios"}`}
              </h1>
              <FiltersSheet activeCount={chips.length}>
                <FiltersForm filters={filters} idPrefix="mobile" />
              </FiltersSheet>
            </div>
            {result.total > 1 && <SortLinks params={params} current={filters.sort} />}
          </div>

          {result.total === 0 ? (
            <EmptyState chips={chips} params={params} alertForm={alertForm} />
          ) : (
            <>
              <ListingGrid listings={result.items} now={now} headingLevel={2} />
              <Pagination params={params} page={result.page} pageCount={result.pageCount} />
              {alertForm}
            </>
          )}
        </section>
      </div>
    </>
  );
}

function EmptyState({
  chips,
  params,
  alertForm,
}: {
  chips: FilterChip[];
  params: RawParams;
  alertForm: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      {alertForm}
      <div className="flex flex-col gap-6 rounded-2xl border border-dashed border-border p-6 sm:p-8">
        <p className="text-muted-foreground">
          Nenhum anúncio ativo combina com todos esses critérios agora. Tente afrouxar a busca:
        </p>
        {chips.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {chips.map((chip) => (
              <li key={chip.key}>
                <Link
                  href={removeChipHref(params, chip)}
                  className="inline-flex h-11 items-center rounded-full border border-border px-4 text-sm hover:border-primary/40 hover:bg-accent sm:h-9"
                >
                  {/* The text chip already carries its quotes. */}
                  Sem {chip.key === "text" ? chip.label : `“${chip.label}”`}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">Ou experimente uma busca popular:</p>
          <ul className="flex flex-wrap gap-2">
            {POPULAR_SEARCHES.map((term) => (
              <li key={term}>
                <Link
                  href={{ pathname: "/busca", query: { q: term.toLowerCase() } }}
                  className="inline-flex h-11 items-center rounded-full border border-border px-4 text-sm hover:border-primary/40 hover:bg-accent sm:h-9"
                >
                  {term}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div
      className="flex min-h-svh flex-col gap-6"
      aria-busy="true"
      aria-label="Carregando resultados"
    >
      <Skeleton className="h-11 w-full rounded-xl" />
      <div className="grid gap-8 lg:grid-cols-[17rem_1fr]">
        <Skeleton className="hidden h-[32rem] rounded-2xl lg:block" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
