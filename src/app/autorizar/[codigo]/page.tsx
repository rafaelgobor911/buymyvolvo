import type { Metadata } from "next";
import Link from "next/link";

import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Convite encerrado",
  robots: { index: false, follow: false },
};

/**
 * Invitations of the intermediated model (Phase 8a) ended with the move to
 * direct contact (Phase 14): an old link lands here instead of a dead end.
 */
export default function AuthorizePage() {
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-2xl flex-col gap-4 px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight text-balance">
        Este convite não vale mais
      </h1>
      <p className="text-pretty text-muted-foreground">
        O {site.name} mudou: agora os anúncios mostram o contato do próprio vendedor, e o comprador
        fala direto com você. Não é preciso autorizar nada nem pagar comissão.
      </p>
      <p className="text-pretty text-muted-foreground">
        Quer anunciar outro Volvo? Use o{" "}
        <Link
          href="/anunciar"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          formulário Anuncie seu Volvo
        </Link>
        . Encontrou um anúncio seu no site e quer tirá-lo do ar? Abra o anúncio e use “Remover”.
      </p>
    </div>
  );
}
