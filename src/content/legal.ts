/**
 * Termos de Uso e Política de Privacidade. RASCUNHOS para revisão por
 * advogado (regra 8 do CLAUDE.md): controlador, encarregado, prazos e foro
 * ficam "[a definir]". O texto descreve o que o sistema faz hoje; mudou o
 * tratamento de dados, mude aqui também (e a versão).
 *
 * "[NOME_DO_SITE]" vira o nome configurado do site na hora de exibir.
 */
export interface LegalDocument {
  title: string;
  version: string;
  draftNotice: string;
  /** `id` is the anchor of a section that other pages link to (/privacidade#alertas). */
  sections: ReadonlyArray<{ id?: string; heading: string; paragraphs: readonly string[] }>;
}

const DRAFT_NOTICE =
  "Rascunho para revisão jurídica. Este texto ainda não foi revisado por advogado e pode mudar antes do lançamento.";

export const TERMS_OF_USE: LegalDocument = {
  title: "Termos de Uso",
  version: "2026-12-11-rascunho",
  draftNotice: DRAFT_NOTICE,
  sections: [
    {
      heading: "1. O que é o [NOME_DO_SITE]",
      paragraphs: [
        "O [NOME_DO_SITE] reúne anúncios de Volvo seminovos e usados no Brasil, de lojas e particulares. Os anúncios vêm de posts públicos do Instagram (lidos somente pela API oficial da Meta), com o crédito ao perfil que publicou, ou do cadastro feito pelo próprio vendedor no site.",
        "Os anúncios são de terceiros: o [NOME_DO_SITE] divulga, mas não é dono dos veículos, não vende os carros, não participa da negociação e não recebe pagamento pelo carro. A compra é feita diretamente com o vendedor. O serviço é gratuito para o comprador.",
      ],
    },
    {
      heading: "2. Informações dos anúncios",
      paragraphs: [
        "Os dados de cada anúncio (modelo, versão, ano, quilometragem, preço, cidade) vêm do anúncio do vendedor. Organizamos esses dados e escrevemos um resumo, que pode conter erros. Confirme as informações com o vendedor antes de fechar negócio.",
        "Um anúncio pode já ter sido vendido ou alterado sem que o site saiba. Os preços mostrados são os pedidos pelos anunciantes, não uma avaliação do carro nem uma tabela de referência.",
      ],
    },
    {
      heading: "3. Contato com o vendedor",
      paragraphs: [
        "O botão de contato abre o WhatsApp do vendedor com uma mensagem pronta, que diz que você viu o carro no [NOME_DO_SITE] e traz um código de referência. Você pode editar a mensagem antes de enviar. Quando o anúncio não tem WhatsApp, mostramos a mensagem para você copiar e enviar pelo Instagram do vendedor.",
        "A conversa é só entre você e o vendedor: o [NOME_DO_SITE] não participa dela nem recebe o que é dito ali.",
      ],
    },
    {
      heading: "4. Cuidados na compra",
      paragraphs: [
        "Nunca pague sinal ou qualquer valor antes de ver o carro e conferir a documentação. Desconfie de preços muito abaixo do mercado, faça vistoria cautelar e uma avaliação mecânica independente, e confirme que quem vende é o dono do veículo ou está autorizado por ele.",
        "O [NOME_DO_SITE] nunca pede pagamento pelo carro nem fala em nome do vendedor.",
      ],
    },
    {
      heading: "5. Uso permitido",
      paragraphs: [
        "Não é permitido copiar o conteúdo do site de forma automatizada, usar o site para enviar mensagens em massa, publicar informações falsas ou pedir a remoção de anúncios que não são seus.",
      ],
    },
    {
      heading: "6. Marcas e conteúdo de terceiros",
      paragraphs: [
        "Volvo e os nomes dos modelos são marcas da Volvo Car Corporation, usadas aqui apenas para descrever os veículos anunciados. O [NOME_DO_SITE] não é afiliado à Volvo Car Corporation nem à rede de concessionárias.",
        "Fotos e textos dos anúncios pertencem aos vendedores. As fotos enviadas pelo vendedor são exibidas com a autorização dele; as dos anúncios vindos do Instagram aparecem pela incorporação oficial do Instagram, exibidas pelo próprio Instagram, com o crédito ao perfil, sem cópia para o [NOME_DO_SITE]. Nunca mostramos a legenda completa, só um resumo com palavras nossas.",
      ],
    },
    {
      heading: "7. Este anúncio é seu?",
      paragraphs: [
        "Toda página de anúncio tem as opções Remover e Reivindicar. A remoção tira o anúncio do ar na hora e é confirmada pela nossa equipe em até 48 horas. A reivindicação permite editar o anúncio, enviar fotos e acompanhar os contatos, conforme os Termos do Anunciante.",
      ],
    },
    {
      heading: "8. Responsabilidade",
      paragraphs: ["[Cláusulas de limitação de responsabilidade a definir com o advogado.]"],
    },
    {
      heading: "9. Alterações, contato e foro",
      paragraphs: [
        "Estes termos podem mudar; a data da versão fica no topo da página. Contato: [e-mail a definir]. Foro: [a definir].",
      ],
    },
  ],
};

export const PRIVACY_POLICY: LegalDocument = {
  title: "Política de Privacidade",
  version: "2026-12-23-rascunho",
  draftNotice: DRAFT_NOTICE,
  sections: [
    {
      heading: "1. Quem trata os dados",
      paragraphs: [
        "Controlador: [razão social e CNPJ a definir]. Encarregado pelo tratamento de dados pessoais (DPO): [nome e e-mail a definir]. Pedidos sobre os seus dados podem ser feitos por esse contato.",
      ],
    },
    {
      heading: "2. Visitantes e compradores",
      paragraphs: [
        "Você não precisa de conta para buscar ou entrar em contato. Quando você clica no botão de contato de um anúncio, registramos o anúncio, a data, o canal (WhatsApp ou Instagram), a página de origem e os parâmetros de campanha do link (UTM), com um código de referência. Nesse clique não guardamos seu nome, telefone nem o endereço IP: guardamos apenas uma assinatura irreversível (hash com chave secreta) do IP e do navegador, usada para não contar o mesmo clique duas vezes e para evitar abuso. Para separar pessoas de programas automáticos, o botão leva uma assinatura que vale por 2 horas para a rede que abriu a página, e guardamos o que o próprio navegador informa sobre a origem do clique (se veio de uma página do site). Um clique que não confirma isso volta para a página do anúncio.",
        "A mensagem pronta traz um link do [NOME_DO_SITE] próprio daquele contato. Quando o aplicativo de mensagens monta a prévia desse link, ou quando alguém o abre em outra rede, guardamos só a data e o nome do aplicativo (WhatsApp, Instagram ou Facebook, Telegram), nunca quem abriu.",
        "A conversa com o vendedor acontece no WhatsApp ou no Instagram, direto entre vocês: o [NOME_DO_SITE] não recebe essa conversa. A mensagem pronta só diz o carro, que você o viu no [NOME_DO_SITE] e o código de referência.",
        "As páginas que listam anúncios (página inicial, busca, páginas de modelo e guias) e as páginas dos anúncios vindos do Instagram mostram os posts pela incorporação oficial do Instagram. Ao exibir um post, o Instagram (Meta) recebe dados técnicos do seu acesso, como o endereço IP e o navegador, conforme a política de privacidade dele.",
        "As visitas às páginas de anúncio são contadas apenas como um total por dia, sem nenhum dado de quem visitou.",
      ],
    },
    {
      id: "alertas",
      heading: "3. Alertas de busca",
      paragraphs: [
        "Se você pedir um alerta de busca (“Avise-me quando entrar”), guardamos o seu e-mail e a busca escolhida (modelo, ano, preço, estado e outros filtros), só para avisar quando entrar um anúncio que combine com ela. O alerta só começa depois que você confirma pelo link enviado ao seu e-mail; sem a confirmação, o pedido é apagado em 48 horas. Base legal: consentimento, que você pode revogar a qualquer momento.",
        "Cada alerta vale 6 meses e pode ser renovado com um clique. Todo e-mail de alerta tem um link para gerenciar e cancelar. Cancelado ou vencido sem renovação, o alerta é apagado, e o seu e-mail também, se não houver outro alerta. Para limitar abusos, guardamos por 24 horas uma assinatura irreversível (hash com chave secreta) do IP de quem pediu o alerta.",
        "O e-mail do alerta não é usado para outra finalidade, não aparece para os anunciantes nem para a nossa equipe no painel e nunca é enviado ao Google. Os e-mails são entregues pelo Resend, um serviço de envio de e-mails.",
      ],
    },
    {
      heading: "4. Anunciantes",
      paragraphs: [
        "De anúncios publicados em posts públicos do Instagram, guardamos o @ da conta, o telefone e a cidade que o próprio anúncio publicou, os dados do carro e o link para o post. A legenda é lida por um serviço de inteligência artificial (Anthropic) para organizar esses dados e escrever um resumo; ela nunca é publicada inteira. A página do anúncio mostra o @ e o post, e as listas de anúncios (página inicial, busca, páginas de modelo e guias) mostram os posts (sempre pela incorporação oficial do Instagram); o telefone não aparece na página e só é usado para abrir o WhatsApp do vendedor quando um comprador clica em falar com ele. Base legal: [legítimo interesse, a validar com o advogado].",
        "Depois de um contato pelo site, podemos falar com o vendedor (pelo contato do anúncio) para perguntar se deu negócio, e guardamos a resposta junto do código do contato, sem dado do comprador.",
        "Anúncios que o vendedor nos manda ou que a nossa equipe copia à mão de outro site: guardamos o texto, o contato e o link do anúncio, só para a moderação. O texto também é lido pelo serviço de inteligência artificial e nunca é publicado.",
        'Quem cadastra o anúncio no formulário "Anuncie seu Volvo" informa os dados do carro, a cidade, nome, tipo (loja ou particular), WhatsApp, CPF (e o CNPJ, se for loja) e, se quiser, e-mail, e pode enviar fotos (gravadas sem metadados, como a localização). Para limitar abusos, guardamos uma assinatura irreversível (hash com chave secreta) do IP de quem enviou.',
        "O CPF e o CNPJ servem só para identificar quem anuncia e nunca aparecem no site. Guardamos também a versão e a data do aceite dos Termos do Anunciante e a licença das fotos. O WhatsApp informado no formulário é o contato do anúncio: não aparece na página e só abre a conversa quando um comprador clica em falar com o vendedor.",
        "Vendedores que autorizaram anúncios no modelo anterior de intermediação (novembro e dezembro de 2026) tiveram guardados os mesmos dados, a comissão aceita e a licença das fotos; esses registros ficam pelo prazo da seção 7.",
        "Quem pede a remoção de um anúncio pode informar um contato (opcional). Para impedir que o mesmo anúncio volte a ser importado, guardamos o telefone, o @ e os posts do anúncio removido numa lista de bloqueio.",
        "Quem entra na área do vendedor fornece e-mail e nome (pelo login com Google), o nome de exibição, o tipo (loja ou particular) e, se quiser, um telefone. Guardamos também a versão e a data do aceite dos Termos do Anunciante e da licença das fotos. Fotos enviadas são gravadas sem metadados (como localização GPS e dados da câmera).",
      ],
    },
    {
      heading: "5. Cookies e tecnologias parecidas",
      paragraphs: [
        "Essenciais (sempre ativos): o cookie de sessão de quem entra na área do vendedor ou do administrador, a sua escolha sobre cookies e a preferência de tema claro ou escuro (guardada no próprio navegador).",
        "Medição (só com o seu consentimento): Google Analytics, para entender como o site é usado (páginas vistas e cliques de contato, sem dados do comprador).",
        "Publicidade (só com o seu consentimento): cookies do Google usados para medir campanhas e, se ativadas, personalizar anúncios.",
        "Você pode mudar a sua escolha a qualquer momento em “Preferências de cookies”, no rodapé do site.",
      ],
    },
    {
      heading: "6. Com quem compartilhamos",
      paragraphs: [
        "Prestadores que operam o site por nós: Vercel (hospedagem), Supabase (banco de dados, login e armazenamento de fotos), Resend (envio dos e-mails de alerta), Anthropic (organização dos textos dos anúncios), Meta (origem dos anúncios do Instagram e a incorporação dos posts) e Google (login com Google e, com consentimento, Google Analytics). Alguns desses serviços processam dados fora do Brasil. [Transferência internacional e salvaguardas a validar com o advogado.]",
        "Não vendemos dados pessoais.",
      ],
    },
    {
      heading: "7. Por quanto tempo",
      paragraphs: [
        "Anúncios: enquanto estiverem no site ou até o pedido de remoção. Alertas de busca: até o cancelamento ou o fim do prazo de 6 meses sem renovação (pedido não confirmado: 48 horas). Lista de bloqueio: enquanto for necessária para cumprir o pedido de remoção. Dados de quem anuncia, registros de contato, respostas sobre o resultado dos contatos e registros de auditoria: [prazo a definir]. Conta do vendedor: até o pedido de exclusão.",
      ],
    },
    {
      heading: "8. Seus direitos",
      paragraphs: [
        "Pela LGPD (art. 18), você pode pedir confirmação do tratamento, acesso, correção, anonimização, bloqueio ou eliminação de dados desnecessários, portabilidade, informação sobre compartilhamento e revogação do consentimento. Para anúncios, o caminho mais rápido é o link “Remover” na página do anúncio. Para os demais pedidos: [e-mail a definir].",
      ],
    },
    {
      heading: "9. Segurança e alterações",
      paragraphs: [
        "O acesso aos dados é restrito por regras no próprio banco (cada consulta pública só enxerga as colunas públicas), e as ações da equipe ficam registradas. Esta política pode mudar; a data da versão fica no topo da página.",
      ],
    },
  ],
};
