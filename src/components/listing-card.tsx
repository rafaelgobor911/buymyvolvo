import { BadgeCheck } from "lucide-react";
import Link from "next/link";

import { InstagramPostPreview } from "@/components/instagram-embed";
import { ModelPlate } from "@/components/model-plate";
import { Badge } from "@/components/ui/badge";
import {
  formatKm,
  formatPlace,
  formatPrice,
  formatRelativeDays,
  formatYears,
} from "@/lib/listings/format";
import { publicEnv } from "@/lib/env/public";
import { instagramEmbedUrl } from "@/lib/instagram/embed";
import type { ListingCard as Listing } from "@/lib/listings/queries";
import { cn } from "@/lib/utils";

export function listingTitle(l: Pick<Listing, "modelName" | "engineName" | "trimName">) {
  return [l.modelName, l.engineName, l.trimName].filter(Boolean).join(" ");
}

/**
 * Address of the Instagram embed a card shows, or null: the seller's photo
 * comes first, and in the preview mode tests and CI never talk to Instagram.
 */
export function cardPostEmbed(listing: Pick<Listing, "coverUrl" | "postPermalink">) {
  if (listing.coverUrl || publicEnv.NEXT_PUBLIC_DEMO_MODE) return null;
  return instagramEmbedUrl(listing.postPermalink);
}

export function ListingCard({
  listing,
  now,
  headingLevel = 3,
  withPost = false,
}: {
  listing: Listing;
  now: Date;
  /** Card title level: one below the section heading that holds the grid. */
  headingLevel?: 2 | 3;
  /**
   * Show the listing's Instagram post, whole and smaller, when there is no
   * photo of the seller's (`cardPostEmbed`). From 640px, the photo and the
   * plate then take the same 4:5 frame as the post, so a row of cards lines
   * up; on a phone (one column) they stay low.
   */
  withPost?: boolean;
}) {
  const title = listingTitle(listing);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const postEmbed = withPost ? cardPostEmbed(listing) : null;
  return (
    <article className="group relative flex w-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-primary/40">
      {listing.coverUrl ? (
        // The photo zooms a touch inside its own frame on hover; the card itself stays flat.
        <div className="overflow-hidden bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element -- already resized WebP from our storage */}
          <img
            src={listing.coverUrl}
            alt=""
            loading="lazy"
            width={640}
            height={400}
            className={cn(
              "w-full object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.03]",
              withPost ? "aspect-[16/10] sm:aspect-[4/5]" : "aspect-[16/10]",
            )}
          />
        </div>
      ) : postEmbed ? (
        <div className="aspect-[4/5] bg-muted">
          <InstagramPostPreview src={postEmbed} title={`Post do Instagram: Volvo ${title}`} />
        </div>
      ) : (
        <ModelPlate
          modelId={listing.modelId}
          modelName={listing.modelName}
          yearModel={listing.yearModel}
          className={withPost ? "aspect-[2/1] sm:aspect-[4/5]" : "aspect-[2/1] sm:aspect-[16/10]"}
        />
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <Heading className="leading-snug font-medium text-balance">
            <Link
              href={`/anuncio/${listing.slug}`}
              className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline"
            >
              Volvo {title}
            </Link>
          </Heading>
          {listing.isClaimed && (
            <BadgeCheck
              className="mt-0.5 size-5 shrink-0 text-primary"
              aria-label="Vendedor verificado"
            />
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {formatYears(listing.yearFab, listing.yearModel)} · {formatKm(listing.km)}
        </p>
        {listing.alerts.includes("repasse") && <RepasseBadge className="self-start" />}
        <p className="mt-auto pt-2 text-xl font-semibold tracking-tight">
          {formatPrice(listing.priceCents)}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          <span>{formatPlace(listing.city, listing.uf)}</span>
          <span aria-hidden>·</span>
          <span>
            {listing.sellerType === "loja"
              ? "Loja"
              : listing.sellerType === "particular"
                ? "Particular"
                : "Vendedor"}
          </span>
          <span aria-hidden>·</span>
          <time dateTime={listing.firstSeenAt.toISOString()}>
            {formatRelativeDays(listing.firstSeenAt, now)}
          </time>
        </p>
      </div>
    </article>
  );
}

/** "Repasse": the listing's own post calls the sale a repasse. */
export function RepasseBadge({ className }: { className?: string }) {
  return (
    <Badge
      variant="outline"
      className={`border-warning/60 bg-warning-soft text-warning-foreground ${className ?? ""}`}
      title="O próprio anúncio se descreve como repasse"
    >
      Repasse
    </Badge>
  );
}

export function ListingGrid({
  listings,
  now,
  headingLevel,
  withPosts,
}: {
  listings: Listing[];
  now: Date;
  headingLevel?: 2 | 3;
  /**
   * Cards show the listing's Instagram post when there is no photo. By
   * default, whenever one card of the grid has a post to show (search, model
   * pages, guides): all cards then take the post's 4:5 frame. The home passes
   * true, so its layout does not depend on the posts.
   */
  withPosts?: boolean;
}) {
  const posts = withPosts ?? listings.some((l) => cardPostEmbed(l) !== null);
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {listings.map((listing) => (
        <li key={listing.id} className="flex">
          <ListingCard listing={listing} now={now} headingLevel={headingLevel} withPost={posts} />
        </li>
      ))}
    </ul>
  );
}
