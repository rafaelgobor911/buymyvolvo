"use client";

import { Check, Copy, MessageCircle, Send } from "lucide-react";
import { startTransition, useActionState, useState, useTransition } from "react";

import {
  answerAction,
  dismissAction,
  markAskedAction,
} from "@/app/admin/(painel)/acompanhamento/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { IDLE } from "@/lib/admin/form-state";
import { ANSWER_RESULTS, type AnswerResult, RESULT_LABELS } from "@/lib/leads/followup";
import { whatsappUrl } from "@/lib/leads/links";
import { cn } from "@/lib/utils";

import { FormMessage, textareaClass } from "./form-bits";

export interface FollowupActionsListing {
  id: string;
  title: string;
  leads: { id: string; refCode: string }[];
}

const timeFormat = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** Submits through a transition, so React keeps the fields when the server returns an error. */
const submitWith =
  (action: (data: FormData) => void) => (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const data = new FormData(event.currentTarget, submitter);
    startTransition(() => action(data));
  };

/**
 * The message and the buttons to ask the seller, then the answer form. Opening
 * the WhatsApp or the Direct records the question; the answer form shows up
 * right away (sellers often answer while the screen is still open).
 */
export function FollowupActions({
  idPrefix,
  channel,
  phone,
  directUrl,
  message,
  askedAt: initialAskedAt,
  listings,
}: {
  idPrefix: string;
  channel: "whatsapp" | "instagram" | null;
  phone: string | null;
  directUrl: string | null;
  message: string;
  askedAt: Date | null;
  listings: FollowupActionsListing[];
}) {
  const [text, setText] = useState(message);
  const [askedAt, setAskedAt] = useState(initialAskedAt);
  const [askError, setAskError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [asking, startAsking] = useTransition();
  const leadIds = listings.flatMap((l) => l.leads.map((lead) => lead.id));

  const ask = (how: "whatsapp" | "instagram") =>
    startAsking(async () => {
      const result = await markAskedAction(leadIds, how);
      if (result.ok && result.askedAt) {
        setAskedAt(new Date(result.askedAt));
        setAskError(null);
      } else {
        setAskError(result.error ?? "Não deu para registrar a pergunta.");
      }
    });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  let waLink: string | null = null;
  if (channel === "whatsapp" && phone) {
    try {
      waLink = whatsappUrl(phone, text);
    } catch {
      waLink = null;
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {channel && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${idPrefix}-mensagem`} className="text-sm font-medium">
            Mensagem para o vendedor
          </label>
          <textarea
            id={`${idPrefix}-mensagem`}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setCopied(false);
            }}
            rows={5}
            maxLength={1500}
            className={cn(textareaClass, "field-sizing-content")}
          />
          {channel === "instagram" && (
            <p className="text-xs text-pretty text-muted-foreground">
              O Direct não aceita texto pronto: copie a mensagem e cole na conversa do @buymyvolvo.
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {waLink && (
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => ask("whatsapp")}
            className={cn(buttonVariants(), "h-10 rounded-xl px-4")}
          >
            <MessageCircle aria-hidden />
            {askedAt ? "Abrir o WhatsApp de novo" : "Abrir o WhatsApp"}
          </a>
        )}
        {channel === "instagram" && (
          <>
            <Button type="button" variant="outline" onClick={copy} className="h-10 rounded-xl px-4">
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Mensagem copiada" : "Copiar a mensagem"}
            </Button>
            {directUrl && (
              <a
                href={directUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => ask("instagram")}
                className={cn(buttonVariants(), "h-10 rounded-xl px-4")}
              >
                <Send aria-hidden />
                Abrir o Direct
              </a>
            )}
          </>
        )}
        {channel && !askedAt && (
          <Button
            type="button"
            variant="ghost"
            disabled={asking}
            onClick={() => ask(channel)}
            className="h-10 rounded-xl px-3"
          >
            Já perguntei
          </Button>
        )}
      </div>

      <p className="text-sm text-muted-foreground" role="status">
        {askedAt
          ? `Perguntado em ${timeFormat.format(askedAt)}. Quando o vendedor responder, registre abaixo.`
          : null}
      </p>
      {askError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {askError}
        </p>
      )}

      {askedAt ? (
        <AnswerForm idPrefix={idPrefix} leadIds={leadIds} listings={listings} />
      ) : (
        <DismissForm idPrefix={idPrefix} leadIds={leadIds} withoutContact={!channel} />
      )}
    </div>
  );
}

function AnswerForm({
  idPrefix,
  leadIds,
  listings,
}: {
  idPrefix: string;
  leadIds: string[];
  listings: FollowupActionsListing[];
}) {
  const [state, formAction, pending] = useActionState(answerAction, IDLE);
  const [choices, setChoices] = useState<Record<string, AnswerResult>>({});
  return (
    <form
      onSubmit={submitWith(formAction)}
      className="flex flex-col gap-4 rounded-xl bg-muted/50 p-3"
      aria-label="Resposta do vendedor"
    >
      {leadIds.map((id) => (
        <input key={id} type="hidden" name="lead" value={id} />
      ))}
      {listings.map((listing) => (
        <fieldset key={listing.id} className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">
            {listings.length > 1 ? listing.title : "O que o vendedor respondeu?"}
          </legend>
          <input type="hidden" name="anuncio" value={listing.id} />
          <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:gap-x-4">
            {ANSWER_RESULTS.map((result) => (
              <label
                key={result}
                className="-my-1 flex items-center gap-2 py-1 text-sm sm:my-0 sm:py-0"
              >
                <input
                  type="radio"
                  name={`resultado:${listing.id}`}
                  value={result}
                  checked={choices[listing.id] === result}
                  onChange={() => setChoices((c) => ({ ...c, [listing.id]: result }))}
                  className="size-4 accent-primary"
                />
                {RESULT_LABELS[result]}
              </label>
            ))}
          </div>
          {choices[listing.id] === "sold_via_site" && listing.leads.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${idPrefix}-${listing.id}-comprador`} className="text-sm">
                Qual contato comprou? (o código vinha na mensagem do comprador)
              </label>
              <NativeSelect
                id={`${idPrefix}-${listing.id}-comprador`}
                name={`comprador:${listing.id}`}
                defaultValue=""
                className="w-full sm:w-56"
              >
                <NativeSelectOption value="">Escolha</NativeSelectOption>
                {listing.leads.map((lead) => (
                  <NativeSelectOption key={lead.id} value={lead.id}>
                    {lead.refCode}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          )}
        </fieldset>
      ))}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${idPrefix}-nota`} className="text-sm font-medium">
          Observação (opcional)
        </label>
        <input
          id={`${idPrefix}-nota`}
          name="nota"
          maxLength={500}
          placeholder="Ex.: vendeu na loja, o comprador viu no Instagram"
          className={textareaClass}
        />
      </div>
      <div>
        <Button type="submit" disabled={pending} className="h-10 rounded-xl px-4">
          Salvar resposta
        </Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

function DismissForm({
  idPrefix,
  leadIds,
  withoutContact,
}: {
  idPrefix: string;
  leadIds: string[];
  withoutContact: boolean;
}) {
  const [state, formAction, pending] = useActionState(dismissAction, IDLE);
  return (
    <details className="text-sm" open={withoutContact}>
      <summary className="-my-3 w-fit cursor-pointer py-3 text-muted-foreground hover:text-foreground">
        {withoutContact ? "Sem telefone nem @ para perguntar" : "Não vai perguntar?"}
      </summary>
      <form onSubmit={submitWith(formAction)} className="mt-2 flex flex-wrap items-end gap-2">
        {leadIds.map((id) => (
          <input key={id} type="hidden" name="lead" value={id} />
        ))}
        <div className="flex min-w-56 flex-1 flex-col gap-1.5">
          <label htmlFor={`${idPrefix}-motivo`} className="text-sm">
            Motivo (opcional)
          </label>
          <input
            id={`${idPrefix}-motivo`}
            name="nota"
            maxLength={500}
            placeholder="Ex.: clique de teste"
            className={textareaClass}
          />
        </div>
        <Button type="submit" variant="outline" disabled={pending} className="h-10 rounded-xl px-4">
          Dispensar sem perguntar
        </Button>
        <div className="basis-full">
          <FormMessage state={state} />
        </div>
      </form>
    </details>
  );
}
