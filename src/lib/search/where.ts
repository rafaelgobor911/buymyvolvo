/**
 * WHERE clause of the public search, shared by the search page and the
 * search alerts job (same filters, same listings). Receives the query builder
 * (a transaction) by parameter and does not import `server-only`, so jobs and
 * the CLI use it too.
 */
import type postgres from "postgres";

import { type BodyType, bodyTypeMatches } from "@/lib/taxonomy";

import type { SearchFilters } from "./filters";

type Sql = postgres.TransactionSql;

/**
 * Listings of a body type: whole models, plus model-year windows for models
 * sold with several bodies (V40 perua 1996–2004, hatch 2013–2019).
 */
export function bodyCondition(tx: Sql, body: BodyType) {
  const matches = bodyTypeMatches(body);
  const whole = matches.filter((m) => m.yearMin === undefined).map((m) => m.modelId);
  const parts = [tx`l.model_id = any(${whole})`];
  for (const m of matches.filter((x) => x.yearMin !== undefined)) {
    parts.push(
      m.yearMax === undefined
        ? tx`(l.model_id = ${m.modelId} and l.year_model >= ${m.yearMin!})`
        : tx`(l.model_id = ${m.modelId} and l.year_model between ${m.yearMin!} and ${m.yearMax})`,
    );
  }
  return tx`(${parts.reduce((acc, p) => tx`${acc} or ${p}`)})`;
}

/** Active listings matching the filters (table alias `l`). */
export function searchWhere(tx: Sql, f: SearchFilters) {
  const conditions = [tx`l.status = 'active'`];
  if (f.modelIds.length) conditions.push(tx`l.model_id = any(${f.modelIds})`);
  if (f.engineIds.length) conditions.push(tx`l.engine_id = any(${f.engineIds})`);
  if (f.trimIds.length) conditions.push(tx`l.trim_id = any(${f.trimIds})`);
  if (f.fuels.length) conditions.push(tx`l.fuel = any(${f.fuels})`);
  if (f.transmission) conditions.push(tx`l.transmission = ${f.transmission}`);
  if (f.sellerType) conditions.push(tx`l.seller_type = ${f.sellerType}`);
  if (f.repasse === "only") conditions.push(tx`l.red_flags @> array['repasse']`);
  if (f.repasse === "exclude") conditions.push(tx`not (l.red_flags @> array['repasse'])`);
  if (f.bodyType) conditions.push(bodyCondition(tx, f.bodyType));
  if (f.yearMin !== undefined) conditions.push(tx`l.year_model >= ${f.yearMin}`);
  if (f.yearMax !== undefined) conditions.push(tx`l.year_model <= ${f.yearMax}`);
  if (f.priceMin !== undefined) conditions.push(tx`l.price_cents >= ${f.priceMin * 100}`);
  if (f.priceMax !== undefined) conditions.push(tx`l.price_cents <= ${f.priceMax * 100}`);
  if (f.kmMax !== undefined) conditions.push(tx`l.km <= ${f.kmMax}`);
  if (f.uf) conditions.push(tx`l.uf = ${f.uf}`);
  if (f.city) conditions.push(tx`public.normalize_text(l.city) = public.normalize_text(${f.city})`);
  if (f.text) {
    // Full-text (Portuguese stemming, accent-insensitive) OR trigram word similarity (typos).
    conditions.push(tx`(
      l.search_vector @@ websearch_to_tsquery('public.pt_unaccent', ${f.text})
      or l.search_text operator(extensions.%>) public.normalize_text(${f.text})
    )`);
  }
  return conditions.reduce((acc, c) => tx`${acc} and ${c}`);
}
