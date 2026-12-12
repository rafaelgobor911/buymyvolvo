import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { type PostSlide, PostCarousel } from "@/components/home/post-carousel";
import { InstagramPostPreview } from "@/components/instagram-embed";
import { JsonLd } from "@/components/json-ld";
import { ListingGrid, listingTitle } from "@/components/listing-card";
import { ModelPlate } from "@/components/model-plate";
import { SafetyTips } from "@/components/safety-tips";
import { SearchBox } from "@/components/search/search-box";
import { Skeleton } from "@/components/ui/skeleton";
import { POPULAR_SEARCHES } from "@/content/popular";
import { publicEnv } from "@/lib/env/public";
import { instagramEmbedUrl } from "@/lib/instagram/embed";
import {
  formatInteger,
  formatKm,
  formatPlace,
  formatPrice,
  formatYears,
} from "@/lib/listings/format";
import { splitHomeListings } from "@/lib/listings/home";
import {
  bodyTypeCounts,
  countActiveListings,
  getHomeListings,
  type ListingCard,
} from "@/lib/listings/queries";
import { websiteJsonLd } from "@/lib/seo/json-ld";
import { LANDING_ROOT } from "@/lib/seo/landing";
import { activeLandingCounts } from "@/lib/seo/queries";
import { absoluteUrl, site } from "@/lib/site";
import { BODY_TITLES, type BodyType, getModel, primaryBodyType } from "@/lib/taxonomy";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const STEPS = [
  {
    title: "Busque do seu jeito",
    text: "Escreva como você fala: “s60 t5”, “xc40 elétrico até 200 mil”, “v40 r\u2011design sp”.",
  },
  {
    title: "Compare com calma",
    text: "Modelo, versão, ano, km, preço e cidade organizados lado a lado, de lojas e particulares.",
  },
  {
    title: "Fale com o vendedor",
    text: "Um toque abre o WhatsApp do vendedor com a mensagem pronta, dizendo que você viu o carro aqui.",
  },
] as const;

export default function HomePage() {
  return (
    <>
      <JsonLd
        data={websiteJsonLd({
          name: site.name,
          url: absoluteUrl("/"),
          instagram: site.instagramHandle,
          description: site.description,
          logo: absoluteUrl("/apple-icon.png"),
        })}
      />
      <section className="border-b border-border/70">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 pt-14 pb-12 sm:px-6 sm:pt-20 sm:pb-16 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-center lg:gap-12 xl:grid-cols-[minmax(0,1fr)_25rem]">
          <div className="hero-enter flex min-w-0 flex-col gap-8">
            <div className="flex max-w-3xl flex-col gap-4">
              <h1 className="text-4xl font-semibold tracking-tight text-balance text-foreground sm:text-5xl">
                Encontre seu próximo Volvo usado.
              </h1>
              <p className="max-w-xl text-lg text-pretty text-muted-foreground">
                Volvo usados e seminovos de lojas e particulares do Brasil inteiro, reunidos em um
                só lugar.
              </p>
              <Suspense fallback={<span aria-hidden className="block h-5" />}>
                <ActiveCount />
              </Suspense>
            </div>

            <SearchBox className="max-w-3xl" />

            <div className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">Buscas populares</p>
              <ul className="flex flex-wrap gap-2">
                {POPULAR_SEARCHES.map((term) => (
                  <li key={term}>
                    <Link
                      href={{ pathname: "/busca", query: { q: term.toLowerCase() } }}
                      className="inline-flex h-11 items-center rounded-full border border-border px-4 text-sm text-foreground transition-colors outline-none hover:border-primary/40 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-px sm:h-9"
                    >
                      {term}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <Suspense fallback={<Skeleton className="h-[37.5rem] rounded-2xl lg:h-[41rem]" />}>
            <HeroPosts />
          </Suspense>
        </div>
      </section>

      <section aria-labelledby="recentes" className="border-b border-border/70">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6 sm:py-16">
          <div className="flex items-end justify-between gap-4">
            <h2 id="recentes" className="text-2xl font-semibold tracking-tight">
              Anúncios recentes
            </h2>
            <Link
              href="/busca"
              className="-my-3 inline-flex items-center gap-1 py-3 text-sm font-medium text-primary"
            >
              Ver todos <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <Suspense fallback={<RecentSkeleton />}>
            <RecentListings />
          </Suspense>
        </div>
      </section>

      <section aria-labelledby="por-modelo" className="border-b border-border/70">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6 sm:py-16">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <h2 id="por-modelo" className="text-2xl font-semibold tracking-tight">
              Explore por tipo e modelo
            </h2>
            <Link
              href={LANDING_ROOT}
              className="-my-3 inline-flex items-center gap-1 py-3 text-sm font-medium text-primary"
            >
              Todos os modelos <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>
            <ModelLinks />
          </Suspense>
        </div>
      </section>

      {/* The didactic band: frost surface, steps numbered like a manual, safety tips on paper. */}
      <section aria-labelledby="como-funciona" className="bg-muted">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 py-12 sm:px-6 sm:py-16">
          <div>
            <h2 id="como-funciona" className="text-2xl font-semibold tracking-tight">
              Como funciona
            </h2>
            <ol className="mt-8 grid gap-8 sm:grid-cols-3 sm:gap-10">
              {STEPS.map(({ title, text }, index) => (
                <li
                  key={title}
                  className="grid grid-cols-[2.25rem_1fr] content-start items-baseline gap-x-3 gap-y-2 border-t border-border pt-5 sm:grid-cols-[3rem_1fr]"
                >
                  <span
                    aria-hidden
                    className="text-4xl leading-none font-semibold tracking-[-0.04em] text-primary tabular-nums sm:text-5xl"
                  >
                    {index + 1}
                  </span>
                  <h3 className="text-lg font-medium text-balance">{title}</h3>
                  <p className="col-start-2 text-pretty text-muted-foreground">{text}</p>
                </li>
              ))}
            </ol>
          </div>
          <SafetyTips className="border border-border bg-card" />
        </div>
      </section>
    </>
  );
}

/** The hero's one hard fact: how many Volvos are on the site now. */
async function ActiveCount() {
  await connection();
  const count = await countActiveListings();
  if (count === 0) return null;
  return (
    <p className="text-sm text-muted-foreground">
      <span className="font-semibold text-foreground tabular-nums">{formatInteger(count)}</span>{" "}
      {count === 1 ? "Volvo à venda agora" : "Volvos à venda agora"}, de lojas e particulares.
    </p>
  );
}

/**
 * The hero's carousel: the newest listings from Instagram, each one's own post
 * (Instagram's embed, whole and smaller) over our data. Without any, the
 * site's photo.
 */
async function HeroPosts() {
  await connection();
  const { carousel } = splitHomeListings(await getHomeListings());
  if (carousel.length === 0) return <SitePhoto />;
  const slides: PostSlide[] = carousel.map((listing, i) => {
    const title = `Volvo ${listingTitle(listing)}`;
    return {
      id: listing.id,
      href: `/anuncio/${listing.slug}`,
      title,
      facts: [
        formatYears(listing.yearFab, listing.yearModel),
        formatKm(listing.km),
        formatPlace(listing.city, listing.uf),
      ].join(" · "),
      price: formatPrice(listing.priceCents),
      media: <SlidePost listing={listing} title={title} first={i === 0} />,
    };
  });
  return <PostCarousel slides={slides} className="hero-photo" />;
}

/** The post of a carousel slide; in the preview mode, a plate (no call to Instagram). */
function SlidePost({
  listing,
  title,
  first,
}: {
  listing: ListingCard;
  title: string;
  first: boolean;
}) {
  const src = instagramEmbedUrl(listing.postPermalink);
  if (src && !publicEnv.NEXT_PUBLIC_DEMO_MODE) {
    return <InstagramPostPreview src={src} title={`Post do Instagram: ${title}`} eager={first} />;
  }
  return (
    <div className="flex size-full flex-col">
      <ModelPlate
        modelId={listing.modelId}
        modelName={listing.modelName}
        yearModel={listing.yearModel}
        className="min-h-0 flex-1"
      />
      <p className="bg-card px-4 py-2 text-xs text-muted-foreground">
        Prévia: num anúncio real, aqui aparece o post do Instagram.
      </p>
    </div>
  );
}

/**
 * The site's own photograph, cropped clear of the grille badge and the plate
 * (brand rule 6), when there is no Instagram post to show. Decorative: never a
 * listing, so no price, data or link.
 */
function SitePhoto() {
  return (
    <div className="hero-photo relative aspect-[16/9] overflow-hidden rounded-2xl border border-border bg-muted sm:aspect-[2/1] lg:aspect-[4/5]">
      <Image
        src="/images/home/xc60-pista-molhada.webp"
        alt=""
        fill
        sizes="(min-width: 1280px) 25rem, (min-width: 1024px) 22rem, 100vw"
        className="object-cover object-[50%_66%] lg:object-center"
      />
    </div>
  );
}

/** The next newest listings, never repeating a car from the carousel. */
async function RecentListings() {
  await connection();
  const { recent } = splitHomeListings(await getHomeListings());
  if (recent.length === 0) {
    return <p className="text-muted-foreground">Nenhum anúncio publicado ainda.</p>;
  }
  return <ListingGrid listings={recent} now={new Date()} withPosts />;
}

/** "Todos os SUVs", "Todas as peruas": the link that opens the search for a body type. */
const BODY_ALL: Record<BodyType, string> = {
  suv: "Todos os SUVs",
  sedan: "Todos os sedãs",
  perua: "Todas as peruas",
  hatch: "Todos os hatches",
  cupe: "Todos os cupês",
  conversivel: "Todos os conversíveis",
};

/**
 * Models with active listings grouped by body type (each model under the body
 * of its latest generation), so the grouping itself shows XC = SUV, S = sedã,
 * V = perua. Each row opens with the search for the whole body type.
 */
async function ModelLinks() {
  await connection();
  const [counts, bodies] = await Promise.all([activeLandingCounts(), bodyTypeCounts()]);
  const models = counts.filter((c) => c.depth === 1).sort((a, b) => b.count - a.count);
  if (models.length === 0 || bodies.length === 0) return null;
  const rows = bodies
    .map(({ bodyType, count }) => ({
      bodyType,
      count,
      models: models.filter((c) => {
        const model = getModel(c.modelId);
        return model && primaryBodyType(model) === bodyType;
      }),
    }))
    .filter((row) => row.models.length > 0);
  return (
    <dl className="flex flex-col">
      {rows.map(({ bodyType, count, models: group }) => (
        <div
          key={bodyType}
          className="grid gap-3 border-t border-border py-4 sm:grid-cols-[8rem_1fr] sm:items-start sm:gap-6"
        >
          <dt className="text-lg font-semibold tracking-tight sm:pt-2">{BODY_TITLES[bodyType]}</dt>
          <dd>
            <ul className="flex flex-wrap gap-2">
              <li>
                <Link
                  href={`/busca?carroceria=${bodyType}`}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm text-accent-foreground transition-colors hover:bg-accent/70 sm:h-10"
                >
                  <span className="font-medium">{BODY_ALL[bodyType]}</span>
                  <span>{formatInteger(count)}</span>
                </Link>
              </li>
              {group.map((c) => (
                <li key={c.path}>
                  <Link
                    href={c.path}
                    className="inline-flex h-11 items-center gap-2 rounded-full border border-border px-4 text-sm hover:border-primary/40 hover:bg-accent sm:h-10"
                  >
                    <span className="font-medium">{getModel(c.modelId)?.name ?? c.modelId}</span>
                    <span className="text-muted-foreground">{formatInteger(c.count)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function RecentSkeleton() {
  return (
    <div
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      aria-busy="true"
      aria-label="Carregando anúncios"
    >
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-72 rounded-2xl" />
      ))}
    </div>
  );
}
