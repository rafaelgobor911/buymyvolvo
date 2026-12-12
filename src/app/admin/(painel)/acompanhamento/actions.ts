"use server";

/**
 * Server Actions of the follow-up screen. Each one re-checks the admin
 * session; the data functions record the change in audit_log.
 */
import { refresh } from "next/cache";

import { actorOf, requireAdmin } from "@/lib/admin/auth";
import {
  type ContactChannel,
  dismissFollowups,
  type ListingAnswer,
  markAsked,
  recordAnswers,
} from "@/lib/admin/followups";
import type { FormState } from "@/lib/admin/form-state";
import { db } from "@/lib/db/client";
import { isAnswerResult } from "@/lib/leads/followup";

const strings = (form: FormData, key: string) =>
  form.getAll(key).filter((v): v is string => typeof v === "string" && v.length > 0);

const str = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

/**
 * Called when the admin opens the WhatsApp or the Direct with the message (or
 * says they already asked). The card shows the answer form right away; the
 * list moves the seller to "Esperando resposta" on the next visit.
 */
export async function markAskedAction(
  leadIds: string[],
  channel: ContactChannel,
): Promise<{ ok: boolean; askedAt?: string; error?: string }> {
  const admin = await requireAdmin();
  const result = await markAsked(db(), { leadIds, channel, actor: actorOf(admin) });
  return result.ok
    ? { ok: true, askedAt: new Date().toISOString() }
    : { ok: false, error: result.error };
}

export async function dismissAction(_prev: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const result = await dismissFollowups(db(), {
    leadIds: strings(form, "lead"),
    actor: actorOf(admin),
    note: str(form, "nota"),
  });
  if (!result.ok) return { status: "error", message: result.error };
  refresh();
  return { status: "saved", message: "Dispensado." };
}

export async function answerAction(_prev: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const answers: ListingAnswer[] = [];
  for (const listingId of strings(form, "anuncio")) {
    const result = str(form, `resultado:${listingId}`);
    if (!result) continue;
    if (!isAnswerResult(result)) return { status: "error", message: "Resposta inválida." };
    answers.push({
      listingId,
      result,
      soldLeadId: str(form, `comprador:${listingId}`) || null,
    });
  }
  if (answers.length === 0) {
    return { status: "error", message: "Escolha a resposta do vendedor." };
  }
  const result = await recordAnswers(db(), {
    leadIds: strings(form, "lead"),
    answers,
    actor: actorOf(admin),
    note: str(form, "nota"),
  });
  if (!result.ok) return { status: "error", message: result.error };
  refresh();
  return { status: "saved", message: "Resposta salva." };
}
