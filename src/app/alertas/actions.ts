"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import {
  alertsOfSameEmail,
  confirmAlert,
  createAlert,
  deleteAlert,
  deleteAlertsOfSameEmail,
  normalizeEmail,
  renewAlert,
} from "@/lib/alerts/data";
import { confirmationEmail } from "@/lib/alerts/email";
import {
  ALERT_CONFIRM_HOURS,
  ALERT_SOURCES,
  type AlertSource,
  alertLabel,
  canonicalAlertParams,
} from "@/lib/alerts/filters";
import { alertLinks } from "@/lib/alerts/links";
import { alertKey, alertMailer, alertsAvailable } from "@/lib/alerts/server";
import { alertIdFromCode } from "@/lib/alerts/token";
import { db } from "@/lib/db/client";
import type { FormState } from "@/lib/form-state";
import { clientIp, saltedHash } from "@/lib/leads/request";
import { site } from "@/lib/site";

const str = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

const sentMessage = (email: string) =>
  `Quase lá: enviamos um link para ${email}. Abra o e-mail e confirme para ativar o alerta (se não chegar em alguns minutos, confira o spam).`;

/** Only string values of a flat object survive; everything else is ignored. */
function rawFilters(json: string): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(json || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed)
        .filter((entry): entry is [string, string] => typeof entry[1] === "string")
        .slice(0, 30),
    );
  } catch {
    return {};
  }
}

/** "Avise-me": creates the alert and e-mails the confirmation link (double opt-in). */
export async function subscribeAlertAction(_prev: FormState, form: FormData): Promise<FormState> {
  const typed = str(form, "email");
  // Honeypot: people never see this field; bots that fill it get a fake success.
  if (str(form, "website")) return { status: "saved", message: sentMessage(typed.trim()) };

  const mailer = alertMailer();
  if (!alertsAvailable() || !mailer) {
    return { status: "error", message: "Os alertas estão indisponíveis no momento." };
  }
  const email = normalizeEmail(typed);
  if (!email) {
    return {
      status: "error",
      errors: { email: "Confira o e-mail." },
      message: "Confira o e-mail.",
    };
  }
  if (str(form, "aceite") !== "on") {
    const message = "Marque a caixa para receber os alertas por e-mail.";
    return { status: "error", errors: { aceite: message }, message };
  }

  const now = new Date();
  const origin = str(form, "origem");
  const source: AlertSource = (ALERT_SOURCES as readonly string[]).includes(origin)
    ? (origin as AlertSource)
    : "busca";
  const key = alertKey();
  const result = await createAlert(
    db(),
    {
      email,
      params: canonicalAlertParams(rawFilters(str(form, "filtros")), now),
      source,
      ipHash: saltedHash(key, clientIp(await headers())),
      now,
    },
    async (alert, kind) => {
      const links = alertLinks(site.url, key, alert.id);
      const message = confirmationEmail({
        site: { name: site.name, url: site.url, disclaimer: site.brandDisclaimer },
        label: alertLabel(alert.filters),
        manageUrl: links.manage,
        alreadyActive: kind === "already_active",
        confirmHours: ALERT_CONFIRM_HOURS,
      });
      await mailer.send({
        to: alert.email,
        ...message,
        idempotencyKey: `alert-confirm:${alert.id}:${now.getTime()}`,
      });
    },
  );
  if (!result.ok) return { status: "error", message: result.error };
  return { status: "saved", message: sentMessage(email) };
}

/** The alert id behind a code, or a redirect to the page that explains it is invalid. */
function alertIdOrLeave(code: string): string {
  const id = alertIdFromCode(alertKey(), code);
  if (!id) redirect("/alertas/invalido");
  return id;
}

/** A target alert must belong to the same address as the alert of the link. */
async function sameEmailTarget(id: string, target: string): Promise<string | null> {
  if (!target || target === id) return id;
  const alerts = await alertsOfSameEmail(db(), id);
  return alerts.some((a) => a.id === target) ? target : null;
}

export async function confirmAlertFormAction(form: FormData) {
  const code = str(form, "codigo");
  const id = alertIdOrLeave(code);
  const outcome = await confirmAlert(db(), id, new Date());
  const done =
    outcome === "confirmed" || outcome === "already"
      ? "confirmado"
      : outcome === "expired"
        ? "link-vencido"
        : "inexistente";
  redirect(`/alertas/${code}?feito=${done}`);
}

export async function renewAlertFormAction(form: FormData) {
  const code = str(form, "codigo");
  const id = alertIdOrLeave(code);
  const target = await sameEmailTarget(id, str(form, "alvo"));
  const ok = target ? await renewAlert(db(), target, new Date()) : false;
  redirect(`/alertas/${code}?feito=${ok ? "renovado" : "inexistente"}`);
}

export async function cancelAlertFormAction(form: FormData) {
  const code = str(form, "codigo");
  const id = alertIdOrLeave(code);
  const target = await sameEmailTarget(id, str(form, "alvo"));
  if (target) await deleteAlert(db(), target);
  redirect(`/alertas/${code}?feito=cancelado`);
}

export async function cancelAllAlertsFormAction(form: FormData) {
  const code = str(form, "codigo");
  const id = alertIdOrLeave(code);
  await deleteAlertsOfSameEmail(db(), id);
  redirect(`/alertas/${code}?feito=todos`);
}
