import { BellRing, CheckCircle2, CircleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import {
  cancelAlertFormAction,
  cancelAllAlertsFormAction,
  confirmAlertFormAction,
  renewAlertFormAction,
} from "@/app/alertas/actions";
import { SubmitButton } from "@/components/submit-button";
import { Skeleton } from "@/components/ui/skeleton";
import { type AlertRow, alertsOfSameEmail } from "@/lib/alerts/data";
import {
  ALERT_CONFIRM_HOURS,
  ALERT_RENEWAL_NOTICE_DAYS,
  ALERT_VALID_MONTHS,
  alertLabel,
  alertSearchPath,
  maskEmail,
} from "@/lib/alerts/filters";
import { alertKey } from "@/lib/alerts/server";
import { alertIdFromCode } from "@/lib/alerts/token";
import { db } from "@/lib/db/client";

// The address works as a credential: never indexed, never sent as a referrer.
export const metadata: Metadata = {
  title: "Seus alertas de busca",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const DONE: Record<string, { ok: boolean; text: string }> = {
  confirmado: {
    ok: true,
    text: "Alerta confirmado. Avisamos por e-mail assim que entrar um Volvo que combine com a busca.",
  },
  renovado: { ok: true, text: `Pronto: o alerta vale por mais ${ALERT_VALID_MONTHS} meses.` },
  cancelado: {
    ok: true,
    text: "Alerta cancelado. Se era o último alerta deste e-mail, o e-mail também foi apagado.",
  },
  todos: {
    ok: true,
    text: "Todos os alertas deste e-mail foram cancelados e o e-mail foi apagado.",
  },
  "link-vencido": {
    ok: false,
    text: `O link de confirmação venceu (vale ${ALERT_CONFIRM_HOURS} horas). Crie o alerta de novo na busca.`,
  },
  inexistente: { ok: false, text: "Este alerta não existe mais." },
};

const dateBr = (d: Date) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(d);

export default function AlertPage(props: PageProps<"/alertas/[codigo]">) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Alertas de busca</h1>
      <Suspense
        fallback={
          <div className="min-h-svh">
            <Skeleton className="h-64 rounded-2xl" />
          </div>
        }
      >
        <AlertView params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function AlertView({
  params,
  searchParams,
}: {
  params: Promise<{ codigo: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const [{ codigo }, query] = await Promise.all([params, searchParams]);
  const now = new Date();
  const id = alertIdFromCode(alertKey(), codigo);
  const alerts = id ? await alertsOfSameEmail(db(), id) : [];
  const current = alerts.find((a) => a.id === id);
  const done = typeof query.feito === "string" ? DONE[query.feito] : undefined;

  return (
    <div className="flex flex-col gap-6">
      {done && <Notice ok={done.ok}>{done.text}</Notice>}

      {!current ? (
        !done && (
          <p className="text-muted-foreground">
            Este link não vale mais: o alerta foi cancelado ou venceu, ou o link chegou incompleto.{" "}
            <Link href="/busca" className="font-medium text-primary hover:underline">
              Criar um alerta na busca
            </Link>
          </p>
        )
      ) : (
        <>
          {!current.confirmed_at && !done && <PendingBox alert={current} code={codigo} now={now} />}
          {current.confirmed_at && query.cancelar === "1" && !done && (
            <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
              <h2 className="text-lg font-semibold tracking-tight">Cancelar este alerta?</h2>
              <p className="font-medium">{alertLabel(current.filters)}</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <form action={cancelAlertFormAction}>
                  <input type="hidden" name="codigo" value={codigo} />
                  <SubmitButton
                    variant="destructive"
                    pendingLabel="Cancelando…"
                    className="h-11 w-full rounded-xl px-5 text-base sm:w-auto"
                  >
                    Cancelar alerta
                  </SubmitButton>
                </form>
                <Link
                  href={`/alertas/${codigo}`}
                  className="inline-flex h-11 items-center justify-center rounded-xl px-5 text-sm font-medium text-primary hover:bg-muted"
                >
                  Manter o alerta
                </Link>
              </div>
            </section>
          )}

          <section aria-labelledby="seus-alertas" className="flex flex-col gap-3">
            <h2 id="seus-alertas" className="text-lg font-semibold tracking-tight">
              Alertas de {maskEmail(current.email)}
            </h2>
            <ul className="flex flex-col gap-3">
              {alerts.map((alert) => (
                <AlertItem key={alert.id} alert={alert} code={codigo} now={now} />
              ))}
            </ul>
          </section>

          <div className="flex flex-col gap-3 border-t border-border pt-6 text-sm text-muted-foreground">
            <p className="text-pretty">
              Seu e-mail é usado só para estes alertas. Cancelado ou vencido, o alerta é apagado;
              sem nenhum alerta, o e-mail também.{" "}
              <Link
                href="/privacidade#alertas"
                className="font-medium text-primary hover:underline"
              >
                Política de Privacidade
              </Link>
            </p>
            {alerts.length > 1 && (
              <form action={cancelAllAlertsFormAction}>
                <input type="hidden" name="codigo" value={codigo} />
                <SubmitButton
                  variant="ghost"
                  pendingLabel="Cancelando…"
                  className="-mx-3 h-11 px-3 text-sm text-destructive hover:text-destructive"
                >
                  Cancelar todos os alertas deste e-mail
                </SubmitButton>
              </form>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Notice({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  const Icon = ok ? CheckCircle2 : CircleAlert;
  return (
    <p role="status" className="flex items-start gap-2 rounded-xl bg-secondary p-4">
      <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

function PendingBox({ alert, code, now }: { alert: AlertRow; code: string; now: Date }) {
  const lapsed = now.getTime() - alert.created_at.getTime() > ALERT_CONFIRM_HOURS * 3_600_000;
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-accent p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <BellRing className="mt-1 size-5 shrink-0 text-primary" aria-hidden />
        <h2 className="text-lg font-semibold tracking-tight">
          {lapsed ? "O link de confirmação venceu" : "Falta confirmar o alerta"}
        </h2>
      </div>
      <p className="font-medium">{alertLabel(alert.filters)}</p>
      {lapsed ? (
        <p className="text-sm text-accent-foreground">
          A confirmação vale {ALERT_CONFIRM_HOURS} horas.{" "}
          <Link
            href={alertSearchPath(alert.filters)}
            className="font-medium text-primary hover:underline"
          >
            Crie o alerta de novo na busca
          </Link>
          .
        </p>
      ) : (
        <>
          <p className="text-sm text-accent-foreground">
            Confirme para começar a receber os anúncios novos desta busca por e-mail.
          </p>
          <form action={confirmAlertFormAction}>
            <input type="hidden" name="codigo" value={code} />
            <SubmitButton
              pendingLabel="Confirmando…"
              className="h-12 w-full rounded-xl px-6 text-base sm:w-auto"
            >
              Confirmar alerta
            </SubmitButton>
          </form>
        </>
      )}
    </section>
  );
}

function AlertItem({ alert, code, now }: { alert: AlertRow; code: string; now: Date }) {
  const active = !!alert.confirmed_at && !!alert.expires_at && alert.expires_at > now;
  const nearEnd =
    active && alert.expires_at!.getTime() - now.getTime() < ALERT_RENEWAL_NOTICE_DAYS * 86_400_000;
  const status = active
    ? `Ativo até ${dateBr(alert.expires_at!)}`
    : alert.confirmed_at
      ? "Vencido"
      : "Aguardando confirmação";
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-col gap-1">
        <p className="font-medium">{alertLabel(alert.filters)}</p>
        <p className="text-sm text-muted-foreground">
          {status}
          {alert.last_sent_at && ` · último aviso em ${dateBr(alert.last_sent_at)}`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Link
          href={alertSearchPath(alert.filters)}
          className="-my-3 py-3 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Ver na busca
        </Link>
        {nearEnd && (
          <form action={renewAlertFormAction}>
            <input type="hidden" name="codigo" value={code} />
            <input type="hidden" name="alvo" value={alert.id} />
            <SubmitButton pendingLabel="Renovando…" className="h-11 rounded-xl px-4 text-sm sm:h-9">
              Manter por mais {ALERT_VALID_MONTHS} meses
            </SubmitButton>
          </form>
        )}
        <form action={cancelAlertFormAction}>
          <input type="hidden" name="codigo" value={code} />
          <input type="hidden" name="alvo" value={alert.id} />
          <SubmitButton
            variant="ghost"
            pendingLabel="Cancelando…"
            className="-mx-3 h-11 px-3 text-sm text-destructive hover:text-destructive sm:h-9"
          >
            Cancelar
          </SubmitButton>
        </form>
      </div>
    </li>
  );
}
