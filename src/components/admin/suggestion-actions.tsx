"use client";

import { startTransition, useActionState } from "react";

import { postAuthorAction, suggestionAction } from "@/app/admin/(painel)/fontes/sugeridas/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

/**
 * Who posted a hashtag post (Phase 16.4): the admin reads the @ on the post
 * and types it; the account becomes a suggestion with the post as evidence.
 * "Pular" (in the list only) takes the listing out until a repost.
 */
export function PostAuthorForm({
  listingId,
  postId,
  withSkip = false,
}: {
  listingId: string;
  postId: string;
  withSkip?: boolean;
}) {
  const [state, formAction, pending] = useActionState(postAuthorAction, IDLE);
  const inputId = `conta-${postId}`;
  return (
    <form onSubmit={submitWith(formAction)} className="flex flex-col gap-2">
      <input type="hidden" name="listing_id" value={listingId} />
      <input type="hidden" name="post_id" value={postId} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="text-sm font-medium">
          Conta que postou
        </label>
        <div className="flex flex-wrap gap-2">
          <Input
            id={inputId}
            name="conta"
            placeholder="@loja"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={120}
            aria-describedby={`${inputId}-dica`}
            className="w-full max-w-64"
          />
          <div className="flex gap-2">
            <Button
              type="submit"
              name="acao"
              value="sugerir"
              disabled={pending}
              className="rounded-lg"
            >
              Sugerir conta
            </Button>
            {withSkip && (
              <Button
                type="submit"
                name="acao"
                value="pular"
                variant="ghost"
                disabled={pending}
                className="rounded-lg"
              >
                Pular
              </Button>
            )}
          </div>
        </div>
        <p id={`${inputId}-dica`} className="text-xs text-pretty text-muted-foreground">
          O @ que aparece no alto do post, ou o link do perfil.
        </p>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
