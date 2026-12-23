/**
 * Contact click: GET /r/<listing code>?t=<signature> records a lead and
 * redirects (302) to the seller's WhatsApp with the pre-filled message, or,
 * when the listing has no phone, to /r/direct/<ref> (the message to copy and
 * the seller's Direct). The phone only ever appears in this redirect, never in
 * page HTML.
 *
 * Only a confirmed click gets there (Phase 18, `checkClick`): the signature the
 * listing page put in the button (same network, at most 2 hours old) and the
 * browser saying the click came from our page. Anything else goes back to the
 * listing page, without a lead and without the phone, and only adds to the
 * day's counter of bounced clicks. Prefetches get 204. No cookies; IP and user
 * agent are kept only as salted hashes (HASH_SALT).
 */
import type { NextRequest } from "next/server";

import { db } from "@/lib/db/client";
import { requireKeys, serverEnv } from "@/lib/env/server";
import { bounceTarget, checkClick, verifyClick } from "@/lib/leads/click-check";
import { publicSlugFor, recordBounce, recordClick } from "@/lib/leads/record";
import { clickOrigin, clientIp, isPrefetch, saltedHash } from "@/lib/leads/request";
import { site } from "@/lib/site";

const NO_STORE = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

const redirect = (location: string) =>
  new Response(null, { status: 302, headers: { Location: location, ...NO_STORE } });

export async function GET(request: NextRequest, ctx: RouteContext<"/r/[code]">) {
  const { code } = await ctx.params;
  const headers = request.headers;
  if (isPrefetch(headers)) return new Response(null, { status: 204, headers: NO_STORE });

  const { HASH_SALT } = requireKeys(serverEnv(), ["HASH_SALT"]);
  const sql = db();
  const userAgent = headers.get("user-agent");
  const ip = clientIp(headers);
  const origin = clickOrigin(request.url, headers.get("referer"));
  const check = checkClick({
    shortId: code,
    userAgent,
    headers,
    referrerPath: origin.referrer?.startsWith("/") ? origin.referrer : null,
    token: verifyClick(HASH_SALT, code, ip, request.nextUrl.searchParams.get("t")),
  });
  if (!check.ok) {
    await recordBounce(sql, check.reason).catch(() => {});
    return redirect(bounceTarget(await publicSlugFor(sql, code), check.reason));
  }

  const result = await recordClick(sql, {
    shortId: code,
    ipHash: saltedHash(HASH_SALT, ip),
    uaHash: saltedHash(HASH_SALT, userAgent),
    origin,
    signals: check.signals,
    site: { name: site.name, url: site.url },
  });
  switch (result.kind) {
    case "not_found":
      return redirect("/busca");
    case "listing":
      return redirect(`/anuncio/${result.slug}`);
    case "contact":
      if (result.channel === "instagram") return redirect(`/r/direct/${result.refCode}`);
      return redirect(result.fictitious ? `/r/previa/${result.refCode}` : result.url);
  }
}

/** Link checkers send HEAD: answer without recording or revealing anything. */
export function HEAD() {
  return new Response(null, { status: 204, headers: NO_STORE });
}
