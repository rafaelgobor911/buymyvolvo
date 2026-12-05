"use client";

import { BellRing, MailCheck } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useId } from "react";

import { subscribeAlertAction } from "@/app/alertas/actions";
import { FormMessage } from "@/components/admin/form-bits";
import { CHOICE_BOX, CHOICE_ROW, PUBLIC_FIELDS } from "@/components/public-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AlertParams, AlertSource } from "@/lib/alerts/filters";
import { IDLE } from "@/lib/form-state";
import { cn } from "@/lib/utils";

/**
 * "Avise-me quando entrar": e-mail + consent for the search on screen. The
 * search goes as explicit parameters and the server keeps only valid filters.
 * Nothing is sent until the buyer confirms by the link in the e-mail.
 */
export function AlertForm({
  params,
  label,
  source,
  heading = "Avise-me quando entrar",
  intro = "Receba por e-mail os anúncios novos que combinam com esta busca, logo que entrarem no site.",
  headingLevel = 2,
  className,
}: {
  params: AlertParams;
  label: string;
  source: AlertSource;
  heading?: string;
  intro?: string;
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(subscribeAlertAction, IDLE);
  const id = useId();
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const emailError = state.status === "error" ? state.errors?.email : undefined;
  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  };

  return (
    <section
      aria-labelledby={`${id}-titulo`}
      className={cn("flex flex-col gap-4 rounded-2xl bg-accent p-5 sm:p-6", className)}
    >
      <div className="flex items-start gap-3">
        <BellRing className="mt-1 size-5 shrink-0 text-primary" aria-hidden />
        <div className="flex flex-col gap-1">
          <Heading id={`${id}-titulo`} className="text-lg font-semibold tracking-tight">
            {heading}
          </Heading>
          <p className="text-sm text-accent-foreground">{intro}</p>
        </div>
      </div>
      <p className="text-sm">
        <span className="text-accent-foreground">Alerta: </span>
        <strong className="font-medium">{label}</strong>
      </p>

      {state.status === "saved" ? (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-card p-4 text-sm">
          <MailCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <span>{state.message}</span>
        </p>
      ) : (
        <form onSubmit={onSubmit} className={cn("flex flex-col gap-3", PUBLIC_FIELDS)}>
          <input type="hidden" name="filtros" value={JSON.stringify(params)} />
          <input type="hidden" name="origem" value={source} />
          {/* Honeypot: hidden from people, filled by bots. */}
          <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label htmlFor={`${id}-site`}>Site</label>
            <input id={`${id}-site`} name="website" tabIndex={-1} autoComplete="off" />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-email`} className="text-sm font-medium">
              Seu e-mail
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id={`${id}-email`}
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                maxLength={254}
                aria-invalid={emailError ? true : undefined}
                aria-describedby={emailError ? `${id}-email-erro` : undefined}
                className="sm:flex-1"
              />
              <Button type="submit" disabled={pending} className="h-11 rounded-xl px-5 text-base">
                {pending ? "Enviando…" : "Criar alerta"}
              </Button>
            </div>
            {emailError && (
              <p id={`${id}-email-erro`} className="text-xs font-medium text-destructive">
                {emailError}
              </p>
            )}
          </div>

          <label className={cn(CHOICE_ROW, "items-start py-1")}>
            <input type="checkbox" name="aceite" required className={cn(CHOICE_BOX, "mt-0.5")} />
            <span className="text-pretty">
              Quero receber por e-mail os anúncios novos desta busca e posso cancelar quando quiser.{" "}
              <Link
                href="/privacidade#alertas"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Como usamos seu e-mail
              </Link>
            </span>
          </label>
          {state.status === "error" && !emailError && <FormMessage state={state} />}
        </form>
      )}
    </section>
  );
}
