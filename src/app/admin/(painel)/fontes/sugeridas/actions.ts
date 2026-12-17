"use server";

/**
 * Server Actions of the suggested accounts (Phase 16). Each one re-checks the
 * admin session; the data functions record the decision in audit_log.
 */
import { refresh } from "next/cache";

import { actorOf, requireAdmin } from "@/lib/admin/auth";
import type { FormState } from "@/lib/admin/form-state";
import {
  checkSuggestion,
  followSuggestion,
  setSuggestionStatus,
  skipPostAuthor,
  suggestFromPost,
  type SuggestionResult,
} from "@/lib/admin/suggestions";
import { db } from "@/lib/db/client";
import { serverEnv } from "@/lib/env/server";
import { createFixtureWorld } from "@/lib/instagram/fixtures";
import { createJobDeps } from "@/lib/jobs";
import { isFixtureHandle } from "@/lib/jobs/ingest";

const str = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

const toState = (result: SuggestionResult): FormState =>
  result.ok
    ? { status: "saved", message: result.message }
    : { status: "error", message: result.error };

/** "Conferir", "Acompanhar", "Dispensar" or "Voltar para conferir", by the button pressed. */
export async function suggestionAction(_prev: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const actor = actorOf(admin);
  const id = str(form, "id");
  const sql = db();
  let result: SuggestionResult;
  switch (str(form, "acao")) {
    case "conferir":
      result = await checkSuggestion(sql, {
        id,
        actor,
        // Accounts of the fictitious Instagram (".demo") never reach the real API.
        graph: (handle) => {
          const deps = isFixtureHandle(handle)
            ? createJobDeps(serverEnv(), { fixtures: createFixtureWorld() })
            : createJobDeps(serverEnv());
          return { client: deps.graph(), igUserId: deps.igUserId() };
        },
      });
      break;
    case "acompanhar":
      result = await followSuggestion(sql, { id, actor });
      break;
    case "dispensar":
      result = await setSuggestionStatus(sql, { id, status: "dismissed", actor });
      break;
    case "reabrir":
      result = await setSuggestionStatus(sql, { id, status: "pending", actor });
      break;
    default:
      return { status: "error", message: "Ação desconhecida." };
  }
  if (result.ok) refresh();
  return toState(result);
}

/** "Sugerir conta" (the @ the admin read on a hashtag post) or "Pular" (Phase 16.4). */
export async function postAuthorAction(_prev: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const actor = actorOf(admin);
  const input = { listingId: str(form, "listing_id"), postId: str(form, "post_id"), actor };
  const sql = db();
  let result: SuggestionResult;
  switch (str(form, "acao")) {
    case "sugerir":
      result = await suggestFromPost(sql, { ...input, handle: str(form, "conta") });
      break;
    case "pular":
      result = await skipPostAuthor(sql, input);
      break;
    default:
      return { status: "error", message: "Ação desconhecida." };
  }
  if (result.ok) refresh();
  return toState(result);
}
