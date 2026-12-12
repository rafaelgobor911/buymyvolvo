import { site } from "@/lib/site";

/**
 * "Como funciona" of the public form, in plain words (Phase 14: direct
 * contact, free for now). The full text is in the Termos do Anunciante.
 */
export function SellerConditions() {
  return (
    <ul className="flex list-disc flex-col gap-2 pl-5 text-pretty">
      <li>
        <strong>Anunciar é gratuito</strong> e não há comissão.
      </li>
      <li>
        <strong>Sem exclusividade:</strong> continue anunciando e vendendo por onde quiser.
      </li>
      <li>
        Os interessados falam direto com você pelo WhatsApp que você informar, com uma mensagem
        dizendo que viram o carro no {site.name}. A negociação é toda sua.
      </li>
      <li>
        Usamos as fotos que você enviar aqui; podemos recortá-las para tirar marcas, contatos e
        placas.
      </li>
      <li>
        Depois de um contato pelo site, podemos falar com você para saber se deu negócio. Seus dados
        servem só para isso e para o anúncio.
      </li>
      <li>Você pode tirar o anúncio do ar quando quiser.</li>
    </ul>
  );
}
