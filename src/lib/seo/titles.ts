import { brazilYear, formatYears } from "@/lib/listings/format";
import { type Uf, UFS } from "@/lib/search/places";

import { UF_IN } from "./landing";

/** Up to this many model years old (counted in Brazil's time), a car is "seminovo". */
const SEMINOVO_MAX_AGE = 2;

const isUf = (value: string | null): value is Uf => value !== null && Object.hasOwn(UFS, value);

/**
 * "usado" or "seminovo", the words people search with: a car up to two model
 * years old is "seminovo"; without the year, "usado".
 */
export function usedWord(yearModel: number | null, now: Date): "usado" | "seminovo" {
  return yearModel !== null && yearModel >= brazilYear(now) - SEMINOVO_MAX_AGE
    ? "seminovo"
    : "usado";
}

/** "em Curitiba, PR", "no Paraná" (only the state) or nothing. */
export function placePhrase(city: string | null, uf: string | null): string {
  if (city && uf) return `em ${city}, ${uf}`;
  if (isUf(uf)) return UF_IN[uf];
  if (city) return `em ${city}`;
  return "";
}

/**
 * The listing page's title, in the words of a search: "Volvo XC60 T8
 * Inscription 2019/2020 usado em Curitiba, PR".
 */
export function listingPageTitle(
  listing: {
    name: string;
    yearFab: number | null;
    yearModel: number | null;
    city: string | null;
    uf: string | null;
  },
  now: Date,
): string {
  const years =
    listing.yearFab || listing.yearModel ? formatYears(listing.yearFab, listing.yearModel) : null;
  return [
    `Volvo ${listing.name}`,
    years,
    usedWord(listing.yearModel, now),
    placePhrase(listing.city, listing.uf),
  ]
    .filter(Boolean)
    .join(" ");
}
