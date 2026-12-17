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

/** Instagram paths that are not profiles (a post, a reel, a story...). */
const NOT_PROFILE = /^(p|reel|reels|tv|stories|explore|accounts|direct)$/i;

export type TypedHandle = { handle: string } | { error: string };

/**
 * The account the admin typed for a hashtag post (Phase 16.4): "@Loja.X",
 * "loja.x" or the profile link. Same rules as the accounts found in captions:
 * the site, Made by Sweden and Volvo's official accounts are never suggested.
 */
export function typedHandle(raw: string, ownHandle = "buymyvolvo"): TypedHandle {
  let value = raw.trim();
  if (!value) return { error: "Digite o @ de quem postou." };
  const link = /instagram\.com\/([^/?#\s]+)/i.exec(value);
  if (link) {
    if (NOT_PROFILE.test(link[1]!)) {
      return { error: "Esse é o link do post. Digite o @ da conta, que aparece no alto do post." };
    }
    value = link[1]!;
  }
  const handle = value.replace(/^@/, "").replace(/\.+$/, "").toLowerCase();
  if (
    !USERNAME.test(handle) ||
    handle.startsWith(".") ||
    handle.includes("..") ||
    !/[a-z]/.test(handle)
  ) {
    return {
      error: "Isso não parece um @ do Instagram: só letras, números, ponto e _, até 30.",
    };
  }
  if (!suggestibleHandle(handle, ownHandle)) {
    return {
      error: `@${handle} é do site, da Made by Sweden ou uma conta oficial da Volvo: não entra nas sugestões.`,
    };
  }
  return { handle };
}
