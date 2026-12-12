/**
 * IndexNow (Phase 15a): tells Bing (and the other engines that share the
 * protocol) which pages changed, so new listings reach Bing, and Copilot,
 * which answers from Bing's index, in hours instead of days. Google does not
 * use IndexNow; it reads the sitemap.
 *
 * The key is derived from HASH_SALT (no new variable) and served at
 * `INDEXNOW_KEY_PATH`; the `keyLocation` at the root covers every URL of the
 * site. No personal data goes out: only public URLs of the site.
 */
import { createHmac } from "node:crypto";

export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
export const INDEXNOW_KEY_PATH = "/indexnow-key.txt";
/** The protocol's limit per request. */
export const INDEXNOW_MAX_URLS = 10_000;

/** The site's IndexNow key: 32 hex characters, stable while HASH_SALT is. */
export const indexNowKey = (salt: string) =>
  createHmac("sha256", salt).update("indexnow").digest("hex").slice(0, 32);

/** Only a public https site is announced (never localhost, a preview or the demo). */
export function canAnnounce(siteUrl: string): boolean {
  try {
    const url = new URL(siteUrl);
    return (
      url.protocol === "https:" &&
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      !url.hostname.endsWith(".vercel.app")
    );
  } catch {
    return false;
  }
}

export interface IndexNowResult {
  status: number;
  submitted: number;
}

/**
 * Sends the URLs (absolute, all on the site's host) in one request. 200 and
 * 202 (key still being checked) are success; 403/422 mean the key file or
 * the URLs do not match the host.
 */
export async function submitIndexNow(
  urls: readonly string[],
  options: { siteUrl: string; key: string; fetch?: typeof fetch },
): Promise<IndexNowResult> {
  const site = new URL(options.siteUrl);
  const list = [...new Set(urls)].slice(0, INDEXNOW_MAX_URLS);
  if (!list.length) return { status: 0, submitted: 0 };
  const response = await (options.fetch ?? fetch)(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: site.host,
      key: options.key,
      keyLocation: new URL(INDEXNOW_KEY_PATH, site).toString(),
      urlList: list,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  return { status: response.status, submitted: list.length };
}
