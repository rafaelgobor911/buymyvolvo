import { ChevronDown } from "lucide-react";
import Link from "next/link";

import { RECALLS_SINCE, VOLVO_RECALLS_URL } from "@/content/recalls";
import { guidePath, reviewedGuideFor } from "@/lib/guides/guide";
import { countPt, type ListingRecalls } from "@/lib/recalls/recalls";

const LINK = "font-medium text-primary underline-offset-4 hover:underline";

function VolvoLink() {
  return (
    <a href={VOLVO_RECALLS_URL} className={LINK} target="_blank" rel="noopener">
      página de recalls da Volvo
    </a>
  );
}

/**
 * The Volvo recall campaigns that may cover this car (same model and model year; engine and
 * fuel when the listing names them), from the notices summarized in content/recalls.ts. Says
 * that a campaign covers only the chassis it lists, and how to check this car.
 */
export function ListingRecallsSection({
  recalls,
  modelId,
  modelName,
  yearModel,
}: {
  recalls: ListingRecalls;
  modelId: string;
  modelName: string;
  yearModel: number;
}) {
  const car = `${modelName} ${yearModel}`;
  const { items, fewUnits, otherEngines } = recalls;
  const guide = reviewedGuideFor(modelId);

  return (
    <section aria-labelledby="recalls" className="flex flex-col gap-3">
      <h2 id="recalls" className="text-xl font-semibold tracking-tight">
        Recalls do {car}
      </h2>

      {items.length > 0 ? (
        <>
          <div className="flex flex-col gap-2 text-pretty text-muted-foreground">
            <p>
              Desde {RECALLS_SINCE}, a Volvo convocou o {modelName}{" "}
              <span className="whitespace-nowrap">ano-modelo {yearModel}</span> em{" "}
              {countPt(items.length, true)} {items.length === 1 ? "campanha" : "campanhas"} de
              recall. Cada campanha vale só para os chassis listados no comunicado: este carro pode
              não estar entre eles, ou já ter sido reparado.
            </p>
            <p>
              O reparo é gratuito e o recall acompanha o carro. Antes de fechar, peça na conversa o
              número do chassi e consulte na <VolvoLink />, ou peça o comprovante do reparo.
            </p>
          </div>
          <ul className="flex flex-col border-b border-border">
            {items.map((r) => (
              <li key={r.number} className="border-t border-border">
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer list-none items-start gap-3 py-3 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="font-medium text-balance">{r.part}</span>
                      <span className="text-sm text-muted-foreground">
                        Comunicado nº {r.number}
                        {r.only && ` · só ${r.only}`}
                      </span>
                    </span>
                    <ChevronDown
                      className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                      aria-hidden
                    />
                  </summary>
                  <div className="flex flex-col gap-1.5 pb-4">
                    <p className="text-pretty">{r.problem}</p>
                    <p className="text-sm text-pretty text-muted-foreground">
                      <span className="font-medium text-foreground">Reparo:</span> {r.repair}
                    </p>
                    {r.meanwhile && (
                      <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-pretty">
                        <span className="font-medium">Até o reparo:</span> {r.meanwhile}
                      </p>
                    )}
                    {r.start && (
                      <p className="text-sm text-muted-foreground">
                        {r.start[0]!.toUpperCase()}
                        {r.start.slice(1)}.
                      </p>
                    )}
                  </div>
                </details>
              </li>
            ))}
          </ul>
          {fewUnits && (
            <p className="text-sm text-pretty text-muted-foreground">
              {fewUnits} A consulta pelo chassi diz se o carro foi convocado.
            </p>
          )}
        </>
      ) : (
        <p className="text-pretty text-muted-foreground">
          {fewUnits
            ? `${fewUnits} `
            : otherEngines > 0
              ? `Os comunicados de recall da Volvo desde ${RECALLS_SINCE} que incluem o ${car} são de outras motorizações. `
              : `Nenhum comunicado de recall da Volvo desde ${RECALLS_SINCE} inclui o ${car}. `}
          Para ter certeza, peça na conversa o número do chassi e consulte na <VolvoLink />, que
          mostra também os recalls mais antigos.
        </p>
      )}

      {guide && (
        <p className="text-sm text-pretty text-muted-foreground">
          Os recalls de todos os anos do {guide.name} estão no{" "}
          <Link href={`${guidePath(guide)}#recalls`} className={LINK}>
            guia do {guide.name}
          </Link>
          .
        </p>
      )}
    </section>
  );
}
