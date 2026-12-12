/**
 * The IndexNow key file (Phase 15a): the search engines fetch it to confirm
 * that the pings from `ping-indexnow` come from this site. The key is derived
 * from HASH_SALT and is public by design (it only proves ownership of the host).
 */
import { connection } from "next/server";

import { serverEnv } from "@/lib/env/server";
import { indexNowKey } from "@/lib/seo/indexnow";

export async function GET() {
  await connection();
  const salt = serverEnv().HASH_SALT;
  if (!salt) return new Response("Not found", { status: 404 });
  return new Response(indexNowKey(salt), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=86400",
      "x-robots-tag": "noindex",
    },
  });
}
