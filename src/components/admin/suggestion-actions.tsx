"use client";

import { startTransition, useActionState } from "react";

import { suggestionAction } from "@/app/admin/(painel)/fontes/sugeridas/actions";
import { Button } from "@/components/ui/button";
import { IDLE } from "@/lib/admin/form-state";
import type { SuggestionStatus } from "@/lib/admin/suggestions";

import { FormMessage } from "./form-bits";

/** Submits through a transition, keeping the button pressed in the form data. */
const submitWith =
  (action: (data: FormData) => void) => (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const data = new FormData(event.currentTarget, submitter);
    startTransition(() => action(data));
  };

/**
 * The decisions on a suggested account. "Acompanhar" is offered only after
 * "Conferir", so nobody follows an account without seeing what it posts.
 */
export function SuggestionActions({
  id,
  handle,
  status,
  checked,
}: {
  id: string;
  handle: string;
  status: SuggestionStatus;
  checked: boolean;
}) {
  const [state, formAction, pending] = useActionState(suggestionAction, IDLE);
  if (status === "added") return null;
  return (
    <form onSubmit={submitWith(formAction)} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-2">
        {status !== "dismissed" && (
          <Button
            type="submit"
            name="acao"
            value="conferir"
            variant={checked ? "outline" : "default"}
            size="sm"
            disabled={pending}
            className="rounded-lg"
            aria-label={`${checked ? "Conferir de novo" : "Conferir"} @${handle} no Instagram`}
          >
            {checked ? "Conferir de novo" : "Conferir"}
          </Button>
        )}
        {status === "pending" && checked && (
          <Button
            type="submit"
            name="acao"
            value="acompanhar"
            size="sm"
            disabled={pending}
            className="rounded-lg"
            aria-label={`Acompanhar @${handle}`}
          >
            Acompanhar
          </Button>
        )}
        {status === "pending" || status === "personal" ? (
          <Button
            type="submit"
            name="acao"
            value="dispensar"
            variant="ghost"
            size="sm"
            disabled={pending}
            className="rounded-lg"
            aria-label={`Dispensar @${handle}`}
          >
            Dispensar
          </Button>
        ) : (
          <Button
            type="submit"
            name="acao"
            value="reabrir"
            variant="outline"
            size="sm"
            disabled={pending}
            className="rounded-lg"
            aria-label={`Voltar @${handle} para conferir`}
          >
            Voltar para conferir
          </Button>
        )}
      </div>
      <FormMessage state={state} />
    </form>
  );
}
