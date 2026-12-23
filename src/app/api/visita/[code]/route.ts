/**
 * Listing visit counter (Phase 18): POST /api/visita/<listing code>, sent by
 * the listing page from the browser after it loads. Counts one view of an
 * active listing for the day; requests that are not from our page (other
 * sites, bots, programs posing as a modern browser) are answered the same way
 * and not counted. Nothing about the visitor is kept.
 */
import type { NextRequest } from "next/server";

import { db } from "@/lib/db/client";
import { claimsFetchMetadata, fetchSite } from "@/lib/leads/click-check";
import { SHORT_ID_PATTERN } from "@/lib/leads/record";
import { isBot, isPrefetch } from "@/lib/leads/request";
import { recordViewByCode } from "@/lib/listings/views";

const DONE = () =>
  new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });

function fromOurPage(request: NextRequest): boolean {
  const headers = request.headers;
  const userAgent = headers.get("user-agent");
  if (isBot(userAgent) || isPrefetch(headers)) return false;
  const site = fetchSite(headers);
  if (site) return site === "same-origin";
  if (claimsFetchMetadata(userAgent)) return false;
  const origin = headers.get("origin");
  return !origin || origin === request.nextUrl.origin;
}

export async function POST(request: NextRequest, ctx: RouteContext<"/api/visita/[code]">) {
  const { code } = await ctx.params;
  if (SHORT_ID_PATTERN.test(code) && fromOurPage(request)) {
    await recordViewByCode(db(), code).catch(() => {});
  }
  return DONE();
}
