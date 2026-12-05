/**
 * The link in every alert e-mail: `/alertas/<alert id>.<signature>`. Pure.
 *
 * The signature is an HMAC (HASH_SALT) over the alert id, so nothing secret is
 * stored and the URL carries no e-mail. One code serves confirming, managing,
 * renewing and cancelling: whoever holds an e-mail from the alert manages it.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const CODE =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{22})$/;

const sign = (key: string, alertId: string) =>
  createHmac("sha256", `search-alert:${key}`).update(alertId).digest("base64url").slice(0, 22);

export const alertCode = (key: string, alertId: string) => `${alertId}.${sign(key, alertId)}`;

/** The alert id of a valid code, or null. */
export function alertIdFromCode(key: string, code: string): string | null {
  const match = CODE.exec(code);
  if (!match) return null;
  const expected = Buffer.from(sign(key, match[1]!));
  const given = Buffer.from(match[2]!);
  return expected.length === given.length && timingSafeEqual(expected, given) ? match[1]! : null;
}
