/**
 * Asking price or km out of the ordinary (Phase 15a, owner decision of
 * 12/12/2026): such a listing waits for a person instead of going on the site
 * by itself. The usual cause is a misread number ("1.750.000", or "20" for
 * "20 mil km"), and one wrong price stretches the price range of the model
 * page for everyone.
 *
 * - Price: above twice the model's usual top, the 90th percentile of the
 *   asking prices of its other active listings (without repasses, like the
 *   price range of the model pages), when there are at least five of them.
 * - Km: under 1,000 km on a car more than a year old (model year before the
 *   current year in Brazil).
 *
 * Pure: the reference prices come from the caller (`priceReference`).
 */
import type postgres from "postgres";

import { brazilYear, formatInteger, formatPrice } from "@/lib/listings/format";

type Sql = postgres.Sql | postgres.TransactionSql;

/** Fewer listings than this: no price reference, no price check. */
export const PRICE_REFERENCE_MIN = 5;
/** A price above this many times the usual top is out of the ordinary. */
export const PRICE_CEILING_FACTOR = 2;
/** The usual top of a model's asking prices. */
export const PRICE_REFERENCE_PERCENTILE = 0.9;
/** Under this, the km of a car more than a year old is out of the ordinary. */
export const LOW_KM = 1000;

export type UnusualValue = "price" | "km";

/** Percentile with linear interpolation (the same as Postgres `percentile_cont`). */
export function percentile(values: readonly number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * p;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (position - lower);
}

/** The highest usual price of a model, or null when there are too few prices to tell. */
export function priceCeiling(referencePrices: readonly number[]): number | null {
  if (referencePrices.length < PRICE_REFERENCE_MIN) return null;
  const top = percentile(referencePrices, PRICE_REFERENCE_PERCENTILE)!;
  return top * PRICE_CEILING_FACTOR;
}

export interface UnusualInput {
  priceCents: number | null;
  km: number | null;
  yearModel: number | null;
  /** For the note: "XC60". */
  modelName: string;
}

/**
 * What is out of the ordinary in a listing, and the note for the moderator
 * (empty when nothing is). `referencePrices` are the asking prices, in cents,
 * of the model's other active listings without repasses.
 */
export function unusualValues(
  listing: UnusualInput,
  referencePrices: readonly number[],
  now: Date,
): { reasons: UnusualValue[]; note: string } {
  const reasons: UnusualValue[] = [];
  const notes: string[] = [];
  const ceiling = priceCeiling(referencePrices);
  if (listing.priceCents !== null && ceiling !== null && listing.priceCents > ceiling) {
    reasons.push("price");
    const top = percentile(referencePrices, PRICE_REFERENCE_PERCENTILE)!;
    notes.push(
      `Preço fora do comum para o ${listing.modelName}: ${formatPrice(listing.priceCents)} (os anúncios dele costumam ir até ${formatPrice(top)}).`,
    );
  }
  if (
    listing.km !== null &&
    listing.km < LOW_KM &&
    listing.yearModel !== null &&
    listing.yearModel <= brazilYear(now) - 1
  ) {
    reasons.push("km");
    notes.push(
      `Km baixa demais para um carro ${listing.yearModel}: ${formatInteger(listing.km)} km.`,
    );
  }
  return { reasons, note: notes.join(" ") };
}

/**
 * Asking prices (cents) of a model's active listings without repasses, for
 * `unusualValues`; `excludeId` leaves out the listing being checked.
 */
export async function priceReference(
  sql: Sql,
  modelId: string,
  excludeId: string | null = null,
): Promise<number[]> {
  const rows = await sql<{ price_cents: string }[]>`
    select price_cents from public.listings
    where model_id = ${modelId} and status = 'active' and price_cents is not null
      and not (red_flags @> array['repasse'])
      and (${excludeId}::uuid is null or id <> ${excludeId}::uuid)`;
  return rows.map((r) => Number(r.price_cents));
}

/** Joins moderator notes, skipping the empty ones. */
export const joinNotes = (...notes: (string | null | undefined)[]) =>
  notes.filter((n): n is string => Boolean(n && n.trim())).join(" ") || null;
