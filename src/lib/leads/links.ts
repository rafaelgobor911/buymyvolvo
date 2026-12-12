/**
 * Contact links (WhatsApp with a pre-filled message, Instagram Direct or post).
 * Pure and without Node imports, so client components can use them too.
 */

/** `https://wa.me/<digits>?text=<message>` (wa.me wants the number without "+"). */
export function whatsappUrl(phoneE164: string, text: string): string {
  const digits = phoneE164.replace(/\D/g, "");
  if (!/^\d{10,15}$/.test(digits)) throw new Error(`Invalid phone for WhatsApp: ${phoneE164}`);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

const IG_USERNAME = /^[a-z0-9._]{1,30}$/i;
const IG_PERMALINK = /^https:\/\/(www\.)?instagram\.com\/[\w./-]+$/;

/**
 * Instagram fallback when the post has no phone: the Direct conversation
 * (`ig.me/m/<user>`) when the seller's @ is known, otherwise the post itself.
 */
export function instagramUrl(target: {
  username?: string | null;
  permalink?: string | null;
}): string | null {
  const username = target.username?.replace(/^@/, "").trim();
  if (username && IG_USERNAME.test(username)) return `https://ig.me/m/${username}`;
  if (target.permalink && IG_PERMALINK.test(target.permalink)) return target.permalink;
  return null;
}
