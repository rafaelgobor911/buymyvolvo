/**
 * Accounts mentioned in a caption ("@loja.x"), for the suggested accounts
 * (Phase 16). Pure: the job decides which posts to read, the admin decides
 * which accounts to follow.
 */
import { USERNAME } from "./api";

/** "@" not glued to a word, an e-mail or another handle ("contato@loja.com" is not a mention). */
const MENTION = /(?<![\p{L}\p{N}_.@])@([A-Za-z0-9._]{1,40})/gu;

/**
 * Accounts that are never suggested: the site's own, the Made by Sweden
 * community, and Volvo's official accounts (they do not sell used cars).
 */
const NEVER = new Set(["buymyvolvo", "madebysweden", "madebysweden.br"]);
const OFFICIAL = /^volvo[._]?cars?/;

/** A valid, suggestible handle, or null. */
export function suggestibleHandle(raw: string, ownHandle = "buymyvolvo"): string | null {
  const handle = raw.toLowerCase().replace(/\.+$/, "");
  if (!USERNAME.test(handle)) return null;
  // Instagram does not allow a leading period or two in a row.
  if (handle.startsWith(".") || handle.includes("..")) return null;
  if (!/[a-z]/.test(handle)) return null;
  if (handle === ownHandle || NEVER.has(handle) || OFFICIAL.test(handle)) return null;
  return handle;
}

/** The distinct accounts a caption mentions, in order of appearance. */
export function captionMentions(caption: string | null | undefined, ownHandle?: string): string[] {
  const found: string[] = [];
  for (const m of (caption ?? "").matchAll(MENTION)) {
    // A handle longer than 30 characters is not one (a run of text after "@").
    if (m[1]!.replace(/\.+$/, "").length > 30) continue;
    const handle = suggestibleHandle(m[1]!, ownHandle);
    if (handle && !found.includes(handle)) found.push(handle);
  }
  return found;
}
