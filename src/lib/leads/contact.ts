/**
 * Pure helpers for the contact click: lead reference codes, the pre-filled
 * WhatsApp message and the destination links. No I/O, no env.
 */
import { randomInt } from "node:crypto";

export {
  DEFAULT_MESSAGE_TEMPLATE,
  type MessageVars,
  renderMessage,
  unknownPlaceholders,
} from "./message";
export { instagramUrl, whatsappUrl } from "./links";

/** Readable alphabet: no 0/O, 1/I/L, so a seller can read the code back over the phone. */
const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const REF_PREFIX = "VX";
/** Same shape as the `leads.ref_code` check constraint. */
export const REF_CODE_PATTERN = /^[A-Z]{2}-[0-9A-Z]{4,8}$/;

export function generateRefCode(length = 5): string {
  let code = "";
  for (let i = 0; i < length; i++) code += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return `${REF_PREFIX}-${code}`;
}

/** Demo listings use DDD 20, which does not exist: their click shows a preview instead. */
export const isFictitiousPhone = (phoneE164: string | null): boolean =>
  !!phoneE164?.startsWith("+5520");
