/**
 * The home page's two lists of listings (Phase 14, owner decision of
 * 12/12/2026): the carousel shows the newest listings that have an Instagram
 * post (the post itself, through Instagram's embed), and "Anúncios recentes"
 * shows the next newest, never repeating a car from the carousel. Pure:
 * shared by the page and the tests.
 */
import { instagramEmbedUrl } from "@/lib/instagram/embed";

export const HOME_SLIDES = 6;
export const HOME_RECENT = 6;

export function splitHomeListings<T extends { id: string; postPermalink: string | null }>(
  listings: readonly T[],
  { slides = HOME_SLIDES, recent = HOME_RECENT }: { slides?: number; recent?: number } = {},
): { carousel: T[]; recent: T[] } {
  const carousel = listings.filter((l) => instagramEmbedUrl(l.postPermalink)).slice(0, slides);
  const shown = new Set(carousel.map((l) => l.id));
  return { carousel, recent: listings.filter((l) => !shown.has(l.id)).slice(0, recent) };
}
