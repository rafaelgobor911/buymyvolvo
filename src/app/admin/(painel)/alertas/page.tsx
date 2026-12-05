import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { AdminSkeleton, PageTitle } from "@/components/admin/bits";
import { DeleteAlertsForm } from "@/components/admin/ops-forms";
import { requireAdmin } from "@/lib/admin/auth";
import { alertDemand } from "@/lib/alerts/data";
import { alertsAvailable } from "@/lib/alerts/server";
import { db } from "@/lib/db/client";
import { formatInteger } from "@/lib/listings/format";
import { UFS } from "@/lib/search/places";

export const metadata: Metadata = { title: "Alertas" };

export default function AlertsAdminPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AlertsAdminView />
    </Suspense>
  );
}

/** What buyers are waiting for (counts only: the admin never sees the addresses). */
async function AlertsAdminView() {
  await connection();
  await requireAdmin();
  const demand = await alertDemand(db(), new Date());
  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Alertas de busca" />
      <p className="max-w-3xl text-sm text-muted-foreground">
        Compradores que pediram aviso por e-mail quando entrar um carro. Os números mostram a
        procura por modelo e estado, bom argumento para convidar lojas. Os e-mails ficam só no
        banco, para os alertas, e não aparecem aqui.
      </p>
      {!alertsAvailable() && (
        <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-foreground">
          Os alertas estão desligados: falta configurar RESEND_API_KEY e EMAIL_FROM na Vercel (veja
          o RUNBOOK). Sem isso, o botão “Avise-me” não aparece no site.
        </p>
      )}

      <dl className="grid gap-3 sm:grid-cols-3">
        <Stat label="Alertas ativos" value={demand.active} />
        <Stat label="Compradores (e-mails)" value={demand.emails} />
        <Stat label="Aguardando confirmação" value={demand.pending} />
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        <Breakdown
          title="Por modelo"
          rows={demand.byModel.map((r) => ({ label: r.label, count: r.count }))}
        />
        <Breakdown
          title="Por estado"
          rows={demand.byUf.map((r) => ({
            label: r.uf in UFS ? `${UFS[r.uf as keyof typeof UFS]} (${r.uf})` : r.uf,
            count: r.count,
          }))}
        />
      </div>

      <section
        aria-labelledby="apagar"
        className="flex flex-col gap-3 rounded-xl border border-border p-4"
      >
        <h2 id="apagar" className="font-semibold">
          Apagar a pedido (LGPD)
        </h2>
        <p className="text-sm text-muted-foreground">
          Quem pedir pode cancelar sozinho pelo link de qualquer e-mail de alerta. Se pedir para
          nós, informe o e-mail: todos os alertas dele são apagados, e o registro guarda só a
          quantidade.
        </p>
        <DeleteAlertsForm />
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{formatInteger(value)}</dd>
    </div>
  );
}

function Breakdown({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ label: string; count: number }>;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum alerta ativo ainda.</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border text-sm">
          {rows.map((r) => (
            <li key={r.label} className="flex items-center justify-between gap-3 px-4 py-2">
              <span>{r.label}</span>
              <span className="font-medium tabular-nums">{formatInteger(r.count)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
