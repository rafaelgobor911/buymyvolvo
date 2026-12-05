/**
 * Links in the alert e-mails and pages. Pure. Listing and search links carry
 * UTM parameters, so a contact that came from an alert shows up as such in
 * the leads (the click records the UTMs of the page it came from).
 */
import { alertSearchPath, type AlertParams } from "./filters";
import { alertCode } from "./token";

export const ALERT_UTM = "utm_source=alerta&utm_medium=email&utm_campaign=alerta-de-busca";

const withUtm = (path: string) => `${path}${path.includes("?") ? "&" : "?"}${ALERT_UTM}`;

export function alertLinks(siteUrl: string, key: string, alertId: string) {
  const code = alertCode(key, alertId);
  return {
    code,
    /** Manage page: confirm, renew, cancel. */
    manage: `${siteUrl}/alertas/${code}`,
    /** The manage page opened on cancelling (a button, so link scanners cannot cancel). */
    cancel: `${siteUrl}/alertas/${code}?cancelar=1`,
    /** One-click unsubscribe for mail clients (RFC 8058, POST only). */
    oneClick: `${siteUrl}/api/alertas/${code}/cancelar`,
  };
}

export const alertListingUrl = (siteUrl: string, slug: string) =>
  `${siteUrl}${withUtm(`/anuncio/${slug}`)}`;

export const alertSearchUrl = (siteUrl: string, params: AlertParams) =>
  `${siteUrl}${withUtm(alertSearchPath(params))}`;

/** Headers that let mail clients show "unsubscribe" and do it in one click. */
export const unsubscribeHeaders = (oneClickUrl: string) => ({
  "List-Unsubscribe": `<${oneClickUrl}>`,
  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
});
