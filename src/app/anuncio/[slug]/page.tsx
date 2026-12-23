import { BadgeCheck, ExternalLink, Info, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { connection } from "next/server";
import { cache, Suspense } from "react";

import { TrackEvent } from "@/components/analytics/analytics";
import { AlertForm } from "@/components/alerts/alert-form";
import { InstagramEmbed } from "@/components/instagram-embed";
import { ListingViewBeacon } from "@/components/listing-view-beacon";
import { JsonLd } from "@/components/json-ld";
import { ListingAlerts } from "@/components/listing-alerts";
import { ListingGrid, listingTitle, RepasseBadge } from "@/components/listing-card";
import { ListingGallery } from "@/components/listing-gallery";
import { ListingRecallsSection } from "@/components/listing-recalls";
import { ModelPlate } from "@/components/model-plate";
import { NameParts } from "@/components/name-parts";
import { SafetyTips } from "@/components/safety-tips";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { checklistFor, checklistTitle, MADE_BY_SWEDEN_URL } from "@/content/checklists";
import {
  formatKm,
  formatPlace,
  formatPrice,
  formatRelativeDays,
  formatYears,
} from "@/lib/listings/format";
import { leadParams, type ListingForAnalytics, viewItemParams } from "@/lib/analytics/items";
import { publicEnv } from "@/lib/env/public";
import { serverEnv } from "@/lib/env/server";
import { signClick } from "@/lib/leads/click-check";
import { clientIp } from "@/lib/leads/request";
import { formatInteger } from "@/lib/listings/format";
import { getListingBySlug, getSimilarListings, type ListingDetail } from "@/lib/listings/queries";
import { instagramEmbedUrl, instagramPostUrl, instagramProfileUrl } from "@/lib/instagram/embed";
import { listingRecalls } from "@/lib/recalls/recalls";
import { breadcrumbJsonLd, carJsonLd } from "@/lib/seo/json-ld";
import { landingPath, LANDING_ROOT, listingLandingLinks } from "@/lib/seo/landing";
import { activeLandingCounts } from "@/lib/seo/queries";
import { shareImageMetadata } from "@/lib/seo/share-image";
import { listingPageTitle } from "@/lib/seo/titles";
import { nameParts } from "@/lib/taxonomy/explain";
import { alertLabel, canonicalAlertParams } from "@/lib/alerts/filters";
import { alertsAvailable } from "@/lib/alerts/server";
import { absoluteUrl, site } from "@/lib/site";
import { cn } from "@/lib/utils";
import { FUEL_LABELS, getModel, TRANSMISSION_LABELS } from "@/lib/taxonomy";

const loadListing = cache(getListingBySlug);

export async function generateMetadata(props: PageProps<"/anuncio/[slug]">): Promise<Metadata> {
  await connection();
  const { slug } = await props.params;
  const listing = await loadListing(slug);
  if (!listing) return { title: "Anúncio não encontrado", robots: { index: false } };
  const title = listingPageTitle({ ...listing, name: listingTitle(listing) }, new Date());
  const facts = [
    listing.priceCents !== null && formatPrice(listing.priceCents),
    listing.km !== null && formatKm(listing.km),
    (listing.city || listing.uf) && formatPlace(listing.city, listing.uf),
  ]
    .filter(Boolean)
    .join(" · ");
  const text = listing.sellerDescription?.slice(0, 160) ?? listing.summary;
  const description = [facts, text].filter(Boolean).join(". ") || undefined;
  const cover = listing.photos[0];
  return {
    title,
    description,
    alternates: { canonical: `/anuncio/${listing.slug}` },
    robots: listing.status === "active" ? undefined : { index: false, follow: true },
    openGraph: {
      title,
      description,
      type: "website",
      url: `/anuncio/${listing.slug}`,
      // The seller's first photo; without photos, the generated plate with the car's data.
      images: cover
        ? [{ url: cover.url, width: cover.width ?? undefined, height: cover.height ?? undefined }]
        : shareImageMetadata(`/og/anuncio/${listing.slug}`, title),
    },
  };
}

export default function ListingPage(props: PageProps<"/anuncio/[slug]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <ListingView params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

/**
 * The contact button's link, signed for this listing and the network that
 * loaded the page (Phase 18): the click only reaches the seller from here.
 */
async function contactHref(shortId: string): Promise<string> {
  const salt = serverEnv().HASH_SALT;
  if (!salt) return `/r/${shortId}`;
  const token = signClick(salt, shortId, clientIp(await headers()));
  return `/r/${shortId}?t=${token}`;
}

async function ListingView({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const { slug } = await params;
  const listing = await loadListing(slug);
  if (!listing) notFound();
  // A click that could not be confirmed comes back here (?contato=repetir).
  const retry = (await searchParams).contato === "repetir";
  const href = listing.status === "active" ? await contactHref(listing.shortId) : null;
  const now = new Date();
  const [similar, counts] = await Promise.all([
    getSimilarListings(listing.modelId, listing.id, 3),
    activeLandingCounts(),
  ]);
  // The model, engine, trim and state pages this car belongs to (only indexable ones).
  const landingLinks = listingLandingLinks(listing, counts);
  const canContact = listing.status === "active" && contactChannel(listing) !== null;
  const handle = sellerHandle(listing);
  const title = listingTitle(listing);
  const model = getModel(listing.modelId);
  const baseModelId = model?.parentId ?? listing.modelId;
  const baseModelName = getModel(baseModelId)?.name ?? listing.modelName;
  const isActive = listing.status === "active";
  const url = absoluteUrl(`/anuncio/${listing.slug}`);
  // Recalls of the same model and model year: only while the car is for sale.
  const recalls = isActive ? listingRecalls(listing) : null;
  // Sold or expired: offer an alert for the same model, two model years either side.
  const alert =
    !isActive && alertsAvailable()
      ? canonicalAlertParams({
          modelo: baseModelId,
          ...(listing.yearModel
            ? {
                ano_min: String(listing.yearModel - 2),
                ano_max: String(listing.yearModel + 2),
              }
            : {}),
        })
      : null;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 pt-6 pb-32 sm:px-6 lg:pb-16">
      {isActive && <ListingViewBeacon code={listing.shortId} />}
      {isActive && (
        <TrackEvent
          name="view_item"
          id={listing.id}
          params={viewItemParams(forAnalytics(listing))}
        />
      )}
      {isActive && (
        <JsonLd
          data={[
            carJsonLd({
              url,
              name: `Volvo ${title}`,
              modelName: listing.modelName,
              engineName: listing.engineName,
              yearFab: listing.yearFab,
              yearModel: listing.yearModel,
              km: listing.km,
              priceCents: listing.priceCents,
              fuel: listing.fuel,
              transmission: listing.transmission,
              color: listing.color,
              city: listing.city,
              uf: listing.uf,
              description: listing.sellerDescription ?? listing.summary,
              images: listing.photos.map((p) =>
                p.url.startsWith("/") ? absoluteUrl(p.url) : p.url,
              ),
              seller: handle
                ? { name: `@${handle}`, type: listing.sellerType ?? "desconhecido" }
                : null,
              available: true,
            }),
            breadcrumbJsonLd([
              { name: "Volvo usados e seminovos", url: absoluteUrl(LANDING_ROOT) },
              { name: baseModelName, url: absoluteUrl(landingPath({ modelId: baseModelId })) },
              { name: `Volvo ${title}`, url },
            ]),
          ]}
        />
      )}
      <nav aria-label="Navegação estrutural" className="text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href={LANDING_ROOT} className="-my-3 inline-flex py-3 hover:text-foreground">
              Volvo usados
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link
              href={landingPath({ modelId: baseModelId })}
              className="-my-3 inline-flex py-3 hover:text-foreground"
            >
              {baseModelName}
            </Link>
          </li>
        </ol>
      </nav>

      {(!isActive || listing.possiblyUnavailable) && <StatusNotice listing={listing} />}

      <div className="grid gap-8 lg:grid-cols-[1fr_22rem] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-8">
          <MediaBlock listing={listing} canContact={canContact} handle={handle} />

          <section aria-labelledby="sobre" className="flex flex-col gap-3">
            <h2 id="sobre" className="text-xl font-semibold tracking-tight">
              Sobre este carro
            </h2>
            {listing.sellerDescription ? (
              <>
                <p className="text-pretty whitespace-pre-line text-muted-foreground">
                  {listing.sellerDescription}
                </p>
                <p className="text-xs text-muted-foreground">Descrição escrita pelo vendedor.</p>
              </>
            ) : (
              listing.summary && (
                <p className="text-pretty text-muted-foreground">{listing.summary}</p>
              )
            )}
            {!listing.sellerDescription && listing.summary && (
              <p className="text-xs text-muted-foreground">
                Resumo escrito pelo {site.name} a partir do anúncio do vendedor.
              </p>
            )}
            {listing.options.length > 0 && (
              <ul className="flex flex-wrap gap-2 pt-1" aria-label="Destaques">
                {listing.options.map((option) => (
                  <li key={option}>
                    <Badge variant="secondary" className="h-7 px-3 text-sm font-normal">
                      {option}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <NameParts parts={nameParts(listing)} />

          <FactsTable listing={listing} now={now} />

          <section aria-labelledby="checar" className="flex flex-col gap-3">
            <h2 id="checar" className="text-xl font-semibold tracking-tight">
              {checklistTitle(listing.modelId)}
            </h2>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-muted-foreground marker:text-primary">
              {checklistFor(listing).map((item) => (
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
          </section>

          {recalls && listing.yearModel !== null && (
            <ListingRecallsSection
              recalls={recalls}
              modelId={listing.modelId}
              modelName={listing.modelName}
              yearModel={listing.yearModel}
            />
          )}

          <SafetyTips compact />
        </div>

        <aside
          className="order-first flex flex-col gap-5 lg:sticky lg:top-20 lg:order-none lg:self-start"
          aria-label="Resumo e contato"
        >
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              {listing.isClaimed && (
                <Badge className="gap-1">
                  <BadgeCheck aria-hidden />
                  Vendedor verificado
                </Badge>
              )}
              {listing.alerts.includes("repasse") && <RepasseBadge />}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
              Volvo {title}
            </h1>
            <p className="text-muted-foreground">
              {formatYears(listing.yearFab, listing.yearModel)} · {formatKm(listing.km)} ·{" "}
              {formatPlace(listing.city, listing.uf)}
            </p>
            {handle && <SellerCredit handle={handle} />}
            <p className="pt-1 text-3xl font-semibold tracking-tight">
              {formatPrice(listing.priceCents)}
            </p>
          </div>

          <ListingAlerts alerts={listing.alerts} />

          {href && <ContactActions listing={listing} href={href} retry={retry} />}

          <p className="flex gap-2 rounded-xl bg-muted p-4 text-sm text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{thirdPartyNotice(listing)}</span>
          </p>

          <p className="text-sm text-muted-foreground">
            Este anúncio é seu?{" "}
            <Link
              href={`/anuncio/${listing.slug}/remover`}
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Remover
            </Link>{" "}
            |{" "}
            <Link
              href={`/anuncio/${listing.slug}/reivindicar`}
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Reivindicar
            </Link>
          </p>
        </aside>
      </div>

      {alert && (
        <AlertForm
          params={alert}
          label={alertLabel(alert)}
          source="anuncio"
          heading="Avise-me quando entrar um parecido"
          intro={`Receba por e-mail os próximos ${baseModelName} que entrarem no site, logo que forem publicados.`}
        />
      )}

      {(similar.length > 0 || landingLinks.length > 0) && (
        <section aria-labelledby="similares" className="flex flex-col gap-4">
          <h2 id="similares" className="text-xl font-semibold tracking-tight">
            Outros {listing.modelName} à venda
          </h2>
          {similar.length > 0 && <ListingGrid listings={similar} now={now} />}
          {landingLinks.length > 0 && (
            <ul aria-label={`Mais ${listing.modelName} à venda`} className="flex flex-wrap gap-2">
              {landingLinks.map((link) => (
                <li key={link.path}>
                  <Link
                    href={link.path}
                    className="inline-flex h-11 items-center gap-2 rounded-full border border-border px-4 text-sm hover:border-primary/40 hover:bg-accent sm:h-9"
                  >
                    {link.label}
                    <span className="text-muted-foreground">{formatInteger(link.count)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function StatusNotice({ listing }: { listing: ListingDetail }) {
  const text =
    listing.status === "sold"
      ? "Este carro foi marcado como vendido."
      : listing.status === "active"
        ? "Este anúncio foi publicado há algumas semanas e pode não estar mais disponível. Confirme com o vendedor antes de ir ver o carro."
        : "Este anúncio expirou e pode não estar mais disponível.";
  return (
    <p role="status" className="rounded-xl border border-border bg-secondary px-4 py-3 text-sm">
      {text}{" "}
      <Link
        href={landingPath({ modelId: listing.modelId })}
        className="font-medium text-primary underline-offset-4 hover:underline"
      >
        Ver outros {listing.modelName}
      </Link>
    </p>
  );
}

/**
 * Who published the car: the Instagram account of the post (Phase 14). Not
 * for listings typed on the site (the seller's name stays private).
 */
function sellerHandle(listing: ListingDetail): string | null {
  if (listing.origin !== "instagram") return null;
  const handle = listing.sourceUsername ?? listing.instagramUsername;
  return instagramProfileUrl(handle) ? handle!.replace(/^@/, "").toLowerCase() : null;
}

function SellerCredit({ handle }: { handle: string }) {
  return (
    <p className="text-sm text-muted-foreground">
      Anúncio de{" "}
      <a
        href={instagramProfileUrl(handle)!}
        target="_blank"
        rel="noopener nofollow"
        className="-my-3 inline-flex py-3 font-medium text-foreground underline-offset-4 hover:underline"
      >
        @{handle}
      </a>{" "}
      no Instagram
    </p>
  );
}

/** Third-party listing: we show it, we do not sell it (Phase 14). */
function thirdPartyNotice(listing: ListingDetail): string {
  const source =
    listing.origin === "instagram"
      ? `Anúncio de terceiro, publicado no Instagram e divulgado pelo ${site.name}.`
      : `Anúncio de terceiro, cadastrado pelo vendedor no ${site.name}.`;
  return `${source} Quem vende o carro é o vendedor: o ${site.name} não participa da negociação e não recebe pagamento pelo carro.`;
}

/**
 * Photos: the seller's licensed photos (claimed or form listings), else the
 * seller's own Instagram post in the official embed (served by Instagram,
 * with the author's credit; nothing copied), else the model plate.
 */
function MediaBlock({
  listing,
  canContact,
  handle,
}: {
  listing: ListingDetail;
  canContact: boolean;
  handle: string | null;
}) {
  if (listing.photos.length > 0) {
    return <ListingGallery photos={listing.photos} title={`Volvo ${listingTitle(listing)}`} />;
  }
  const embed = listing.status === "active" ? instagramEmbedUrl(listing.sourcePermalink) : null;
  const post = instagramPostUrl(listing.sourcePermalink);
  // Demo data has no real post behind it: nothing is loaded from Instagram.
  if (embed && publicEnv.NEXT_PUBLIC_DEMO_MODE) {
    return (
      <figure className="overflow-hidden rounded-2xl border border-border bg-card">
        <ModelPlate
          modelId={listing.modelId}
          modelName={listing.modelName}
          yearModel={listing.yearModel}
          className="aspect-[16/9]"
        />
        <figcaption className="px-4 py-3 text-sm text-muted-foreground">
          Prévia: num anúncio real, aqui aparece o post original do Instagram (incorporação
          oficial), com as fotos e o crédito ao perfil.
        </figcaption>
      </figure>
    );
  }
  if (embed && post) {
    return (
      <figure className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="bg-muted/60 px-2 py-4 sm:py-6">
          <InstagramEmbed
            src={embed}
            title={`Post do Instagram${handle ? ` de @${handle}` : ""} com as fotos do Volvo ${listingTitle(listing)}`}
          />
        </div>
        <figcaption className="flex flex-col gap-1 px-4 py-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <span>
            Fotos do post original{handle ? ` de @${handle}` : ""}, exibido pelo próprio Instagram.
          </span>
          <a
            href={post}
            target="_blank"
            rel="noopener nofollow"
            className="-my-3 inline-flex shrink-0 items-center gap-1 py-3 font-medium text-primary underline-offset-4 hover:underline"
          >
            Ver no Instagram <ExternalLink className="size-3.5" aria-hidden />
          </a>
        </figcaption>
      </figure>
    );
  }
  return (
    <figure className="overflow-hidden rounded-2xl border border-border bg-card">
      <ModelPlate
        modelId={listing.modelId}
        modelName={listing.modelName}
        yearModel={listing.yearModel}
        className="aspect-[16/9]"
      />
      <figcaption className="px-4 py-3 text-sm text-muted-foreground">
        {/* Only point to the contact when the button is there. */}
        {canContact
          ? "Sem fotos aqui. Peça fotos e vídeos do carro ao vendedor."
          : "Sem fotos deste anúncio."}
      </figcaption>
    </figure>
  );
}

function FactsTable({ listing, now }: { listing: ListingDetail; now: Date }) {
  const facts: Array<[string, string | null]> = [
    ["Ano", formatYears(listing.yearFab, listing.yearModel)],
    ["Quilometragem", formatKm(listing.km)],
    ["Motor", listing.engineName],
    ["Versão", listing.trimName ?? listing.versionText],
    ["Câmbio", listing.transmission ? TRANSMISSION_LABELS[listing.transmission] : null],
    ["Combustível", listing.fuel ? FUEL_LABELS[listing.fuel] : null],
    ["Cor", listing.color ? listing.color[0]!.toUpperCase() + listing.color.slice(1) : null],
    [
      "Local",
      listing.ufFromDdd && listing.uf
        ? `${listing.uf} (estado pelo DDD do telefone)`
        : formatPlace(listing.city, listing.uf),
    ],
    [
      "Vendedor",
      listing.sellerType === "loja"
        ? "Loja"
        : listing.sellerType === "particular"
          ? "Particular"
          : null,
    ],
    ["Publicado", formatRelativeDays(listing.firstSeenAt, now)],
  ];
  return (
    <section aria-labelledby="ficha" className="flex flex-col gap-3">
      <h2 id="ficha" className="text-xl font-semibold tracking-tight">
        Ficha
      </h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-2xl border border-border bg-card p-5 sm:grid-cols-3">
        {facts
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
      </dl>
    </section>
  );
}

const forAnalytics = (listing: ListingDetail): ListingForAnalytics => ({
  shortId: listing.shortId,
  title: `Volvo ${listingTitle(listing)}`,
  modelName: listing.modelName,
  engineName: listing.engineName,
  trimName: listing.trimName,
  uf: listing.uf,
  yearModel: listing.yearModel,
  priceCents: listing.priceCents,
});

/** Where the contact button goes: the seller's WhatsApp, else Instagram. */
function contactChannel(listing: ListingDetail): "whatsapp" | "instagram" | null {
  if (listing.hasPhone) return "whatsapp";
  if (listing.instagramUsername || listing.sourceUsername || listing.sourcePermalink) {
    return "instagram";
  }
  return null;
}

/**
 * Contact button: /r/<code> records the lead (no buyer data) and sends the
 * buyer straight to the seller (Phase 14): WhatsApp with the message saying
 * the car was seen here, or a page with that message to send on Instagram.
 * The phone never reaches the HTML. A plain <a> (not next/link) so nothing
 * prefetches the click.
 */
function ContactActions({
  listing,
  href,
  retry,
}: {
  listing: ListingDetail;
  /** `/r/<code>?t=<signature>` (contactHref). */
  href: string;
  /** The last click could not be confirmed: ask to tap again. */
  retry: boolean;
}) {
  const channel = listing.status === "active" ? contactChannel(listing) : null;
  if (!channel) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 border-t border-border bg-background/95 p-4 backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0">
      {retry && (
        <p role="status" className="rounded-lg bg-secondary px-3 py-2 text-sm text-balance">
          Não conseguimos confirmar o clique. Toque no botão de novo para falar com o vendedor.
        </p>
      )}
      <a
        href={href}
        rel="nofollow"
        aria-describedby="contato-nota"
        data-track="generate_lead"
        data-track-params={JSON.stringify(leadParams(forAnalytics(listing), channel))}
        className={cn(buttonVariants(), "h-12 w-full rounded-xl text-base")}
      >
        <MessageCircle aria-hidden />
        {channel === "whatsapp"
          ? "Falar com o vendedor no WhatsApp"
          : "Falar com o vendedor no Instagram"}
      </a>
      <p
        id="contato-nota"
        className="text-center text-xs text-balance text-muted-foreground lg:text-left"
      >
        Você fala direto com o vendedor; a mensagem diz que você viu o carro no {site.name}. Não
        guardamos dados seus neste clique.
      </p>
    </div>
  );
}

function DetailSkeleton() {
  // At least a screen tall: the footer must not show and then jump when the page streams in.
  return (
    <div
      className="mx-auto grid min-h-svh w-full max-w-6xl content-start gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_22rem]"
      aria-busy="true"
    >
      <Skeleton className="aspect-[16/9] rounded-2xl" />
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-12 rounded-xl" />
      </div>
    </div>
  );
}
