/**
 * A search alert keeps its search as explicit filter-panel parameters
 * (modelo, ano_max, uf…), never as free text to be parsed again: what a saved
 * alert means does not change when the text parser learns new words. Pure and
 * client-safe.
 */
import {
  describeFilters,
  PARAM,
  type RawParams,
  resolveSearch,
  type SearchFilters,
} from "@/lib/search/filters";

export type AlertParams = Record<string, string>;

export const ALERT_SOURCES = ["busca", "modelo", "anuncio", "guia"] as const;
export type AlertSource = (typeof ALERT_SOURCES)[number];

/** How long a confirmation link works; unconfirmed alerts are deleted after it. */
export const ALERT_CONFIRM_HOURS = 48;
/** How long a confirmed alert lasts (renewable with one click). */
export const ALERT_VALID_MONTHS = 6;
/** The renewal e-mail goes out this many days before the alert ends. */
export const ALERT_RENEWAL_NOTICE_DAYS = 14;
/** Alerts per e-mail address (confirmed or waiting for confirmation). */
export const ALERT_MAX_PER_EMAIL = 5;
/** Listings shown in one alert e-mail; the rest are a link to the search. */
export const ALERT_MAX_LISTINGS = 10;

/** Explicit parameters for resolved filters (sort and page left out). */
export function alertParams(f: SearchFilters): AlertParams {
  const out: AlertParams = {};
  const set = (key: string, value: string | number | undefined) => {
    if (value !== undefined && value !== "") out[key] = String(value);
  };
  set(PARAM.model, f.modelIds.join(","));
  set(PARAM.engine, f.engineIds.join(","));
  set(PARAM.trim, f.trimIds.join(","));
  set(PARAM.fuel, f.fuels.join(","));
  set(PARAM.transmission, f.transmission);
  set(PARAM.seller, f.sellerType);
  set(PARAM.repasse, f.repasse === "only" ? "so" : f.repasse === "exclude" ? "sem" : undefined);
  set(PARAM.body, f.bodyType);
  set(PARAM.yearMin, f.yearMin);
  set(PARAM.yearMax, f.yearMax);
  set(PARAM.priceMin, f.priceMin);
  set(PARAM.priceMax, f.priceMax);
  set(PARAM.kmMax, f.kmMax);
  set(PARAM.uf, f.uf);
  set(PARAM.city, f.city);
  set(PARAM.text, f.text);
  return out;
}

/** Canonical parameters from untrusted input (a form, a URL): only valid filters survive. */
export const canonicalAlertParams = (raw: RawParams, now?: Date): AlertParams =>
  alertParams(resolveSearch(raw, { now }));

/** The filters a saved alert searches with. */
export const alertFilters = (params: AlertParams, now?: Date): SearchFilters =>
  resolveSearch(params, { now });

/** "XC60 · A partir de 2019 · Até R$ 200.000", or "Qualquer Volvo". */
export function alertLabel(params: AlertParams): string {
  const chips = describeFilters(alertFilters(params));
  return chips.length ? chips.map((c) => c.label).join(" · ") : "Qualquer Volvo";
}

/** The site search for an alert (to see everything that matches it). */
export function alertSearchPath(params: AlertParams): string {
  const query = new URLSearchParams(params).toString();
  return query ? `/busca?${query}` : "/busca";
}

/** "r•••••@gmail.com": enough for the owner to recognize, little for anyone else. */
export function maskEmail(email: string): string {
  const [user = "", domain = ""] = email.split("@");
  return `${user.slice(0, 1)}${"•".repeat(Math.max(2, Math.min(user.length - 1, 6)))}@${domain}`;
}
