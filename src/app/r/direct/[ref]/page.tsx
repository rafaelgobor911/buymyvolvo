import { ArrowLeft, ExternalLink, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { CopyButton } from "@/components/copy-button";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/db/client";
import { instagramContact } from "@/lib/leads/record";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Falar com o vendedor no Instagram",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * Instagram does not take a pre-filled message: after the click on a listing
 * without phone, the buyer copies the message (with the reference code) here
 * and opens the seller's Direct.
 */
export default function InstagramContactPage(props: PageProps<"/r/direct/[ref]">) {
  return (
    <Suspense fallback={<ContactSkeleton />}>
      <ContactView params={props.params} />
    </Suspense>
  );
}

async function ContactView({ params }: { params: Promise<{ ref: string }> }) {
  await connection();
  const { ref } = await params;
  const contact = await instagramContact(db(), decodeURIComponent(ref), {
    name: site.name,
    url: site.url,
  });
  if (!contact) notFound();
  const target = contact.username ? `@${contact.username}` : "o vendedor";

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          Fale com {target} no Instagram
        </h1>
        <p className="text-pretty text-muted-foreground">
          Este anúncio do {contact.title} não tem WhatsApp. Copie a mensagem abaixo e cole na
          conversa: ela diz ao vendedor que você viu o carro no {site.name}.
        </p>
      </div>

      <figure className="flex flex-col gap-3">
        <blockquote className="flex gap-3 rounded-2xl rounded-tl-sm border border-border bg-card p-4 text-pretty">
          <MessageCircle className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <p>{contact.message}</p>
        </blockquote>
        <figcaption className="text-sm text-muted-foreground">
          Código do contato:{" "}
          <strong className="font-medium text-foreground">{contact.refCode}</strong>
        </figcaption>
      </figure>

      <div className="flex flex-col gap-3 sm:flex-row">
        <CopyButton text={contact.message} label="Copiar a mensagem" />
        <a
          href={contact.url}
          target="_blank"
          rel="noopener nofollow"
          className={cn(buttonVariants(), "h-11 rounded-xl px-4")}
        >
          {contact.username ? "Abrir o Direct" : "Abrir o post"}
          <ExternalLink aria-hidden />
        </a>
      </div>

      <p className="text-sm text-pretty text-muted-foreground">
        A conversa é direta com o vendedor: o {site.name} não participa da negociação. Não guardamos
        nenhum dado seu neste clique.
      </p>

      <Link
        href={`/anuncio/${contact.slug}`}
        className="-my-3 inline-flex items-center gap-1 self-start py-3 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Voltar ao anúncio
      </Link>
    </div>
  );
}

function ContactSkeleton() {
  return (
    <div
      className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-4 px-4 py-10 sm:px-6"
      aria-busy="true"
    >
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-5 w-full" />
      <Skeleton className="h-28 rounded-2xl" />
    </div>
  );
}
