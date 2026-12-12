/**
 * Termos do Anunciante. RASCUNHO para revisão por advogado (regra 8 do
 * CLAUDE.md): valores comerciais ficam "[a definir]" até a decisão do dono do
 * produto. Mudou o texto? Crie uma versão nova: os aceites guardam a versão.
 *
 * Versão de 11/12/2026: contato direto (Fase 14), gratuito nesta fase. O
 * vendedor aceita estes termos no formulário "Anuncie seu Volvo" ou ao
 * reivindicar o anúncio. A versão anterior (2026-11-19-rascunho) descrevia o
 * modelo intermediado da Fase 8a.
 */
export const SELLER_TERMS_VERSION = "2026-12-11-rascunho";

export const SELLER_TERMS = {
  title: "Termos do Anunciante",
  draftNotice:
    "Rascunho para revisão jurídica. Este texto ainda não foi revisado por advogado e pode mudar.",
  sections: [
    {
      heading: "1. O que é o serviço",
      paragraphs: [
        "O [NOME_DO_SITE] reúne anúncios de Volvo seminovos e usados. Os interessados falam direto com o vendedor, pelo WhatsApp ou pelo Instagram do anúncio, com uma mensagem dizendo que viram o carro no [NOME_DO_SITE].",
        "O [NOME_DO_SITE] não é dono dos veículos, não vende os carros, não participa da negociação, não recebe o pagamento do carro e não garante o negócio. Preço final, condições, documentação, vistoria e entrega são combinados entre comprador e vendedor.",
      ],
    },
    {
      heading: "2. Cadastro do anúncio",
      paragraphs: [
        "Ao cadastrar um anúncio, você declara ser o anunciante ou ter poderes para representá-lo e que as informações do anúncio são verdadeiras. O anúncio vai ao ar depois de uma conferência dos dados.",
        "Para cadastrar, você informa o seu CPF (no caso de loja, o CPF do responsável e, se quiser, o CNPJ da loja), usado só para identificar quem anuncia.",
        "Não há exclusividade: você pode continuar anunciando e vendendo o carro por outros meios.",
        "O [NOME_DO_SITE] também mostra anúncios publicados em posts públicos do Instagram, com o crédito ao perfil que publicou. O dono do anúncio pode retirá-lo ou reivindicá-lo a qualquer momento, pelos links da página do anúncio.",
      ],
    },
    {
      heading: "3. Preço do serviço",
      paragraphs: [
        "Anunciar no [NOME_DO_SITE] é gratuito nesta fase, sem comissão sobre a venda.",
        "Se o [NOME_DO_SITE] passar a cobrar (por anúncio ou por venda), as condições e os valores serão informados antes e só valerão para você depois de um novo aceite.",
      ],
    },
    {
      heading: "4. Como o anúncio aparece",
      paragraphs: [
        "O anúncio mostra os dados do carro, um resumo escrito pelo [NOME_DO_SITE] ou a descrição que você escrever, as fotos do item 5 e, nos anúncios vindos do Instagram, o perfil que publicou o post.",
        "O seu WhatsApp não aparece na página: ele é aberto, com a mensagem pronta, quando um interessado clica para falar com o vendedor. O seu nome, CPF, CNPJ e e-mail não aparecem no site.",
        "Podemos corrigir dados do anúncio para deixá-los coerentes com o que você informou, e recusar ou retirar anúncios com indício de fraude.",
      ],
    },
    {
      heading: "5. Fotos",
      paragraphs: [
        "Você autoriza o [NOME_DO_SITE] a exibir no site as fotos que nos enviar, enquanto o anúncio estiver no ar. As fotos podem ser recortadas para retirar marcas, contatos e placas.",
        "Você declara ter os direitos sobre as fotos. A licença é gratuita, não exclusiva e vale só para a divulgação deste anúncio.",
        "Nos anúncios vindos do Instagram, as fotos aparecem pela incorporação oficial do Instagram: são exibidas pelo próprio Instagram, com o crédito ao perfil, e não são copiadas para o [NOME_DO_SITE].",
      ],
    },
    {
      heading: "6. Dados pessoais (LGPD)",
      paragraphs: [
        "Guardamos o seu nome, WhatsApp, CPF, CNPJ e e-mail (os dois últimos se informados) para identificar quem anuncia, levar os interessados até você e, depois de um contato pelo site, perguntar se deu negócio. Esses dados não são usados para outra finalidade e não são vendidos.",
        "Dos compradores, o [NOME_DO_SITE] não recebe a conversa nem os dados de contato: só registra que houve um clique, sem dado pessoal.",
        "Pedidos sobre seus dados podem ser feitos pelos canais indicados na Política de Privacidade.",
      ],
    },
    {
      heading: "7. Remoção",
      paragraphs: [
        'Você pode retirar o anúncio a qualquer momento, pelo link "Remover" da página do anúncio.',
      ],
    },
    {
      heading: "8. Conta do vendedor",
      paragraphs: [
        "Você pode entrar no site para acompanhar visitas e contatos, editar o anúncio e enviar fotos. A posse de um anúncio é confirmada pela nossa equipe (por exemplo, com um código enviado pelo Instagram que publicou o anúncio); podemos recusar ou desfazer uma reivindicação se a confirmação não for possível ou se houver indício de fraude.",
      ],
    },
    {
      heading: "9. Alterações e foro",
      paragraphs: [
        "Estes termos podem mudar; uma versão nova pede um novo aceite. Foro: [a definir].",
      ],
    },
  ],
} as const;
