import { connection } from "next/server";

import { listingTitle } from "@/components/listing-card";
import { formatKm, formatPlace, formatPrice, formatYears } from "@/lib/listings/format";
import { plateText } from "@/lib/listings/plate";
import { getListingBySlug } from "@/lib/listings/queries";
import { shareImage } from "@/lib/seo/share-image";

/**
 * Share image of a listing without the seller's photos: the plate, the car
 * and the asking price. Only the public data of the page (read as anon).
 */
export async function GET(_request: Request, context: RouteContext<"/og/anuncio/[slug]">) {
  await connection();
  const { slug } = await context.params;
  const listing = await getListingBySlug(slug);
  if (!listing) return new Response("Não encontrado", { status: 404 });
  const plate = plateText(listing.modelId, listing.modelName, listing.yearModel);
  const facts = [
    listing.yearFab || listing.yearModel ? formatYears(listing.yearFab, listing.yearModel) : null,
    listing.km !== null ? formatKm(listing.km) : null,
  ].filter(Boolean);
  const place = listing.city || listing.uf ? formatPlace(listing.city, listing.uf) : null;
  const price =
    listing.status === "sold"
      ? "Vendido"
      : listing.status === "expired"
        ? "Anúncio encerrado"
        : listing.priceCents !== null
          ? formatPrice(listing.priceCents)
          : null;
  return shareImage(
    {
      plate: plate.name,
      plateDetails: plate.details,
      title: `Volvo ${listingTitle(listing)}`,
      lines: [facts.join(" · "), place].filter((line): line is string => Boolean(line)),
      price,
    },
    { maxAgeSeconds: 3600 },
  );
}
