/**
 * Confirmed contact clicks (Phase 18). On 19/12/2026 a program changing its IP
 * on every request "clicked" 154 listings in a day, and another one opened the
 * contact link directly 51 times: both got the seller's phone in the redirect.
 *
 * Now the button's link carries a short signature of the listing, the network
 * that loaded the page (IPv4 /24, IPv6 /64) and the time. The click reaches the
 * seller (and becomes a contact) only with a fresh signature from the same
 * network, from our own page (the browser's `Sec-Fetch-Site`), and from a
 * client that is not lying about being a modern browser. Anything else goes
 * back to the listing page, without a contact and without the phone; a person
 * just taps the button again.
 *
 * Pure (node:crypto only): the route, the page and the tests share it.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

import { isBot } from "./request";

/** A page left open longer than this needs a reload (the bounce does it). */
export const CLICK_TOKEN_TTL_MINUTES = 120;
/** Clock differences between servers. */
const SKEW_MINUTES = 5;

export const BOUNCE_REASONS = [
  "bot",
  "no_token",
  "expired",
  "other_network",
  "not_from_site",
] as const;
export type BounceReason = (typeof BOUNCE_REASONS)[number];

export const BOUNCE_LABELS: Record<BounceReason, string> = {
  bot: "Robôs e prévias de link",
  no_token: "Link de contato aberto direto, sem passar pela página",
  expired: "Página aberta havia mais de 2 horas",
  other_network: "Clique de outra rede (IP diferente do que abriu a página)",
  not_from_site: "Clique de fora do site ou de programa que imita navegador",
};

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function ipv4Scope(ip: string): string | null {
  const m = ip.match(IPV4);
  if (!m || m.slice(1).some((n) => Number(n) > 255)) return null;
  return `v4:${m[1]}.${m[2]}.${m[3]}`;
}

function ipv6Groups(ip: string): string[] | null {
  const halves = ip.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0) return null;
  const groups = [...head, ...Array<string>(fill).fill("0"), ...tail];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.map((g) => parseInt(g, 16).toString(16));
}

/**
 * The part of the address that stays put while a person reads the page:
 * IPv4 /24 and IPv6 /64 (phones rotate the rest of an IPv6 address).
 */
export function networkScope(ip: string | null): string {
  const raw = ip
    ?.trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .split("%")[0];
  if (!raw) return "none";
  const v4 = ipv4Scope(raw);
  if (v4) return v4;
  if (raw.includes(":")) {
    const mapped = raw.match(/:(\d{1,3}(?:\.\d{1,3}){3})$/);
    if (mapped && /^[0:]*:?ffff$/.test(raw.slice(0, raw.length - mapped[1].length - 1))) {
      return ipv4Scope(mapped[1]) ?? "none";
    }
    const groups = ipv6Groups(raw);
    if (groups) return `v6:${groups.slice(0, 4).join(":")}`;
  }
  return "none";
}

const minutes = (now: Date) => Math.floor(now.getTime() / 60_000);

function signature(salt: string, shortId: string, scope: string, issued: number): string {
  return createHmac("sha256", salt)
    .update(`bmv-click|${shortId}|${scope}|${issued}`)
    .digest("base64url")
    .slice(0, 22);
}

/** The `t` parameter of the button's link: `<minute in base 36>.<signature>`. */
export function signClick(salt: string, shortId: string, ip: string | null, now = new Date()) {
  const issued = minutes(now);
  return `${issued.toString(36)}.${signature(salt, shortId, networkScope(ip), issued)}`;
}

export type TokenCheck = "ok" | "no_token" | "expired" | "other_network";

export function verifyClick(
  salt: string,
  shortId: string,
  ip: string | null,
  token: string | null,
  now = new Date(),
): TokenCheck {
  const m = token?.match(/^([0-9a-z]{1,10})\.([A-Za-z0-9_-]{22})$/);
  if (!m) return "no_token";
  const issued = parseInt(m[1], 36);
  const age = minutes(now) - issued;
  if (!Number.isFinite(issued) || age > CLICK_TOKEN_TTL_MINUTES || age < -SKEW_MINUTES) {
    return "expired";
  }
  const expected = Buffer.from(signature(salt, shortId, networkScope(ip), issued));
  const given = Buffer.from(m[2]);
  return expected.length === given.length && timingSafeEqual(expected, given)
    ? "ok"
    : "other_network";
}

export type FetchSite = "same-origin" | "same-site" | "cross-site" | "none";

/** `Sec-Fetch-Site`, sent by browsers on every request (and not settable by pages). */
export function fetchSite(headers: Headers): FetchSite | null {
  const value = headers.get("sec-fetch-site")?.trim().toLowerCase();
  return value === "same-origin" ||
    value === "same-site" ||
    value === "cross-site" ||
    value === "none"
    ? value
    : null;
}

/**
 * True when the user agent claims a browser that always sends `Sec-Fetch-*`:
 * Chromium 90+ (Chrome, Edge, Samsung Internet, Android WebView, the
 * Instagram and Facebook apps on Android) and Firefox 100+. iPhone and iPad
 * browsers (all WebKit, whatever their name) and older versions are left out
 * on purpose: without the headers they still get through with the referrer.
 */
export function claimsFetchMetadata(userAgent: string | null): boolean {
  const ua = userAgent ?? "";
  if (/\b(iPhone|iPad|iPod)\b|CriOS|FxiOS|EdgiOS/.test(ua)) return false;
  const firefox = ua.match(/Firefox\/(\d+)/);
  if (firefox) return Number(firefox[1]) >= 100;
  const chromium = ua.match(/(?:Chrome|Chromium)\/(\d+)/);
  return !!chromium && Number(chromium[1]) >= 90;
}

/** The referrer path is this listing's page (`/anuncio/<slug ending in -<short id>>`). */
export const fromListingPage = (referrerPath: string | null, shortId: string): boolean =>
  !!referrerPath &&
  new RegExp(`^/anuncio/[a-z0-9-]+-${shortId.replace(/[^a-z0-9]/g, "")}$`).test(referrerPath);

export interface ClickSignals {
  fetchSite: FetchSite | null;
  /** `Sec-Fetch-User: ?1`: the browser says a person activated the link. Null without fetch metadata. */
  fetchUser: boolean | null;
  fromListingPage: boolean;
  /**
   * Counts in the panels: the browser said the click came from our page, or an
   * older browser sent this listing's page as the referrer.
   */
  confirmed: boolean;
}

export type ClickCheck = { ok: true; signals: ClickSignals } | { ok: false; reason: BounceReason };

export function checkClick(input: {
  shortId: string;
  userAgent: string | null;
  headers: Headers;
  /** Same-origin referrer path, as `clickOrigin()` keeps it. */
  referrerPath: string | null;
  token: TokenCheck;
}): ClickCheck {
  if (isBot(input.userAgent)) return { ok: false, reason: "bot" };
  const site = fetchSite(input.headers);
  if (site && site !== "same-origin") return { ok: false, reason: "not_from_site" };
  if (input.token !== "ok") return { ok: false, reason: input.token };
  // A modern Chrome or Firefox always sends Sec-Fetch-Site: without it, it is a program.
  if (!site && claimsFetchMetadata(input.userAgent)) return { ok: false, reason: "not_from_site" };
  const fromPage = fromListingPage(input.referrerPath, input.shortId);
  return {
    ok: true,
    signals: {
      fetchSite: site,
      fetchUser: site ? input.headers.get("sec-fetch-user")?.trim() === "?1" : null,
      fromListingPage: fromPage,
      confirmed: site === "same-origin" || fromPage,
    },
  };
}

/** Where a bounced click goes: the listing page, with a note asking to tap again (not for bots). */
export const bounceTarget = (slug: string | null, reason: BounceReason): string =>
  !slug ? "/busca" : reason === "bot" ? `/anuncio/${slug}` : `/anuncio/${slug}?contato=repetir`;
