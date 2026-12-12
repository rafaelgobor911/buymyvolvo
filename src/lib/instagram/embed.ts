/**
 * Official Instagram embed (Phase 14, owner decision of 11/12/2026): the
 * listing page shows the seller's own post in Instagram's embed frame, so the
 * photos are served by Instagram with the author's credit and nothing is
 * copied to our storage. Pure: shared by the page and the tests.
 */

/** Profile and post links only on instagram.com, over https. */
function instagramPath(link: string | null | undefined): string | null {
  if (!link) return null;
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !/^(www\.)?instagram\.com$/.test(url.hostname)) return null;
  return url.pathname;
}

/**
 * The embed address of a post, reel or IGTV link, or null. Without the
 * caption ("/embed/", not "/embed/captioned/"): the page never shows the
 * whole caption, only our summary.
 */
export function instagramEmbedUrl(permalink: string | null | undefined): string | null {
  const path = instagramPath(permalink);
  const m = path?.match(/^\/(?:[A-Za-z0-9._]{1,30}\/)?(p|reel|tv)\/([A-Za-z0-9_-]{5,40})\/?$/);
  return m ? `https://www.instagram.com/${m[1]}/${m[2]}/embed/` : null;
}

/** A link to an Instagram post or reel, or null. */
export function instagramPostUrl(permalink: string | null | undefined): string | null {
  return instagramEmbedUrl(permalink) ? permalink!.split("?")[0]! : null;
}

/** A profile link for a handle, or null when the handle is not a valid one. */
export function instagramProfileUrl(username: string | null | undefined): string | null {
  const handle = username?.replace(/^@/, "").toLowerCase();
  return handle && /^[a-z0-9._]{1,30}$/.test(handle)
    ? `https://www.instagram.com/${handle}/`
    : null;
}
