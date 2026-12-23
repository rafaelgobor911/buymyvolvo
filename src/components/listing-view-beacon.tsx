"use client";

import { useEffect, useRef } from "react";

/**
 * Counts a visit to the listing for the admin's contact rate (Phase 18): sent by
 * the browser once the page has loaded, so programs that only download the
 * HTML (like the one that "visited" 293 listings on 19/12/2026) do not count.
 * Nothing about the visitor is sent or kept: the route adds one to the day's
 * counter of this listing.
 */
export function ListingViewBeacon({ code }: { code: string }) {
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (sent.current === code) return;
    sent.current = code;
    fetch(`/api/visita/${encodeURIComponent(code)}`, {
      method: "POST",
      keepalive: true,
      credentials: "omit",
      cache: "no-store",
    }).catch(() => {});
  }, [code]);
  return null;
}
