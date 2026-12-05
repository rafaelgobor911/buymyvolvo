import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { GUIDES } from "@/content/guides";
import { GUIDE_ROOT, guideFacts, guidePath, guideTitle, reviewedGuides } from "@/lib/guides/guide";

const anyReviewed = reviewedGuides().length > 0;

export const metadata: Metadata = {
  title: "Guias de Volvo usado",
  description:
    "Guias para comprar um Volvo usado: gerações, motores e versões vendidos no Brasil e o que conferir antes de fechar negócio.",
  alternates: { canonical: GUIDE_ROOT },
  robots: anyReviewed ? undefined : { index: false, follow: true },
};

export default function GuidesPage() {
  // Before any review, the list shows the drafts (for the owner); then only reviewed guides.
  const guides = anyReviewed ? reviewedGuides() : GUIDES;
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-12">
      <header className="flex max-w-3xl flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Guias de Volvo usado
        </h1>
        <p className="text-lg text-pretty text-muted-foreground">
          O que muda entre as gerações, os motores e as versões vendidos no Brasil e o que conferir
          antes de comprar.
        </p>
      </header>
      <ul className="grid gap-4 sm:grid-cols-2">
        {guides.map((guide) => {
          const facts = guideFacts(guide);
          return (
            <li key={guide.slug}>
              <Link
                href={guidePath(guide)}
                className="group flex h-full flex-col gap-3 rounded-2xl border border-border p-5 transition-colors hover:border-primary/40 hover:bg-accent sm:p-6"
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="text-lg font-semibold tracking-tight">{guideTitle(guide)}</span>
                  <ArrowRight
                    className="size-5 shrink-0 text-primary transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </span>
                <span className="text-sm text-muted-foreground">
                  {facts.body} · anos-modelo {facts.years} ·{" "}
                  {facts.generations.length === 1
                    ? "1 geração"
                    : `${facts.generations.length} gerações`}
                </span>
                {!guide.reviewed && (
                  <span className="self-start rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium">
                    Rascunho em revisão
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
