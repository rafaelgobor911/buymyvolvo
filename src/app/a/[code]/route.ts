/**
 * Link in the contact message (`{url}`): /a/<contact code> (Phase 18) or, in
 * messages sent before, /a/<listing code>. Both lead to the listing page, so
 * the seller sees where the contact came from.
 *
 * A contact code also tells whether the message went out: the messaging app
 * fetching the link for its preview (WhatsApp, Instagram/Messenger, Telegram)
 * or a browser on another network than the click, most likely the seller's.
 * Only the first date of each is kept, nothing about who opened it.
 */
import type { NextRequest } from "next/server";
import { connection } from "next/server";

import { db } from "@/lib/db/client";
import { serverEnv } from "@/lib/env/server";
import { REF_CODE_PATTERN } from "@/lib/leads/contact";
import { type MessageLinkVisit, messageLinkTarget, publicSlugFor } from "@/lib/leads/record";
import { clientIp, isBot, isPrefetch, previewApp, saltedHash } from "@/lib/leads/request";

const redirect = (slug: string | null) =>
  new Response(null, {
    status: 302,
    headers: { Location: slug ? `/anuncio/${slug}` : "/busca", "Cache-Control": "no-store" },
  });

function visitOf(request: NextRequest): MessageLinkVisit | null {
  const headers = request.headers;
  if (isPrefetch(headers)) return null;
  const userAgent = headers.get("user-agent");
  const app = previewApp(userAgent);
  if (app) return { kind: "preview", app };
  const salt = serverEnv().HASH_SALT;
  if (isBot(userAgent) || !salt) return null;
  return { kind: "browser", ipHash: saltedHash(salt, clientIp(headers)) };
}

export async function GET(request: NextRequest, ctx: RouteContext<"/a/[code]">) {
  await connection();
  const { code } = await ctx.params;
  const sql = db();
  if (REF_CODE_PATTERN.test(code)) {
    return redirect(await messageLinkTarget(sql, code, visitOf(request)));
  }
  return redirect(await publicSlugFor(sql, code));
}
