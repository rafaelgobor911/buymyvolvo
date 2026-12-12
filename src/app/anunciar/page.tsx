import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { PublicListingForm } from "@/components/public-listing-form";
import { SellerConditions } from "@/components/seller-conditions";
import { Skeleton } from "@/components/ui/skeleton";
import { photoStorageKind } from "@/lib/photos/storage";
import { site } from "@/lib/site";
import { publicFormOptions } from "@/lib/submissions/form";

export const metadata: Metadata = {
  title: "Anuncie seu Volvo",
  description:
    "Cadastre seu Volvo seminovo ou usado de graça: quem procura Volvo encontra o seu carro e fala direto com você pelo WhatsApp. Sem comissão e sem exclusividade.",
  alternates: { canonical: "/anunciar" },
};

export default function SellPage() {
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-8 px-4 py-12 sm:px-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Anuncie seu Volvo
        </h1>
        <p className="text-lg text-pretty text-muted-foreground">
          O {site.name} mostra o seu carro para quem procura Volvo, e os interessados falam direto
          com você pelo WhatsApp.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[60rem] rounded-xl" />}>
        <SellView />
      </Suspense>
    </div>
  );
}

async function SellView() {
  await connection();
  return (
    <>
      <section aria-labelledby="como-funciona" className="flex flex-col gap-3">
        <h2 id="como-funciona" className="text-xl font-semibold">
          Como funciona
        </h2>
        <SellerConditions />
        <p className="text-sm text-muted-foreground">
          Depois do envio, conferimos os dados (às vezes com uma mensagem no WhatsApp) e publicamos
          o anúncio. Condições completas nos{" "}
          <Link
            href="/termos-do-anunciante"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Termos do Anunciante
          </Link>
          .
        </p>
      </section>
      <PublicListingForm
        options={publicFormOptions()}
        photosEnabled={photoStorageKind() !== null}
      />
    </>
  );
}
