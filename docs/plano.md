# Plano revisado (após a Fase 0)

## Decisões tomadas

| Tema                          | Decisão                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Nome e domínio                | **Buy My Volvo**, **buymyvolvo.com.br** (decidido em 09/11/2026)                                                   |
| Relação com a Made by Sweden  | **Domínio próprio + links cruzados** (conteúdo "o que checar neste modelo", divulgação na comunidade)              |
| Conta do Instagram para a API | **@buymyvolvo**, ligada à Página "Buy My Volvo" (Business Suite) e ao app "Buy My Volvo" (modo de desenvolvimento) |
| Repositório                   | GitHub (você cria e conecta; eu faço o push)                                                                       |
| Gerenciador de pacotes        | npm (Node 22)                                                                                                      |
| UI                            | shadcn/ui no estilo `base-nova` (primitivas Base UI), Geist, neutros + azul-aço, claro/escuro                      |
| Next.js                       | 16.4 com Cache Components + Partial Prefetching (padrão do create-next-app; serão o padrão na próxima major)       |

## Ajustes propostos ao PROMPT.md (para sua aprovação)

1. **Graph API v27.0** em vez de "v25.0".
2. **Business Discovery sem App Review:** o _Standard Access_ basta porque o app só usa a nossa própria conta. O App Review fica restrito ao Hashtag Search (e à Fase 6). Isso encurta o caminho crítico.
3. **Token de System User** como padrão, com o token de usuário de 60 dias como alternativa. O job de saúde do token existe nos dois casos.
4. **Rate limit:** ler `X-App-Usage` (Platform Rate Limiting) além de `X-Business-Use-Case-Usage`.
5. **Embed:** usar o código de incorporação oficial do Instagram (blockquote + `embed.js`, o mesmo do botão "Incorporar"), sem token e sem App Review. O endpoint oEmbed fica opcional.
6. **Orçamento de hashtags:** contar qualquer leitura de `recent_media`/`top_media` e sincronizar com `GET /{ig-user-id}/recently_searched_hashtags`.

Detalhes e fontes em `docs/meta-setup.md`.

## Caminho crítico externo (fora do código)

```
Conta IG profissional ─┐
Página FB + portfólio ─┼─> App Meta ─> Token ─> teste do Business Discovery (Fase 3 real)
CNPJ + domínio ────────┴─> Business Verification ─┐
                       Site no ar + privacidade ──┴─> App Review (Hashtag Search)
```

A Business Verification depende do **CNPJ** e, idealmente, do **domínio**. Vale decidir o nome e o domínio antes da Fase 3.

## Riscos e mitigação

| Risco                                                                        | Mitigação                                                                                                             |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| App Review do Hashtag Search negado ou demorado                              | O Business Discovery é a fonte principal e não depende dele. Lista curada de lojas no admin. Cadastro direto (Fase 6) |
| Muitos particulares usam conta pessoal, que o Business Discovery não alcança | Hashtag Search + cadastro direto + reivindicação                                                                      |
| Token expira ou é revogado (troca de senha, remoção do app)                  | Token de System User, `debug_token` diário, alerta com 10 dias, `RUNBOOK.md` (Fase 7)                                 |
| Custo de IA                                                                  | Pré-filtro por regex antes da IA; Haiku; relatório de custo por 1.000 posts na Fase 2                                 |
| Mudanças da Meta (versões a cada ~4 meses, campos removidos)                 | Versão em env; cliente tipado com testes contra fixtures; checar o changelog a cada fase                              |

## Ambiente desta sessão (nuvem)

- Hosts liberados no ambiente Default: `ui.shadcn.com` (componentes) e `developers.facebook.com` (documentação).
- `graph.facebook.com` está liberado no ambiente `buymyvolvo`. **Salvar variáveis nas configurações do ambiente tem apagado essa liberação**: no início de cada sessão, conferir e liberar de novo se for preciso.
- O `fetch` do Node só passa pelo proxy desta sandbox com `NODE_USE_ENV_PROXY=1` (em produção não é necessário): `NODE_USE_ENV_PROXY=1 npm run job -- ...`.
- Variáveis da Meta no ambiente: `META_APP_ID`, `META_APP_SECRET`, `IG_LONG_LIVED_TOKEN`, `IG_BUSINESS_USER_ID`.
- A sessão na nuvem não repassa `ANTHROPIC_API_KEY` aos comandos. A chave fica também em `BUYMYVOLVO_ANTHROPIC_API_KEY` (variável do ambiente, não lida pelo código) e a avaliação roda com `ANTHROPIC_API_KEY="$BUYMYVOLVO_ANTHROPIC_API_KEY" npm run extract:eval`.
- E2E aqui: `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium npm run test:e2e`. Ao retomar uma sessão, o Postgres pode estar parado: `pg_ctlcluster 16 main start`.
- Docker não roda aqui, então não dá para usar o Supabase CLI local. Para a Fase 1 há duas opções: (a) você cria um projeto Supabase na nuvem e libera o host dele, ou (b) uso o **Postgres 16 local** do container, com as mesmas migrations, e conecto ao Supabase depois. Decidir no início da Fase 1.

## Fase 1: decisões

| Tema                       | Decisão                                                                                                                       |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Banco nesta fase           | Postgres 16 local, compatível com Supabase (bootstrap de roles e schemas). O Supabase entra depois, trocando o `DATABASE_URL` |
| Acesso a dados             | SQL direto (driver `postgres`), leituras públicas como `anon` para exercitar a RLS                                            |
| Taxonomia                  | Modelo → geração (com plataforma e faixa de anos); motor e versão separados; Cross Country como variante do modelo base       |
| Cross Country              | "v40" inclui o V40 Cross Country (idem S60, V60, V90). "v40 cc" busca só o Cross Country                                      |
| São Paulo / Rio de Janeiro | Sozinhos = estado, com atalho "ver só a cidade". "cidade de…", "capital" e "sampa" = cidade                                   |
| Elétricos renomeados       | "xc40 elétrico" inclui o EX40; "c40" e "ec40" são o mesmo carro                                                               |
| Busca                      | Full-text `pt_unaccent` + trigram para erros de digitação. Parâmetros do painel sobrescrevem o texto                          |
| WhatsApp                   | Botão desativado até a Fase 4                                                                                                 |
| SEO                        | Página de busca com `noindex` até as páginas por modelo/UF da Fase 7                                                          |

## Revisão da taxonomia (07/11/2026)

59 respostas do dono do produto aplicadas. Principais mudanças:

- **Não vendidos no Brasil** (continuam reconhecidos pela busca, com aviso; saem dos filtros): V90 e V90 Cross Country, S60 e V60 Cross Country, V70 3ª geração, motores T2, D3, D4, B4, B5 e B6, versões Summum e Polestar (2014–2018).
- **Disponibilidade restrita:** T3 só no V40 (2015–2017); T4 sem versão Recharge, nos S60, V60, V40 e XC40; D5 na XC60 (2015–2020) e na XC90 (2018–2020); T6 sem versão Recharge.
- **Anos:** S60 3ª geração até 2022; Inscription a partir de 2015; Momentum a partir de 2015; Kinetic 2010–2013; Polestar Engineered até 2026; ES90 a partir de 2026.
- **Novos itens:** geração V70 XC (1997–2000) dentro da XC70; versões Ultimate Dark e Ultra Dark (XC60 e XC90); Ultra disponível em todos os modelos atuais.

Segunda rodada: Polestar Engineered na XC60 (2019–2026) e no S60 (2019–2022), sem V60; Ultimate Dark e Ultra Dark na XC60 e na XC90. Nenhuma dúvida pendente na taxonomia.

## Fase 2: decisões

| Tema                | Decisão                                                                                                                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formato da resposta | Structured outputs (`output_config.format`) com o schema Zod, em vez de forçar uma tool call; Zod valida de novo e há 1 retry                                                 |
| "Temperatura baixa" | O Haiku 5.5 rejeita `temperature`; usamos raciocínio desligado + esforço baixo                                                                                                |
| Números             | O modelo devolve o número e o trecho original (`price_text`, `km_text`); a normalização re-lê o trecho ("189k", "58mil", emojis de dígitos)                                   |
| Coerência           | Penalidades na confiança: motor/versão/ano impossíveis, itens não vendidos no Brasil, resumo copiado da legenda, combustível incoerente                                       |
| Duplicados          | Chave exata (modelo, motor, ano, km arredondado a 5 mil, contato) + regra aproximada (mesmo vendedor/modelo/ano e km até 3 mil de diferença)                                  |
| Custo               | Haiku 5.5: US$ 0,10/M entrada, US$ 0,50/M saída; cache estimado com multiplicadores padrão (1,25×/0,1×)                                                                       |
| Chave da API        | Não aceita pelo formulário seguro (host da própria Anthropic); vai como variável do ambiente `buymyvolvo`                                                                     |
| Resumo público      | O resumo vai para a página e para a meta description; o telefone não. Frases que só falam de contato saem; telefone, @ ou link manda para moderação; preço no resumo penaliza |
| `version_text`      | Só motor e versão como escritos ("T5 Momentum"), sem modelo, ano, cor, km ou câmbio, porque aparece como "Versão" quando a taxonomia não casa                                 |
| Tipo de vendedor    | "Único dono" descreve o histórico do carro, não quem vende (lojas também usam): não define `seller_type`. Particular só com "particular", "meu carro", "vendo meu"            |

### Avaliação (`npm run extract:eval`, 08/11/2026, prompt `2026-11-08.3`)

- **Acurácia:** 100% em todos os 13 campos medidos (modelo, motor, versão, anos, km, preço, cidade, UF, câmbio, combustível, tipo de vendedor, telefone), 100% em "é anúncio?", 6/6 sinais de alerta, 0 erros.
- **Custo (Haiku 5.5):** cerca de US$ 0,16–0,18 por 1.000 posts (com pré-filtro; no gabarito 33 de 40 posts passam) e US$ 0,20 por 1.000 extrações. A saída domina o custo (~260 tokens por post); o prompt de sistema (~5,5 mil tokens) vem do cache.
- **Publicação:** 28 de 29 anúncios passam do limite de 0,85; o XC60 B5 (motor não vendido no Brasil) vai para moderação, como esperado.
- **"Único dono" (prompt `.3`):** em 4 legendas fictícias fora do gabarito, 3 repetições cada, o prompt `.2` acertou 9/12 ("único dono" sozinho virava particular) e o `.3` acertou 12/12, sem mudar o placar do gabarito.
- O placar não mede resumo, cor nem `version_text`; esses foram revisados à mão em cada rodada (relatório final em `evals/extraction/reports/latest-claude-haiku-5-5.md`).

## Fase 3: decisões

| Tema                  | Decisão                                                                                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Acesso à Meta         | Business Discovery com _Standard Access_ (sem App Review, sem CNPJ). Hashtag Search respondeu em modo de desenvolvimento; tratado como bônus                                          |
| Token                 | Usuário, 60 dias (vence 07/01/2027), renovação manual pelo Graph API Explorer; `token-health` diário alerta 10 dias antes. System User quando houver portfólio                        |
| Cliente               | `fetch` + Zod, sem SDK. Token no header `Authorization` + `appsecret_proof`. Lê `X-App-Usage` e `X-Business-Use-Case-Usage` e para a coleta em 90%                                    |
| Erros                 | Limite (4, 17, 32, 613, 80000–80014) e temporários (`is_transient`, 1, 2, 5xx): espera exponencial. Token inválido (190): o job falha. Conta pessoal (110): registra na fonte e segue |
| Dados pedidos         | Sem `media_url` nem métricas: id, legenda, tipo, permalink e data                                                                                                                     |
| Jobs                  | `collect-business-discovery` (2–3h), `collect-hashtags` (1h), `process-posts`, `token-health` e `expire-listings` (diários). Trava por prazo em `job_locks`, registro em `job_runs`   |
| Dry-run               | O mesmo código numa transação desfeita. Com a API real, hashtags que gastariam vaga nova não são consultadas (a vaga da Meta não volta)                                               |
| Ciclo de vida         | Legenda editada para "vendido" → `sold`. Post sumido do trecho lido → `expired`, se não houver outra fonte viva. Só de hashtag: aviso aos 14 dias, expira aos 30                      |
| Orçamento de hashtags | Teto 25 de 30 (`hashtag_budget_max`), sincronizado com `recently_searched_hashtags`; buscas feitas fora do sistema entram como `ext_<id>`                                             |
| Fixtures              | Mundo fictício com as respostas e erros reais; fontes terminadas em `.demo`/`_demo` (`npm run sources -- add-fixtures`, `npm run job -- all --fixtures`)                              |
| Agendamento           | Rotas `/api/cron/<job>` (GET/POST) com `CRON_SECRET`. O agendador de produção fica para a Fase 7                                                                                      |

### Teste real (08/11/2026)

- **Coleta:** 6 lojas (@matellimotors, @nattamotors, @bslmotors, @autolandbrasil, @webcarsbrasil, @safetycarmotors), 300 posts em 12 requisições (~10 s), nenhum erro. O dry-run anterior não gravou nada.
- **Pré-filtro:** 285 descartados sem IA: carros de outras marcas (cinco lojas são multimarca), vídeos de conteúdo sem venda (Matelli) e 4 posts "VENDIDO".
- **Extração:** 15 posts → 11 anúncios publicados, 1 em moderação (o resumo repetiu 8 palavras da legenda) e 3 duplicados juntados ao anúncio original. Custo: US$ 0,0052.
- **Conferência manual dos 12 anúncios:** modelo, motor, versão, ano, km e preço corretos. A cidade vem da bio quando a legenda não traz (Vinhedo, Ribeirão Preto).
- **Hashtag:** #volvoavenda (1 de 25 vagas), sem posts nas últimas 24h.
- **Token:** válido por mais 59 dias, com todas as permissões.

### Revisão da Fase 3 (08/11/2026)

Todos os itens aprovados na página de revisão; merge da Fase 3 feito.

| Item                       | Decisão                                                                                                    | Quando          |
| -------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------- |
| Extração em legendas reais | Gabarito com ~30 legendas reais; prompt: resumo só sobre o carro, motor só quando escrito                  | Antes da Fase 4 |
| Aviso de prévia            | Desligar o modo de prévia em produção quando entrarem dados reais                                          | Fase 7          |
| Legenda editada            | Reprocessar e atualizar preço/km de anúncio não reivindicado, guardando o valor anterior                   | Fase 5          |
| Alertas                    | No painel do admin (Fase 5) e por e-mail (Fase 7, provedor a escolher)                                     | Fases 5 e 7     |
| Agendador                  | Decidir na Fase 7. **Hashtags 1 vez por dia** (decisão do dono do produto): `poll_interval_minutes = 1440` | Fase 7          |
| Token                      | Renovar à mão até haver portfólio com CNPJ; depois System User                                             | Até 28/12/2026  |

**Hashtags escolhidas (19):** #volvoxc60, #volvoxc40, #volvoxc90, #volvoex30, #volvoex40, #volvoex90, #volvoc40, #volvoec40, #volvos60, #volvos90, #volvov60, #volvov40, #volvoc30, #volvos40, #volvoxc70, #volvo850, #volvot8, #volvot5, #volvot6. A #volvoavenda ficou de fora (pausada; conta até 15/11). Orçamento: 20 de 25.

**Primeira coleta (08/11):** 274 posts nas últimas 24h (máximo de 63 por hashtag, longe do teto de 200 por execução, então 1 vez por dia comporta o volume). 11 passaram do pré-filtro, 9 viraram anúncio: 4 brasileiros publicados (#volvoxc60, #volvoxc40, #volvot8, #volvot5) e 5 estrangeiros (Espanha, Itália, Angola) que só a regra de mercado brasileiro segurou.

**Ajustes feitos depois da revisão (branch `phase-3-followup`):**

- **Pré-filtro por origem:** lojas cadastradas são brasileiras por curadoria e pulam a checagem de Brasil (recuperou 4 anúncios reais da Autoland, sem R$ nem telefone na legenda); posts de hashtag precisam de R$, +55 ou telefone com DDD (barra os estrangeiros). Sigla de UF só conta em maiúsculas ("es", "pe" e "ms" são palavras em espanhol e italiano).
- **Moeda estrangeira:** preço em euro, dólar, libra ou kwanza fica vazio e o anúncio vai para moderação.
- **Tempo:** cada leitura de hashtag leva 7 a 20 s na API da Meta (19 hashtags = ~5 min). Os jobs de coleta aceitam um orçamento de tempo (`--max-seconds`; 240 s nas rotas de cron) e continuam de onde pararam na chamada seguinte, por isso o agendador deve chamar a rota mais de uma vez por dia mesmo com hashtags diárias.

### Extração em legendas reais (08/11/2026)

**Gabarito real** (`evals/extraction/dataset-real.ts`, `npm run extract:eval -- --set=real`): 35 posts reais das 6 lojas e das hashtags, anonimizados (telefones brasileiros trocados por fictícios, telefones estrangeiros, e-mails, links, sites, menções e nomes de pessoas removidos) e guardados no repositório com aprovação do dono do produto. 20 anúncios brasileiros e 15 negativos (estrangeiros, vendidos, outras marcas, conteúdo). O gabarito foi escrito lendo as legendas; motor não escrito = vazio.

| Conjunto real                         | Prompt `.4` | Prompt `.6` + normalização (2 rodadas) |
| ------------------------------------- | ----------- | -------------------------------------- |
| Campos corretos                       | 98,2%       | **100%**                               |
| Motor                                 | 18/20       | **20/20**                              |
| Telefone                              | 18/20       | **20/20**                              |
| Resumos que falam do vendedor/negócio | 10 de 20    | **0**                                  |
| Resumos que copiam a legenda          | 1           | **0**                                  |
| Custo por 1.000 posts                 | US$ 0,21    | US$ 0,18                               |

O conjunto fictício segue em 100% (40/40, 6/6 alertas); 1 resumo ainda cita "venda rápida".

**O que mudou:**

- Taxonomia: **P6** = Single Motor e **P8** = Twin Motor (XC40/C40 Recharge, também em anúncios de EX40/EC40); o prompt passou a listar os apelidos dos motores.
- Prompt `2026-11-08.6`: resumo só sobre o carro (sem vendedor, loja, financiamento, troca, propostas, sinal, pressa, entrega), de 1 a 3 frases; motor só quando escrito; a bio da conta não descreve o carro (um resumo chegou a dizer que o carro era blindado porque a bio da loja falava em blindados); telefones da legenda.
- Normalização: motor que a legenda não nomeia é descartado; o motor escrito na versão vale mais que o campo do modelo; o par de anos escrito na legenda ("20/20", "2023/2024", "2024/24") vale mais que a leitura do modelo; telefone da legenda antes do da bio.

**Resíduos:** um resumo inverteu o sentido de "primeira [revisão] feita agora" para "ainda por fazer". Erros de compreensão assim não têm regra que pegue; sugestão para a Fase 5/7: marcar o texto como "resumo automático do post; confira no original".

### Repasse e ágio (08/11/2026)

Pedido do dono do produto: muitos anúncios do Instagram são de **repasse**, com preço bem abaixo do mercado, e o comprador precisa saber disso. Itens 1 a 4 aprovados:

1. **Detecção pelo texto do próprio post**, sem IA decidir sozinha: "repasse", "repasso", "valor de repasse" etc. viram o alerta `repasse`; "ágio", "assumir parcelas", "transfiro o financiamento" viram o alerta novo `agio`. Negações ("não é repasse", "nada de ágio", "sem repasse") não contam. A normalização decide: o modelo pode sugerir, mas o alerta só fica se a legenda disser.
2. **Página do anúncio:** quadro "Anúncio de repasse" (ou "Venda de ágio") com os cuidados (vistoria cautelar, consulta de débitos/leilão/sinistro, conferir o dono, não pagar sinal antes de ver o carro); os outros alertas aparecem numa linha factual "O anúncio menciona: …". O texto diz o que o post declara, nunca um julgamento nosso.
3. **Busca:** selo "Repasse" nos cards; filtro "Repasse" no painel (`repasse=so|sem`); digitar "repasse" filtra só repasses e "sem repasse" os exclui.
4. **Moderação:** repasse ou ágio **com pedido de sinal** vai para moderação (padrão comum de golpe).

`red_flags` passou a ser coluna pública (só leitura; `sem_contato` não aparece na interface), com índice GIN. Prompt `2026-11-09.1`; os dois gabaritos seguem em 100% dos campos (o caso fictício c08, repasse com sinal, agora cai na moderação). Nenhum dos 35 posts reais é repasse: as 6 lojas e as hashtags de modelo não trazem esse tipo de anúncio.

**Em aberto:**

- **Referência de preço de mercado** para marcar "abaixo do mercado" por conta própria: comparação interna com anúncios parecidos, pesquisa de uma fonte FIPE com licença adequada, ou as duas. Hoje `abaixo_do_mercado` só aparece quando o próprio post diz.
- **Fontes de repasse:** testar hashtags de repasse (usa vagas do limite de 30 por 7 dias) ou cadastrar contas de repassadores indicadas pelo dono do produto.

### Pendências

- Rendimento por hashtag depois de uma semana de coleta (depende de rodar a coleta diária; até a Fase 7 só manualmente).
- Rótulo de resumo automático na página do anúncio (decidir na Fase 5 ou 7).
- Itens das fases 5 e 7 na tabela da revisão.

## Fase 4: decisões

Plano aprovado em 08/11/2026.

- **Clique:** o botão aponta para `/r/{código do anúncio}` (o fim do slug). A rota grava o lead e redireciona (302) para o WhatsApp com a mensagem; o telefone nunca vai para o HTML da página. Sem telefone, o botão vira "Falar com o vendedor no Instagram" (Direct pelo @ ou, sem @, o post).
- **Código do lead:** `VX-` + 5 caracteres sem 0/O/1/I/L (fáceis de ler em voz alta), gerado no clique.
- **Mensagem:** o modelo de `app_settings` (editável no admin da Fase 5) com link curto `/a/{código}` para o vendedor ver de onde veio o contato.
- **Dedupe:** o mesmo aparelho (hash de IP + navegador) no mesmo anúncio em 24h reaproveita o código e soma o clique.
- **Não contam:** robôs e pré-visualizações de link (que vão para a página do anúncio, sem telefone), pré-carregamento, `HEAD`, anúncios fora do ar.
- **Auditoria:** leads não podem ser apagados nem alterados, exceto vendedor, resultado da venda (Fase 6) e contadores.
- **LGPD:** sem cookie e sem cadastro; IP e navegador só em HMAC com `HASH_SALT`; a página diz "Não guardamos dados seus neste clique."
- **Prévia:** anúncios fictícios (DDD 20) mostram a mensagem numa página de prévia em vez de abrir um WhatsApp inexistente.
- **Testes:** unidade (código, mensagem, links, robôs, hash, origem), integração (lead, dedupe, cliques simultâneos, Instagram, anúncio fora do ar, auditoria, anon sem acesso) e e2e no computador e no celular emulado. Um telefone em formato real foi conferido de ponta a ponta contra o build de produção (302 para `wa.me` com a mensagem e o mesmo código nos cliques repetidos).

**Pendências da Fase 4:**

- Teste num celular de verdade: precisa de um endereço público (deploy da Fase 7).
- `HASH_SALT` definitivo nas variáveis da Vercel (Fase 7); aqui e na CI usamos salts descartáveis de teste.
- Nome do site: aparece na mensagem e precisa estar definido antes de ir ao ar.

## Fase 5: decisões

Plano aprovado em 08/11/2026, entregue em duas partes (5a e 5b) por causa do tamanho e do limite de uso.

- **Login:** conta Google via Supabase Auth; acesso para o e-mail do dono do produto (em `ADMIN_EMAILS`, fora do código). O projeto do Supabase ainda não existe: até lá vale o **login de teste** (só com modo de prévia e fora de produção), e o login real é conferido quando o projeto for criado.
- **Auditoria:** toda ação do admin vai para `audit_log` (append-only). Correções da moderação vão para `extraction_corrections`.
- **Rejeitado × removido:** rejeitado (não é anúncio, não é Volvo, extração ruim, suspeita de golpe…) volta para a fila numa repostagem; removido (pedido do vendedor) nunca volta.
- **Resumo automático:** a página pública mostra "Resumo automático do post; confira no original." em anúncios do Instagram não reivindicados.

### 5a (entregue)

Acesso, Início com alertas (fila, jobs com falha ou alerta, fontes falhando, orçamento de hashtags, remoções pendentes), Moderação (post original ao lado dos campos, motivos, aprovar/salvar/rejeitar, atalhos), Anúncios (busca por código/modelo/cidade/telefone e status, edição, troca de status, histórico) e Configurações (mensagem do WhatsApp com prévia, limiares e prazos, com validação). O seed ganhou 3 posts fictícios em moderação.

**Pendências da 5a:**

- Testar o login com Google quando existir o projeto do Supabase (URL e chave anônima nas variáveis; provedor Google ligado no Supabase; URL de retorno `/admin/auth/callback`).
- Remover pelo admin ainda não grava na blocklist (a repostagem já é ignorada pelo pipeline); a tela de remoções e blocklist é da 5b.

### 5b (entregue)

- **Fontes:** contas e hashtags com última leitura, erros, posts e anúncios no ar; pausar/retomar; cadastro (avisa que hashtag nova gasta vaga); orçamento da janela de 7 dias com a data em que cada vaga libera.
- **Leads:** 7, 30 ou 90 dias; contatos, cliques, visitas e taxa de contato; por anúncio, por dia e por vendedor; CSV (`;` + BOM, sem hash de IP/UA).
- **Visitas:** contador diário por anúncio (`listing_views_daily`), sem dado do visitante; robôs e pré-carregamento não contam.
- **Jobs:** histórico com estatísticas, erros, alertas e custo de IA; "rodar agora" com ensaio (45 s por vez).
- **Remoções:** confirmar (bloqueia telefone, @ e posts) ou recusar (o anúncio volta ao ar); prazo de 48 h destacado. O seed tem um pedido fictício.
- **Blocklist:** bloquear e desbloquear manualmente, com validação e auditoria.
- **Vendedores:** lista com plano, verificação, anúncios no ar e contatos em 30 dias.
- **Legenda editada:** reprocessada uma vez no `process-posts`; preço e km seguem o post, com o valor anterior no histórico.

**Pendências da Fase 5:**

- Login com Google: testar quando existir o projeto do Supabase.
- O formulário público de remoção (que cria os pedidos) é da Fase 6.

## Fase 6: decisões

Plano apresentado em 08/11/2026. O dono do produto criou o projeto no Supabase (URL, chave pública e `ADMIN_EMAILS` já estão no ambiente), mas ainda não conseguiu criar a credencial OAuth no Google Cloud; seguimos "do jeito que der". O passo a passo está em `docs/login-google.md`.

- **Login do vendedor:** Google via Supabase (pronto, sem teste real até existir a credencial e um endereço público) e login de teste para o e2e.
- **Prova de posse:** manual por enquanto (código pelo Direct do Instagram do anúncio, conferido pelo admin). Login com Instagram fica para quando o app da Meta tiver o produto e a revisão; código pelo WhatsApp, na Fase 8.
- **Termos do Anunciante:** rascunho para revisão jurídica, com comissão, planos e foro "[a definir]".

### 6a (entregue)

Remoção sem login (com limite por aparelho e campo armadilha), login do vendedor, reivindicação com perfil, termos versionados e código, fila de Reivindicações no admin (com alerta no Início), painel do vendedor com visitas e contatos e "Marcar como vendido" alimentando o resultado dos leads.

**Pendências da 6a:**

- Login com Google: credencial OAuth no Google Cloud + provedor no Supabase (`docs/login-google.md`); teste de ponta a ponta no deploy.
- Login com Instagram: depende do produto Instagram Login no app da Meta e da revisão.

### 6b (entregue)

- **Edição pelo vendedor:** preço, km, cor, câmbio, combustível, local, contatos, itens e descrição própria (pública, no lugar do resumo automático). A identidade do carro (modelo, motor, versão, ano) continua com o admin.
- **Fotos com licença:** até 15 por anúncio e 10 MB por arquivo (limites propostos, sem objeção). Licença de uso das fotos em rascunho para revisão jurídica; aceite registrado por versão. O servidor regrava cada foto em WebP sem metadados (a localização GPS do celular some), em dois tamanhos.
- **Página do anúncio reivindicado:** galeria com as fotos do vendedor, descrição dele e capa nos cards da busca.
- **Planos:** estrutura (Gratuito, Destaque, Loja Pro) sem preço e sem cobrança; o admin define o plano à mão.

**Pendências da Fase 6:**

- Chave secreta do Supabase (`SUPABASE_SERVICE_ROLE_KEY`) nas variáveis do ambiente e da Vercel: sem ela, as fotos só funcionam no modo de prévia (pasta local). O bucket `listing-photos` é criado no primeiro envio.
- Login com Google (credencial no Google Cloud) e login com Instagram (app da Meta) seguem pendentes.
- Benefícios e preços dos planos Destaque e Loja Pro; escolha do meio de pagamento (Mercado Pago, Asaas ou Stripe).

## Fase 7: decisões

Decidido em 09/11/2026: nome **Buy My Volvo** e domínio **buymyvolvo.com.br**; **Google Analytics** pensando em anúncios no futuro; **Vercel gratuita** por enquanto; incluir o **login por link no e-mail**. A 7a é o código e a documentação; a 7b é o deploy, junto com o dono do produto.

### 7a (entregue)

- **SEO:**
  - Páginas `/volvo`, `/volvo/<modelo>`, `/volvo/<modelo>/<motor ou versão>`, `/volvo/<modelo>/<uf>` e `/volvo/<modelo>/<motor ou versão>/<uf>`. Cada uma mostra contagem, faixa dos preços pedidos (só os nossos anúncios, sem repasses, com aviso de que não é tabela de referência), texto gerado da taxonomia, checklist e links internos por versão e por estado.
  - Páginas com poucos anúncios ficam `noindex` e fora do sitemap.
  - JSON-LD `Car` + `Offer` nos anúncios ativos.
  - Sitemap dinâmico, `robots.txt` com o sitemap e imagem de compartilhamento padrão (só texto, sem marca da Volvo).
- **Jurídico:** Termos de Uso e Política de Privacidade em rascunho para o advogado (`noindex`), com controlador, encarregado, prazos e foro "[a definir]". Rodapé com links para eles, para os Termos do Anunciante e para a Made by Sweden.
- **Analytics:**
  - GA4 e Google Ads só depois do consentimento (Consent Mode básico, sinais v2), com banner de cookies (medição e publicidade).
  - Eventos `view_item`, `generate_lead` (evento-chave e conversão do Ads) e `search`.
  - Sem o ID configurado, nada carrega.
- **Login por link no e-mail** para o admin (só `ADMIN_EMAILS`) e para os vendedores. Isso destrava a área do vendedor sem depender da credencial do Google. Configuração em `docs/login-email.md`.
- **Acessibilidade e desempenho:**
  - axe (WCAG 2.1 AA) sem violações nas páginas públicas, no banner e no admin, nos temas claro e escuro.
  - Lighthouse mobile depois das correções: desempenho 94–100, acessibilidade 100, boas práticas 100, CLS 0.
- **Operação:**
  - Workflow manual de migrations (`db-migrate.yml`, só lista ou aplica; nunca o seed).
  - Jobs agendados pelo GitHub Actions (`jobs.yml`), porque a Vercel Hobby só roda cron 1 vez por dia.
  - Checagem que barra o build de produção mal configurado.
  - `RUNBOOK.md`.

**Pendências para a 7b:**

- **Vercel:**
  - projeto ligado ao GitHub, com Fluid Compute ligado;
  - variáveis de produção (lista no `RUNBOOK.md`);
  - domínio no registro.br.
- **Supabase:**
  - migrations pelo workflow;
  - URL Configuration;
  - modelos de e-mail;
  - SMTP próprio para os vendedores;
  - chave secreta.
- **GitHub:** `SITE_URL`, `CRON_SECRET` e `MIGRATION_DATABASE_URL`.
- **Google:**
  - propriedade GA4 (marcar `generate_lead` como evento-chave);
  - Search Console (enviar o sitemap).
- **Testes de fumaça** no site publicado, incluindo o WhatsApp num celular real e o login por link.
- **Plano da Vercel:** os termos limitam o Hobby a uso não comercial. Ao monetizar (anúncios, planos ou comissão), passar para o Pro.

### 7b (no ar desde 09–10/11/2026; fase concluída em 10/11/2026)

- **Infraestrutura:**
  - Vercel (Hobby, `iad1`, mesma região do Supabase em `us-east-1`) com o domínio `buymyvolvo.com.br`. O DNS fica na Hostinger e o `www` aponta para o mesmo site, com canonical no domínio sem `www`.
  - Supabase com as 14 migrations aplicadas pelo workflow e login com Google funcionando.
  - GitHub Actions chamando os jobs de hora em hora.
- **Primeira coleta:** 7 lojas e 19 hashtags. No dia seguinte já eram 30 anúncios ativos e 1 vendido, detectado automaticamente pela legenda.
- **Problemas do lançamento e o que mudou:**
  - Segredos colados com quebra de linha, `CRON_SECRET` criado em Environments e URL do banco malformada: agora os valores são aparados, a URL do banco é validada com mensagem clara e o workflow diz onde criar o segredo (`a810f94`).
  - A Meta bloqueou o app por "movimentação suspeita" na conta do Facebook ("API access blocked"). Resolvido pelo dono do produto com a verificação da conta; está no `RUNBOOK.md`.
  - A chave antiga da Anthropic fazia a extração falhar sem mensagem visível. Agora o job mostra o erro, os posts com erro podem ser reprocessados e o build de produção exige `ANTHROPIC_API_KEY` (`76eec4f`).
- **Local dos anúncios (decidido em 10/11):** quando o post não diz onde está o carro, vale o **local padrão da loja** (definido em Fontes) e, na falta dele, o **estado pelo DDD** do telefone, mostrado como estimativa (`5cc6cd4`). Na migração, 12 anúncios ganharam o estado pelo DDD.

- **Testes de fumaça (10/11):** clique no WhatsApp num celular real com o lead no admin, banner de cookies sem nenhum pedido ao Google antes do consentimento, GA4 (`G-C9699057HJ`) carregando depois do aceite, Search Console verificado e sitemap enviado.

**Pendências da 7b (configuração, sem código):**

- Marcar `generate_lead` como evento-chave no GA4.
- Redirecionar o `www` na Vercel (opcional).
- Local padrão das lojas sem cidade na bio (webcarsbrasil, nattamotors, consultingcars, safetycarmotors).
- SMTP próprio para o login dos vendedores por link (pode ser depois do lançamento).

## Fase 8: modelo intermediado (v2)

Decisões do dono do produto (12/11/2026):

- O Buy My Volvo **intermedeia** as vendas: todo anúncio passa pela moderação, o dono do produto pede a autorização do vendedor (com a comissão informada) e só então publica. Os anúncios que já estavam no ar voltam à moderação.
- **Comissão:** sempre paga pelo vendedor, **valor fixo**, sem exclusividade. O valor ainda não foi definido (Configurações → "Comissão fixa do vendedor"; com 0, convites bloqueados).
- **WhatsApp:** os contatos vão para o WhatsApp do Buy My Volvo. O ideal é cair nos dois sócios (um número de WhatsApp Business em aparelhos conectados); se não der, revezamento entre dois números.
- **Dados:** guardar os dados de vendedor e comprador, deixando claro que servem só para a negociação.
- **Fotos:** começar pelas fotos do post do Instagram; com marca d'água, pedir as originais ao lojista (Fase 8b).
- **CNPJ:** ainda não existe, mas os textos assumem que existirá (controlador "[a definir]").

### 8a (aprovada e no ar em 12/11/2026)

- **Banco** (`20261116120000_seller_authorization.sql`): `listings.authorized_at` (obrigatório para `active`, e a política pública só mostra autorizados), `listing_outreach` (convite, resposta, vendedor, termos e comissão aceita; privada), `leads.routed_to`, `sellers.verified_via = 'invite_link'`, configurações `bmv_whatsapp_numbers`, `seller_commission_brl` e `authorization_invite_template`, e a mensagem padrão do comprador trocada ("Tenho interesse no Volvo…"). A migration devolve os anúncios `active` à moderação (com `audit_log`).
- **Pipeline:** nunca publica; o desfecho `published` virou `ready` (dados bons, pronto para convidar).
- **Moderação:** abas por etapa (A contatar, Convite enviado, Autorizados), painel "Autorização do vendedor" (criar convite, copiar mensagem e link, abrir no WhatsApp do vendedor ou no Direct, gerar novo link, registrar recusa) e aprovação só com autorização. Alertas no início: WhatsApp do site e comissão não configurados, autorizados esperando aprovação.
- **Página do convite** `/autorizar/<código>`: condições em linguagem simples, formulário do vendedor, outros anúncios do mesmo vendedor e recusa. Sem Google tag (o endereço é a credencial).
- **Anúncio público:** sem nome, telefone, @, post ou selo "Via Instagram" do vendedor; aviso "Anúncio intermediado pelo Buy My Volvo… não recebe pagamento pelo carro"; botão "Tenho interesse: falar no WhatsApp" para o número do site; fotos (quando houver) ou "Fotos em preparação". JSON-LD sem vendedor.
- **Textos:** Termos do Anunciante v2, Termos de Uso e Privacidade (rascunhos), rodapé, home e prévia do contato.

**Entrada em produção (12/11/2026):**

- Migration aplicada pelo `db-migrate.yml` a partir do `phase-8a` às 15:25 UTC; os 62 anúncios que estavam no ar voltaram à moderação. Merge na `main` e deploy logo em seguida (nenhum job rodou entre os dois passos). Testes de fumaça: busca vazia, sitemap sem anúncios, página do convite `noindex` e sem Google tag, Termos do Anunciante v2, `process-posts` com o desfecho novo (`ready`).
- **Falta (dono do produto):** em Configurações, o **WhatsApp do Buy My Volvo** e a **comissão**; depois, convidar os vendedores pela Moderação.

**Pendências e perguntas da 8a:**

- Valor da comissão e forma/prazo de pagamento (Termos do Anunciante, item 3).
- ~~Autorização "para os próximos anúncios" da mesma loja~~ **Decidido (12/11):** uma autorização por carro; cada carro novo pede o seu convite. (Na página do convite, o vendedor ainda pode marcar outros carros dele que já estão na fila; cada um fica com a sua autorização registrada.)
- Um vendedor que autorizou pelo link e depois reivindica com login do Google ganha um segundo cadastro (ligar os dois fica para a 8b).
- Revisão jurídica dos três textos (corretagem, arts. 722–729 do Código Civil; responsabilidade como intermediador).

### 8b (adiada para o fim, decisão de 12/11)

A parte "comercial" fica para depois da Fase 9:

- Importar as fotos do post autorizado (Business Discovery; hashtag precisa do @ ou das fotos do vendedor), com recorte e desfoque de placa.
- CRM das negociações: comprador e vendedor por código de contato, etapas, resultado e comissão.

## Fase 9: fontes legítimas

Nada de scraping de Marketplace, OLX ou Webmotors. Plano aprovado em 12/11/2026:

- **9a:** anúncio a partir de texto colado no admin.
- **9b:** formulário público "Anuncie no Buy My Volvo", com a autorização (termos e comissão) e o **envio de fotos** (licença concedida no próprio formulário; mesmo processamento da Fase 6).
- **9c:** pesquisa, sem código: API do Mercado Livre, feeds de estoque das lojas, o que OLX e Webmotors permitem (`docs/fontes.md`).

### 9a (aprovada e no ar em 12/11/2026; migration aplicada às 18:52 UTC)

- **Banco** (`20261117120000_manual_listings.sql`): `listings.origin` aceita `admin`; tabela `manual_sources` (texto, origem, link, quem colou, extração e tokens), privada.
- **Admin:** "Novo anúncio a partir de texto" em Anúncios e na Moderação. A extração lê o texto; bloqueio e deduplicação como nos posts (aviso de anúncio parecido com "criar mesmo assim"). O anúncio entra em "A contatar" e o painel "Texto colado" substitui o "Post original".
- **Testado com a extração real** num texto fictício (XC90 T8 Inscription 2021/2022): todos os campos certos, confiança 0,95, aviso de duplicata na segunda vez.
- Privacidade (rascunho) passa a citar os anúncios colados.

**Pendências da 9a:** anúncios do admin não expiram sozinhos (o admin marca vendido ou expirado).

### 9b (aprovada e no ar em 12/11/2026; migrations aplicadas às 19:39 UTC)

- **Página `/anunciar`** ("Anuncie seu Volvo", no cabeçalho, no rodapé e no sitemap): condições em linguagem simples (as mesmas da página do convite, com as fotos enviadas no lugar das do post) e o formulário: carro (motores e versões filtrados por modelo, só os vendidos no Brasil), local, até 15 fotos, dados do vendedor e o aceite dos Termos do Anunciante.
- **Entra em moderação já autorizado** (aba "Autorizados"), com a comissão registrada. O WhatsApp não é comprovado: o admin confirma com o vendedor antes de aprovar. A descrição pública recusa telefone, e-mail, @ e links.
- **Fotos:** enviadas uma a uma depois do cadastro, com um token assinado de 2 horas; mesmo processamento da Fase 6. O admin vê as fotos na moderação e pode excluir.
- **Contra abuso:** campo armadilha, 3 anúncios por aparelho por dia (`public_listings_per_day`), blocklist e aviso de anúncio parecido. Fechado enquanto a comissão não estiver definida.
- **Banco** (`20261118120000_public_listings.sql`): `listing_submissions` (hash do IP, privada) e a configuração do limite.
- Privacidade (rascunho) cita o formulário e as fotos.
- **CPF do anunciante (pedido do dono do produto, 12/11):** obrigatório no formulário e na página do convite (de loja, o do responsável), com o CNPJ opcional para loja. Os dois são conferidos pelos dígitos verificadores, no navegador e no servidor (aceita o CNPJ alfanumérico de 2026). Ficam privados (`sellers.cpf`, um vendedor por CPF; migration `20261119120000_seller_documents.sql`) e aparecem só no painel do admin. Termos do Anunciante e Privacidade citam o CPF (nova versão dos termos, `2026-11-19-rascunho`).

**Pendências da 9b:** em produção, as fotos precisam da `SUPABASE_SERVICE_ROLE_KEY` na Vercel (sem ela, o formulário funciona sem fotos e avisa); o vendedor do formulário não ganha login (se quiser editar depois, usa "Reivindicar"); a reivindicação com login (Fase 6) ainda não pede CPF.

### 9c (aprovada em 13/11/2026)

Pesquisa em [`docs/fontes.md`](fontes.md). Conclusão: os portais (OLX, Webmotors, iCarros, Marketplace) não oferecem leitura de anúncios de terceiros, e a Webmotors veda raspagem; o caminho é o **estoque da própria loja, com autorização** (link de feed ou o Buy My Volvo como canal nos sistemas de gestão), e o Mercado Livre só com a conta do próprio vendedor (OAuth). Próximo passo depende de uma loja piloto para o feed.

**Decisões de 13/11 (dono do produto):**

- **Loja piloto:** a Matelli Motors topou a parceria. A maioria das revendas usa o **Revenda Mais**, que gera um link XML do estoque por portal parceiro (ver `docs/fontes.md`).
- **Portais (OLX, Webmotors, iCarros, Marketplace):** não vale procurar, porque somos concorrentes e não há leitura automática. Anúncio de lá só à mão (Fase 9a).
- **Backlog de aquisição:** campanhas pagas (Meta e Google Ads) para quem está vendendo ou procurando carro, levando para o "Anuncie seu Volvo". Antes, medir o envio do formulário como conversão.

## Fase 10: design (identidade, termos Volvo, controles)

**Aprovada e no ar em 13/11/2026** (sem migration; merge no `main` às 23:05 UTC, smoke test das páginas públicas em produção).

Pedido do dono do produto (13/11/2026): **refinar, não recriar**, mantendo a identidade nórdica, mas "mais marcada, mais presente". Ferramenta: a skill `impeccable` (`PRODUCT.md` e `DESIGN.md` na raiz; avaliações com dois agentes isolados, um de revisão de design e outro de detector e medições).

- **Avaliação inicial:** 27/40 (Aceitável). Escopo escolhido: os três problemas principais mais os controles; o painel de filtros fica para depois; a página fechada do "Anuncie" se resolve quando o dono definir a comissão.
- **10.1 Identidade:** placa do modelo em Gelo Azul, com o nome em Azul Fiorde e a linha de ficha da taxonomia ("SUV · 2ª geração"); neutros com degraus visíveis (cards em Papel sobre Neve); "Como funciona" numa faixa em Geada, com numerais de manual.
- **10.2 Termos Volvo:** "Entenda o nome" no anúncio (modelo, motor e versão explicados); motores com o combustível e versões com a definição na página de modelo; filtros com motores agrupados por combustível e "V40 (inclui Cross Country)"; dica sobre repasse.
- **10.3 Controles:** campos de 44px nos formulários públicos, Particular/Loja em blocos (CNPJ só para loja), seletor de fotos que avisa o que ficou de fora, dicas e erros lidos com o campo, botão de tema com o rótulo certo no escuro, alvos de toque de 44px no celular.
- **10.4 Polimento:** títulos equilibrados e parágrafos sem palavra sozinha, legenda da foto coerente com o botão de contato, Ficha em Papel, avisos em Geada inteira, aspas duplicadas na busca vazia, contagem da busca no tamanho Title, `DESIGN.md` sem divergências (o detector fica limpo).
- **Avaliação final:** 28/40 (Bom). Achados novos, para as próximas fases: a busca não entende carroceria ("suv" dá zero resultados); a placa ainda lembra um espaço vazio para quem avalia (sugestão: plaqueta de dados, sem "sem foto" repetido); a lógica dos nomes Volvo só aparece dentro do anúncio; as versões não têm descrição própria (precisa de texto editorial do dono do produto); o contato não diz o que acontece depois do WhatsApp; o formulário do vendedor é longo e pede a versão antes do ano; o painel de filtros continua denso (adiado).

**Pendências da Fase 10:** a comissão (dono do produto); o aviso "did not produce a static shell" do servidor de desenvolvimento já existia antes da fase (só em dev); conferir se o V90 Cross Country foi vendido oficialmente no Brasil (dono do produto); tarefa sugerida para tirar "Anunciado por…" dos resumos fictícios do seed.

**Decisões de 13/11 (dono do produto):** próxima frente, a **busca por carroceria** ("suv", "sedã", "perua", "hatch"); e um **rascunho de descrição por versão** (marcado REVISAR) para "Entenda o nome", que só vai ao ar depois da revisão do dono.

## Fase 11: busca por carroceria

**Aprovada e no ar em 13/11/2026** (sem migration; merge no `main` às 23:30 UTC).

Pedido do dono do produto (13/11/2026), a partir da avaliação final da Fase 10 ("suv" dava zero resultados).

- **Taxonomia:** carroceria por geração quando o modelo teve mais de uma (V40: 1ª perua, 2ª hatch, como já dizia o nome das gerações). O SQL gerado não muda (o gerador não grava a carroceria das gerações); sem migration.
- **Busca:** "suv", "sedã"/"sedan", "perua"/"station"/"sw", "hatch"/"hatchback", "cupê"/"coupé" e "conversível"/"cabriolet" viram o filtro `carroceria` (o painel sobrescreve, vazio = qualquer). Aviso quando o modelo digitado nunca teve aquela carroceria ("S60 é sedã, não perua.") ou a teve em outros anos ("O V40 perua é dos anos-modelo 1996–2004.").
- **Interface:** campo "Carroceria" no topo do painel de filtros; chip "SUV" em "Entendemos"; as palavras não reconhecidas em "Também buscamos o texto:"; a home troca "Explore por modelo" por "Explore por tipo e modelo" (modelos agrupados pela carroceria, cada grupo com "Todos os SUVs" e a contagem).
- **Testes:** leitura das carrocerias e avisos (unidade), as regras da taxonomia, buscas de aceitação nos anúncios fictícios (integração) e o caminho da home até a busca (e2e).

**Pendências da Fase 11:** o rascunho de descrição das versões espera a revisão do dono do produto (Dynamic e Kinetic a conferir na taxonomia).

## Fase 12: limpeza da fila antiga

Pedido do dono do produto (04/12/2026): não vale a pena levar ao site anúncio de mais de 20 dias; apagar de vez, só o que nunca foi publicado, contando da data do post mais recente.

- **Situação em 04/12:** nenhum anúncio publicado (comissão ainda não definida, então não há convite); a fila só crescia, porque anúncio de loja não expira enquanto o post está no perfil, e a primeira coleta (09/11) trouxe posts antigos das lojas.
- **Regra:** `queue_max_age_days` = 20 (Configurações; 0 desliga). A coleta não guarda post desconhecido mais antigo; o `process-posts` descarta post pendente mais antigo antes da IA.
- **Job `purge-stale-queue`:** apaga de vez anúncios nunca publicados e sem autorização além do limite (com convite, texto colado, correções e visitas) e os posts antigos que não sustentam anúncio mantido. Fica de fora: autorizado ou publicado, removido, e anúncio com contato, foto, reivindicação ou pedido de remoção. Ensaio conta sem apagar.
- **Produção:** depois do merge e da migration, ensaio pelo GitHub, contagens para o dono do produto, rodada de verdade com o ok dele e, só então, o job entra no agendamento diário (06h17).
- **De quebra:** dois testes dependiam do calendário (o limite por aparelho do formulário usava o relógio do banco, e não o mesmo da gravação; o teste do aviso "pode não estar mais disponível" partia de um anúncio que já tinha envelhecido). Corrigidos; a CI falharia no próximo envio sem isso.
- **Operação, para lembrar:** os jobs falharam com HTTP 500 de 01/12 16h a 02/12 15h (UTC), sem resposta do nosso código (provável instabilidade da Vercel ou do Supabase); voltaram sozinhos. O token da Meta vence em 07/01/2027.

**No ar em 04/12/2026:** migration aplicada e merge feito. O ensaio em produção (limite em 14/11) contou 105 anúncios (104 em moderação, 1 rejeitado; nenhum colado no admin nem com correção da moderação) e 2.469 posts; com o ok do dono do produto, a rodada de verdade apagou os 105 anúncios e 2.470 posts (mais um passou do limite entre as duas). O job entrou no agendamento diário (06h17).

**Operação:** o secret `MIGRATION_DATABASE_URL` do GitHub estava com a senha antiga do banco (a da Vercel já era a nova) e foi atualizado pelo dono do produto em 04/12. Trocou a senha do banco? Atualize os dois.

## Fase 13: alertas de busca e guias dos modelos

Pedido do dono do produto (05/12/2026), com a comissão definida e os primeiros convites às lojas: avisar por e-mail quem procura um Volvo quando entrar um anúncio que combine (alcance além do algoritmo do Instagram), e guias dos modelos para a busca orgânica. Decisões dele: **Resend** para o e-mail, envio **logo que entrar** (de hora em hora), alerta **por 6 meses, renovável**; guias de **XC60, XC40 + EX40, XC90 e V40 + V40 Cross Country**. Ordem: 13a (alertas) e depois 13b (guias), cada uma com a sua aprovação.

### 13a (aprovada e no ar em 05/12/2026; migration aplicada às 01:28 UTC)

- **Assinatura:** formulário "Avise-me" na busca (no topo quando não há resultado, no fim quando há), nas páginas de modelo e no anúncio vendido ou expirado (mesmo modelo, ±2 anos). E-mail + caixa de aceite; **double opt-in** pelo link do e-mail (48 h).
- **Envio:** job `send-search-alerts` de hora em hora, depois do `process-posts`. Usa a mesma consulta da busca pública, como `anon`, sobre os anúncios publicados desde o último aviso (`listings.published_at`, nova coluna preenchida por trigger e, para os já publicados, pela autorização). Até 10 anúncios por e-mail, com o total e o link da busca; e-mail que falha fica para a rodada seguinte.
- **Gerenciar:** um link assinado em cada e-mail (sem login) confirma, renova, cancela um ou todos. Cancelamento em um clique pelo programa de e-mail (`List-Unsubscribe`, RFC 8058).
- **LGPD:** e-mail só para os alertas; apagado ao cancelar, ao vencer (6 meses sem renovar) ou se não confirmado em 48 h. Hash do IP só por 24 h (limite por aparelho). Nada vai para o Google (as páginas do link não têm o Google tag). No admin, só contagens e a exclusão a pedido. Seção nova na Política de Privacidade (rascunho, para o advogado).
- **Para as lojas:** `/admin/alertas` mostra a procura por modelo e estado, argumento para o convite.
- **Para colocar no ar (dono do produto):** conta no Resend, domínio verificado no registro.br (DKIM/SPF), `RESEND_API_KEY` e `EMAIL_FROM` na Vercel (RUNBOOK 1.6). Sem isso o site não oferece alertas e nada quebra.

**No ar em 05/12/2026:** migration aplicada pelo workflow e merge feito. Os alertas só aparecem no site depois que o Resend estiver configurado na Vercel (RUNBOOK 1.6); até lá o job `send-search-alerts` roda de hora em hora sem nada para enviar.

### 13b (aprovada e no ar em 05/12/2026; sem migration)

- **Páginas:** `/guia/xc60`, `/guia/xc40` (XC40 + EX40), `/guia/xc90`, `/guia/v40` (V40 + V40 Cross Country) e o índice `/guia`. Cada guia: introdução, ficha (carroceria, anos-modelo no Brasil, gerações, combustíveis), gerações com uma nota, motores vendidos no Brasil por geração (com os anos quando são mais estreitos que a geração; desde a revisão, com as observações do dono do produto), versões (antes e depois da troca de nomes de 2023), o que checar antes de comprar, e a parte viva: faixa dos preços pedidos nos nossos anúncios, até 6 anúncios, links para as páginas de modelo e o alerta de busca.
- **Fonte dos fatos:** a taxonomia revisada em 07/11. Nada de preço de mercado, FIPE, desvalorização ou "defeitos crônicos"; os textos editoriais são poucos e descritivos (plataforma compartilhada, troca de nome do EX40, as duas vidas do V40).
- **Rascunhos:** os quatro estão com `reviewed: false`: no ar para revisão, mas `noindex`, fora do sitemap e sem links no site. A revisão do dono do produto liga tudo (um campo por guia em `src/content/guides.ts`).
- **Para revisar com atenção (na época):** as listas que vêm da taxonomia (versões Dynamic/Kinetic no XC60 e no XC90; o T6 nas duas gerações do XC60; os motores do V40 da 1ª geração, que a taxonomia não tinha e a página dizia) e as notas de geração.
- **Correção junto:** o formulário "Anuncie" oferecia motores a gasolina para o EX40; agora só os elétricos.

**No ar em 05/12/2026:** merge feito e CI verde. Em produção, os quatro guias e o índice respondem 200 com `noindex`, `/guia/XC60` redireciona (308), `/guia/xc70` dá 404 e o sitemap não tem guias. O formulário de alerta já aparece no site (busca, páginas de modelo e guias), sinal de que `RESEND_API_KEY` e `EMAIL_FROM` estão na Vercel.

**Revisão do dono do produto (05/12/2026), publicada no mesmo dia:**

- **Taxonomia** (exclusões por modelo, sem migration: `notInBrazil` no motor e `exceptModelIds` na versão, fora do SQL e do prompt): XC90 nunca teve T5 no Brasil; XC60 T6 só na 1ª geração; V40 Cross Country sem T3; XC40 Twin Motor desde 2022 e Single Motor desde 2023; Dynamic e Kinetic fora do XC90. A busca avisa ("No Brasil, o XC40 teve o Twin Motor a partir do ano-modelo 2022.") e a normalização reduz a confiança dessas combinações. O anúncio fictício do XC40 Twin Motor passou de 2021 para 2022.
- **Guias:** motores por geração, com as observações dele: XC60 T5 com duas mecânicas (Ford com Powershift até 2013/2014; Drive-E com Aisin de 8 marchas desde 2014/2014, mantido na 2ª geração, onde era o motor mais forte até o T8) e T6 com três (6 cilindros de 285 cv, uma evolução mais potente e o T6 Drive-E de 2015, só com tração dianteira); XC40 com P8/P6; XC90 1ª geração com 3.2, T6 2.9 biturbo e V8 (e o aviso de que não teve T5) e a frase das versões da 2ª geração; perua V40 com 2.0 (136 cv), 2.0 Turbo e T4 (200 cv), câmbio manual de 5 marchas ou automático. A nota "produzida na Holanda" saiu. Os quatro passaram a `reviewed: true`.
- **Ficaram de fora por dúvida** (regra dele: "não precisa informar se não temos certeza"): as potências da evolução do T6 6 cilindros e do T6 Drive-E (as fontes divergem entre 304 e 306 cv), a do 2.0 Turbo da perua e o número de marchas do automático da perua.
- **Ainda fora da taxonomia:** 3.2 e V8 do XC90 e os motores da perua V40 aparecem nos guias, mas a busca e a extração ainda não os reconhecem (incluir muda o prompt e pede as duas avaliações).

### 13c Recalls nos guias (no ar em 06/12/2026; migration só do D5)

**No ar em 06/12/2026:** merge feito e deploy da Vercel concluído. Em produção, os quatro guias têm a seção Recalls com o link para a página oficial da Volvo (nova aba); o XC90 mostra o D5 nos anos-modelo 2017 a 2020 e o 00011 em 2017, e o XC40 mostra o 00033 em 2022 a 2024. A migration `20261206120000_d5_xc90_from_2017.sql` foi aplicada em produção no mesmo dia, com o OK do dono do produto (workflow "Banco: migrations"; nenhuma pendente depois).

Pedido do dono do produto (05/12/2026): uma base de recalls por modelo. Os dados abertos do Senatran só têm totais anuais; ele escolheu os comunicados da Volvo Car Brasil e baixou os 35 PDFs à mão (34 campanhas, de 00001 a 00037; o 00001-2 repete o 00001; não há 00008 nem 00027 na página).

- **Dados:** `src/content/recalls.ts`, com palavras nossas: anos-modelo, peça, defeito e risco, reparo, o que fazer até o reparo e o início do atendimento. Os PDFs não vão para o site (marca e fotos de produto da Volvo): a seção linka a página oficial, com a consulta pelo chassi.
- **Guias:** seção "Recalls" por geração. XC90 2ª geração: 17 campanhas e mais duas de um carro só; XC60: 2 na 1ª geração e 10 na 2ª; XC40 + EX40: 8 + 2; V40: 2 no hatch e 1 no Cross Country. A 1ª geração do XC90 e a perua V40 não aparecem em nenhum comunicado desde 2016, e a página diz isso.
- **Ficam no arquivo para depois:** as campanhas de S60, V60, S90, S80, V70, XC70, C40/EC40, EX30 e EX90 (servem a guias futuros e ao aviso na página do anúncio).
- **Resolvido pelo dono do produto (06/12/2026):** o 00011 convoca XC90 **diesel** "2016–2017" e a taxonomia tinha o D5 no XC90 só desde 2018. O D5 chegou no ano-modelo 2017 (fabricação 2016): a taxonomia mudou (`brazil` do D5: XC90 2017–2020), o prompt da extração foi para `2026-12-06.1` (os dois gabaritos seguem com 100% dos campos) e a migration `20261206120000_d5_xc90_from_2017.sql` corrige `vehicle_engines.brazil_offers` nos bancos que já tinham a taxonomia (a coluna não é lida pelo site). O 00033 tem XC40 **elétrico** com chassi de 2021, que é o ano de fabricação: o XC40 elétrico começa no ano-modelo 2022, e o recall ficou 2022–2024.
- **Datas suspeitas nos PDFs:** o 00023 tem fabricação depois do início do atendimento e o 00030 repete a data de fabricação do XC90 do 00025; nos dois, valem os anos-modelo do título e do chassi.
- **Aviso de recall na página do anúncio (pedido do dono do produto, no ar em 06/12/2026):** seção "Recalls do <modelo> <ano>" nos anúncios no ar, com as campanhas do mesmo modelo e ano-modelo (motor e combustível tiram as que não são deste carro), cada uma abrindo com defeito, reparo e o que fazer até lá; o pedido do chassi na conversa e a consulta na página da Volvo; e o link para o guia. Sem migration.
- **Resolvido pelo dono do produto (06/12/2026):** o 00026 (pisca traseiro esquerdo) convoca o "XC40 2024" sem citar o EX40; o EX40 2024 é o mesmo carro, então entrou na campanha (guia e anúncio).

### Fila da moderação com páginas e filtro por modelo (pedido do dono do produto, 07/12/2026)

A tela de Moderação mostrava só os 100 primeiros da fila (havia 295 esperando), e o anterior/próximo da página do anúncio parava no 100º.

- **Páginas:** 50 por página, com links numerados (Anterior, 1 2 3…, Próxima) e "51–100 de 295 anúncios".
- **Filtro por modelo:** lista com os modelos que estão na fila e quantos anúncios cada um tem; combina com as abas das etapas (A contatar, Convite enviado, Autorizados), que passam a contar dentro do modelo escolhido. O título continua com o total da fila.
- **Página do anúncio:** anterior/próximo (e os atalhos J/K), "3 de 15" e a volta à fila respeitam o filtro; depois de aprovar, rejeitar ou registrar a recusa, abre o próximo do mesmo filtro, na ordem que o moderador via. Sem migration.

## Fase 14: contato direto (v3)

Pedido do dono do produto (11/12/2026): voltar ao modelo de agregador ("vamos começar simples mas vamos começar"). Os anúncios entram no site sem esperar a autorização do vendedor; o comprador fala direto com o vendedor, com uma mensagem dizendo que viu o carro no Buy My Volvo; o Buy My Volvo acompanha os contatos com as lojas para saber se a venda saiu; a cobrança (por anúncio ou por venda) vem depois. Decisões dele: anúncios entram sozinhos, conferindo se são do Brasil ("notei que passaram alguns que não são do Brasil no filtro anterior"); fotos do post no site, deixando claro que é anúncio de terceiro (escolheu a **incorporação oficial do Instagram**); publicar a fila de 295; acompanhamento 3 dias depois do contato; manter o formulário "Anuncie", gratuito e com CPF, para medir a procura. Duas etapas: 14a (contato direto) e 14b (acompanhamento).

### 14a (aprovada e no ar em 12/12/2026)

**No ar em 12/12/2026:** migration `20261211120000_direct_contact.sql` aplicada pelo workflow "Banco: migrations" (antes do merge: o código anterior convive com ela), merge na `main` e deploy da Vercel. O `publish-queue` rodou com o OK do dono do produto, primeiro em ensaio e depois de verdade: 307 na fila, **266 publicados**, 41 na moderação (26 sem os campos mínimos, 10 com resumo que repete a legenda, 7 que podem não ser do Brasil: `mrlu0g`, `sqc1kq`, `opcfx7`, `w50c2h`, `7tyi9b`, `ehb5jo`, `jippoc`, e 2 repasses com sinal; um anúncio pode ter mais de um motivo). O sitemap passou a ter os 266 e a página do anúncio mostra a incorporação do post, o crédito e o aviso de terceiro.

- **Banco** (`20261211120000_direct_contact.sql`): sai a exigência de `authorized_at` para `active`; a política pública volta a `status in ('active','sold','expired')`; a checagem da comissão em `listing_outreach` vira "autorizado tem termos"; a mensagem padrão do comprador volta a "Olá! Vi seu Volvo…" (só se ainda for a padrão da 8a). Nenhum anúncio muda de status na migration.
- **Pipeline:** publica sozinho com `canPublish` (confiança, campos mínimos, nenhum problema que bloqueia) e `brazilMarket` (`extraction/market.ts`: sinais fortes e fracos de Brasil e de fora, com nota para a moderação). O pré-filtro das hashtags usa a mesma checagem.
- **Fila de 295:** job `publish-queue`, uma vez, com ensaio antes. Ignora a confiança, mas segura campos mínimos, post que pode não ser do Brasil, resumo com contato ou copiado, repasse/ágio com sinal, modelo não vendido no Brasil, blocklist e vendedor que recusou o convite.
- **Contato:** `/r` grava o lead e vai para o WhatsApp do vendedor; sem telefone, para `/r/direct/<código>` (mensagem para copiar + Direct ou post). Anúncio fictício continua em `/r/previa`.
- **Página do anúncio:** crédito "Anúncio de @loja no Instagram", aviso "Anúncio de terceiro…" (quem vende é o vendedor; o site não participa da negociação nem recebe pelo carro), incorporação oficial do post (sem legenda, sem copiar nada; em modo de prévia, um quadro no lugar), botão "Falar com o vendedor no WhatsApp/Instagram".
- **Admin:** moderação com "Todos" e "Autorizados", nota do anúncio na primeira linha, aprovar sem autorização; Configurações só com a mensagem do comprador e a operação; painel de autorização só para o que já tem autorização ou recusa.
- **Formulário "Anuncie":** gratuito, sem comissão, com CPF; condições novas. Links de convite antigos mostram "Este convite não vale mais".
- **Textos jurídicos** (rascunhos): Termos do Anunciante v3, Termos de Uso e Privacidade de `2026-12-11` (contato direto, incorporação do Instagram, acompanhamento com vendedores).
- **Fica para a cobrança:** `authorized_at`, `listing_outreach`, `lib/authorization/` e as configurações da 8a (fora da tela).

**Pendências e perguntas da 14a:**

- Exemplos dos anúncios de fora do Brasil que passaram (códigos), para conferir a nova checagem.
- Revisão jurídica: divulgação de anúncio de terceiro com incorporação do Instagram (sem cópia) e o crédito à loja.
- A incorporação depende do Instagram: post apagado ou conta privada mostra o quadro do Instagram. (Desde a 14b.1, a busca também mostra os posts.)

### 14a.1 Home com os posts do Instagram (pedido do dono do produto, 12/12/2026)

"Não dá muita vontade de clicar nos anúncios porque não tem foto." Cortar um pedaço do post não é permitido (a Meta proíbe manipular o conteúdo incorporado) e a incorporação não entrega miniatura; pedir a permissão das lojas para usar as fotos ficou para depois ("vai acabar gerando trabalho que não vejo muita necessidade agora no começo").

- **Hero:** carrossel dos 6 anúncios mais recentes com post, no lugar da foto do site (que fica de reserva). Post inteiro reduzido, modelo, anos, km, cidade e preço embaixo; o clique abre o anúncio. A cada 7 s, com anterior, próximo e pausa; para com o ponteiro ou o foco em cima e não passa sozinho com movimento reduzido.
- **Anúncios recentes:** os 6 seguintes, sem repetir os do carrossel, com o post inteiro reduzido numa moldura 4:5 (foto do vendedor e placa usam a mesma moldura).
- **Peso e privacidade:** só o post visível do carrossel e o seguinte carregam; os dos cards, quando aparecem na tela. A Política de Privacidade (`2026-12-12-rascunho`) diz que a página inicial também mostra posts e que o Instagram recebe dados técnicos de quem a abre.
- **Correção junto:** o quadro do Instagram era criado no HTML do servidor e avisava a altura antes de a página escutar; agora é criado no navegador (também na página do anúncio).
- **Testes:** seed com 6 anúncios ativos com post de exemplo (placa no modo de prévia, nada chama o Instagram); e2e do carrossel; o post reduzido foi conferido com uma página que imita a incorporação.

### 14b Acompanhamento dos contatos (pedido do dono do produto, 12/12/2026)

- **Migration** `20261212120000_lead_followups.sql`: tabela `lead_followups` (uma linha por contato: quando e por onde o admin perguntou, a resposta, quem respondeu e a observação; RLS sem acesso público) e a configuração `lead_followup_after_days` (3, editável em Configurações). Só acrescenta; o código anterior convive com ela.
- **Tela Acompanhamento** (`/admin/acompanhamento`): contatos de 3 a 30 dias atrás, por vendedor (WhatsApp do anúncio, senão o @, senão o anúncio), em três abas: Para perguntar, Esperando resposta e Respondidos (60 dias). Ficam de fora os contatos que o vendedor já informou no painel, os da intermediação da 8a e os de anúncios fora do ar.
- **Mensagem pronta** (editável), com os anúncios e os códigos dos contatos, a pergunta se vendeu e a oferta de tirar o anúncio do site. "Abrir o WhatsApp" já leva o texto; sem telefone, "Copiar a mensagem" e "Abrir o Direct" do @buymyvolvo. Abrir (ou "Já perguntei") registra a pergunta e mostra o formulário da resposta.
- **Respostas por anúncio:** vendeu para quem veio do site (com o código do comprador), para outra pessoa, ainda à venda ou não respondeu; ou "Dispensar sem perguntar". Venda marca o anúncio como vendido e o resultado dos contatos (`leads.outcome`); tudo no `audit_log` do anúncio, que aparece no histórico.
- **Números:** perguntados, responderam, venderam pelo site, para outra pessoa, à venda e sem resposta (90 dias, por anúncio); no Início do admin, "Para perguntar se vendeu", "Vendas pelo site em 30 dias" e o alerta.
- **Monograma BMV** (pedido junto): ícone do site em branco sobre preto, letras condensadas desenhadas à mão (`src/app/icon.svg`); `npm run icons` gera o `favicon.ico` (16, 32 e 48 px) e o `apple-icon.png` (180 px). Substitui o ícone padrão do Next.

### 14b.1 Busca com os posts (pedido do dono do produto, 12/12/2026)

"Quando eu pesquiso por um modelo, na página que me traz os resultados de busca ainda não estamos mostrando os posts em miniatura do instagram." Os cards de `/busca`, das páginas de modelo, dos guias e do "veja também" mostram o post inteiro reduzido, como na home. A partir de 640px, quando algum card da grade tem post, todos usam a moldura 4:5; no celular (uma coluna), foto e placa continuam baixas e só o post fica alto. Cada post carrega quando chega perto da tela. A Política de Privacidade (rascunho) diz que essas páginas também mostram os posts.

**No ar em 12/12/2026:** migration `20261212120000_lead_followups.sql` aplicada em produção com o OK do dono do produto (workflow "Banco: migrations"; nenhuma pendente depois), merge feito (main em `daee543`) e deploy da Vercel concluído. Conferido no ar: busca, página de modelo e guia com os posts nos cards (no computador e no celular, sem erros), o monograma no `favicon.ico` e no `icon.svg`, e o dono do produto abriu o Acompanhamento no admin.

**Pendências e perguntas da 14b:**

- Corrigir uma resposta já salva ainda não tem botão: muda-se o status do anúncio em Anúncios.
- O WhatsApp abre no aparelho de quem está no admin (o número pessoal ou o da empresa, o que estiver ali); não há envio automático.

## Fase 15: SEO e busca por IA

Pedido do dono do produto (12/12/2026): "Precisamos melhorar o que der no SEO e AIEO do site, pra que ele apareça bem nas buscas do Google e Microsoft... termos como volvo usado, volvo (modelo) usado". O estudo mostrou que o site já estava bem montado (Lighthouse no celular: 91 a 98 de desempenho, CLS 0, acessibilidade 100), mas os títulos não tinham as palavras que as pessoas buscam ("usado", "seminovo"), as páginas não tinham imagem de compartilhamento e os robôs de IA recebiam o título e a descrição só no fim do HTML. O dono do produto aprovou a 15a como proposta ("Pode seguir como propôs").

### 15a (aprovada e no ar em 12/12/2026; sem migration)

1. **Títulos e H1** com "usados e seminovos à venda"; título do anúncio com anos, "usado"/"seminovo" e lugar.
2. **Robôs de IA** (ChatGPT, Perplexity, Claude, DuckDuckGo, Meta, Amazon) recebem os metadados no primeiro `<head>`, como o Googlebot; o robô do Bing, que alimenta o Copilot, já recebia.
3. **Imagem de compartilhamento** gerada para páginas de modelo, guias e anúncios sem foto (`/og/...`), com a placa do modelo.
4. **Dados estruturados:** `Organization` com logo e Instagram, `CollectionPage` + `ItemList` nas páginas de modelo e em `/volvo`, imagem nos guias.
5. **Preço ou km fora do comum vão para a moderação** (preço acima de 2× o normal do modelo; menos de 1.000 km em carro com mais de um ano), também quando a legenda é editada. O job de uma vez `hold-unusual-values` devolve à moderação os anúncios do Instagram já no ar nessa situação; o do XC60 D4 de R$ 1.750.000 (`p8du80`, que esticava a faixa de preços do XC60) foi aprovado pelo dono do produto para sair.
6. **Sitemap** com a data do anúncio mais novo em cada página de modelo; **IndexNow** (`ping-indexnow`, toda hora) para o Bing saber logo dos anúncios novos, vendidos e removidos.
7. **Links do anúncio** para as páginas do modelo, do motor, da versão e do estado (só as indexáveis).

**No ar em 12/12/2026:** merge feito com o OK do dono do produto (main em `bd0ecd6`) e deploy da Vercel concluído. Conferido no ar: títulos novos na home, nas páginas de modelo e nos anúncios; título, descrição, canonical e `og:image` no primeiro `<head>` para o robô de busca do ChatGPT; imagens em `/og/...`; `/indexnow-key.txt`; `lastmod` das páginas de modelo no sitemap; links do anúncio para as páginas do modelo. O `ping-indexnow` passa a rodar no agendamento de hora em hora.

**Varredura em produção (13/12/2026):** o ensaio do `hold-unusual-values` achou 6 anúncios. O dono do produto manteve o `81s40o` (corrigiu a quilometragem para 67.000) e mandou tirar os outros 5 (`uhg1nb`, `p8du80`, `d4r7cl`, `7y4qbv`, `0otw92`), que foram para a moderação; para apagar de vez, é **Rejeitar** na moderação. Dois deles eram de fora do Brasil (Índia e Turquia), vindos de hashtag: daí a Fase 16.1.

Ficou para outro momento (pedido do dono do produto): o cadastro no Bing Webmaster Tools (importando do Search Console) e a conferência do primeiro `ping-indexnow`.

### 15b e 15c (propostas, aguardam o dono do produto)

- Exportação do Search Console (consultas e páginas) para escolher as próximas páginas pelas buscas reais.
- Página "Sobre" (quem está por trás do site, como os anúncios chegam, contato): pede os dados que o dono do produto quiser mostrar.
- Página por loja (os anúncios de uma conta do Instagram), se fizer sentido para as lojas.
- Depois: páginas por ano e por cidade (só com anúncios suficientes, para não virarem páginas quase iguais), uma `/volvo` mais rica, perguntas frequentes com os nossos dados, novos guias, um relatório mensal dos preços pedidos e links de fora (Made by Sweden, imprensa, fóruns).

## Fase 16: contas sugeridas e filtro do Brasil

Pedido do dono do produto (13/12/2026): "fazendo a varredura por hashtags nós encontramos além dos anúncios as lojas que estão anunciando… podemos pegar essas contas e popular a fonte de dados de lojas e particulares com os @ do instagram! dessa forma teremos um acompanhamento mais rápido dos anúncios." A API de hashtags não diz quem postou; o caminho legítimo é o @ que a própria legenda cita, conferido pelo Business Discovery, com a decisão de seguir sempre do admin. Aprovado como proposto ("pode seguir como sugeriu no restante também").

### 16.1 Filtro do Brasil mais firme (sem migration)

Um anúncio da Índia e um da Turquia foram ao ar pela hashtag: o celular indiano de 10 dígitos parecia um celular brasileiro antigo (DDD 98, MA), "AC" (ar-condicionado) parecia o Acre, e nada indiano ou turco estava nas listas. Agora contam como estrangeiros: rúpias (₹, Rs, INR, lakh, o agrupamento 12,50,000), lira turca (₺, TL), dirham e rupia paquistanesa; palavras de anúncio da Índia e da Turquia, as letras turcas (ı, ş, ğ) e cidades da Índia, da Turquia, do Golfo e do Paquistão. Só conta como sinal do Brasil o telefone escrito do jeito de hoje (celular com o 9 ou fixo 4-4), o estado pelo nome ou pela sigla em maiúsculas (nunca "AC"; em legenda toda em maiúsculas, só "/SP", "- SP" ou "(SP)") e a sigla em minúsculas marcada ("curitiba/pr", "em sp"). Os dois gabaritos continuam com 100% no pré-filtro; a única mudança de veredito foi um post de Montenegro que antes passava pelo "ba".

### 16.2 e 16.3 Contas sugeridas (migration `20261213120000_source_suggestions.sql`)

- **Job `suggest-sources`** (toda hora, sem chamar a API): lê os @ das legendas dos anúncios de hashtag do Brasil (anúncio não rejeitado nem removido). Nunca sugere o @buymyvolvo, a Made by Sweden, as contas oficiais da Volvo, contas já seguidas, na blocklist ou de anúncio removido.
- **`/admin/fontes/sugeridas`:** cada conta com os anúncios que a citam. **Conferir** lê o perfil e os 25 posts mais recentes pelo Business Discovery (guarda o perfil e as contagens, nunca as legendas) e mostra quantos parecem anúncios de Volvo no Brasil e o que a bio diz; conta pessoal vai para "Não lidas pela API". **Acompanhar** (só depois de conferir) põe a conta em Fontes; **Dispensar** tira da lista (dá para voltar).
- **Posts adotados:** a conta seguida assume os posts dela que a hashtag achou primeiro. O anúncio passa a mostrar "Anúncio de @loja", ganha o @ para o contato pelo Direct quando não tinha (`listing.source_adopted` no `audit_log`), sai do aviso "pode não estar mais disponível" e é relido a cada 3 horas (vendido e post apagado saem do ar sozinhos).

**No ar em 13/12/2026:** com o OK do dono do produto, a migration foi aplicada em produção pelo `db-migrate.yml` antes do merge (a tela nunca rodou sem a tabela), e o main foi para `7dcc1d0`; deploy da Vercel e CI verdes. Conferido no ar: home, páginas de modelo, `/admin/fontes/sugeridas` (pede login, `noindex`). O ensaio do `suggest-sources` em produção leu 3 posts de hashtag com @ e não achou conta nova para sugerir (todos os @ citados caíram nas exclusões: site, Made by Sweden, Volvo, contas já seguidas, blocklist ou anúncio removido): a lista cresce com os próximos anúncios de hashtag.

## Fase 17: agendamento confiável e fila inteira

Pergunta do dono do produto (13/12/2026): um S60 postado pela @luxxrepasses (fonte cadastrada) três dias antes não estava no site. Diagnóstico: o post existe e a API o devolve; a coleta das lojas o gravou em 11/12. Ele estava na fila do `process-posts`, atrás de uns 900 posts. Desde 07/12 o agendamento do GitHub Actions rodava 1 ou 2 vezes por dia em vez de toda hora, e cada rodada processava só 50 posts, enquanto as hashtags trazem de 270 a 425 por dia: a fila chegou a cerca de 1.400 posts (uns 94% descartados de graça pelo pré-filtro; algo como 80 a 100 anúncios esperando). Aprovado como proposto, com o Supabase Cron como disparo ("pode seguir como sugeriu. vamos usar o supabase cron.").

1. **`process-posts` com a fila inteira:** lotes de 100 até a fila acabar ou o orçamento de tempo (240 s) passar; estatística `pendingLeft` e alerta a partir de 300 posts esperando.
2. **Sem depender da hora exata:** o workflow chama todos os jobs de rotina em toda rodada, com `?if_due=1`; os diários (`token-health`, `expire-listings`, `purge-stale-queue`) só rodam se a última rodada completa tiver mais de 20 h.
3. **Lojas lidas até um post conhecido:** depois das 2 páginas de sempre, a coleta segue (até 8 páginas) enquanto a página não tiver post já gravado nem post mais velho que a idade máxima da fila.
4. **Supabase Cron** (`supabase/cron/schedule.sql`, sem migration): `pg_cron` + `pg_net` chamam `/api/cron/<job>?if_due=1&background=1` (202 na hora, o job roda depois da resposta), com o segredo no Vault. O dono do produto ativa as extensões, cria o segredo e roda o script no SQL Editor (RUNBOOK). O GitHub fica de reserva.

**No ar em 13/12/2026 (noite):** merge com o OK do dono do produto (main em `1e2b328`), deploy da Vercel e CI verdes. Duas rodadas do `process-posts` pelo workflow esvaziaram a fila: 1.765 posts processados (1.635 descartados pelo pré-filtro sem IA, 36 que não eram anúncio, 4 com mais de 20 dias), 61 anúncios publicados, 7 na moderação e 22 juntados a anúncios que já existiam. O S60 da @luxxrepasses (`7791ds`) e os outros três Volvos da loja estão no ar; a busca passou de 275 para 334 anúncios. Falta o dono do produto configurar o Supabase Cron (RUNBOOK); até lá, o workflow do GitHub segue como único disparo.

**Supabase Cron no ar em 15/12/2026:** as chamadas recebiam 401 porque o segredo do Vault foi gravado como `CRON_SECRET` (maiúsculas; o script procura `cron_secret`) e o valor novo da Vercel ainda não tinha redeploy. Corrigido pelo dono do produto, as chamadas passaram a 202 às 17h20; os ensaios confirmaram o aviso ao Bing das 17h40 e a leitura das 18 lojas das 18h05. RUNBOOK com as duas armadilhas.

**Idade máxima da fila: 90 dias** (dono do produto, 17/12/2026). Um V40 e uma V60 da @wellingtonwagy (posts de 13/11 e 01/10, entre os 50 mais recentes da conta, legendas que passam no pré-filtro) não entravam: a conta foi cadastrada depois de 03/12 e a coleta não guardava post desconhecido com mais de 20 dias. Lojas que postam pouco deixam o carro meses no mesmo post. Mudado em Configurações (sem código); a limpeza diária passa a apagar os anúncios nunca publicados só depois de 90 dias. As hashtags não mudam (a API só devolve as últimas 24 h).

## Fase 16.4: sugestão assistida de contas

Pergunta do dono do produto (17/12/2026): "a população de contas de instagram que vêm pela leitura de hashtags não está acontecendo". Diagnóstico: o `suggest-sources` roda, mas em produção só 3 posts de hashtag com anúncio citam algum @, todos já excluídos. Nas últimas 24 h das 19 hashtags lidas (sem gastar vaga nova): 421 posts, 33 anúncios de Volvo do Brasil, só 1 com "@" e nenhum @ que servisse. Quem posta não se cita (o nome já aparece em cima do post), a API de hashtags não diz o autor e o oEmbed só serve para exibir. Aprovado ("Pode fazer"): o admin lê o @ no post e digita.

- **Fontes → Contas sugeridas → "Anúncios sem conta"** (migration `20261217120000_post_author_review.sql`): anúncios de hashtag no ar ou em moderação sem @ conhecido, sem post de loja seguida e sem conta ligada a nenhum post, do post mais novo ao mais antigo (até 50). Cada um com o link do post e o campo "Conta que postou" (aceita @, nome ou link do perfil; recusa o link do post e as contas do site, da Made by Sweden e da Volvo).
- **Sugerir conta** cria a sugestão com o post como prova (ou soma a prova) e segue o fluxo de sempre: Conferir, Acompanhar ou Dispensar. Conta dispensada volta para conferir; conta já seguida fica registrada como acompanhada. **Pular** tira o anúncio da lista; uma repostagem do carro traz de volta.
- **Tela do anúncio no admin** (post de hashtag sem @): as contas ligadas ao post e o mesmo campo. O histórico mostra "Informou a conta do post" e "Pulou a conta do post".
- Nada é lido do post automaticamente. O @ digitado não vira crédito público: o "Anúncio de @…" continua vindo da API, quando a conta é acompanhada e a coleta assume o post.

## Fase 18: contatos confirmados

Pergunta do dono do produto (23/12/2026): "o painel admin mostra MUITO contato … não consigo acreditar que tem tudo isso de contato". Diagnóstico com duas consultas agregadas no SQL Editor (30 dias): 219 contatos para 1.015 visitas; 167 com origem na página do anúncio, de 166 aparelhos em 165 anúncios; 51 sem origem (link `/r/` aberto direto) de um mesmo "navegador"; 154 só em 19/12, 129 deles às 13h. Robôs que fingem ser navegador, trocam de IP a cada pedido e mandam o `Referer`. Aprovado ("Plano inteiro"):

- **18.1 Clique confirmado:** botão assinado (HMAC do código, da rede que abriu a página e do minuto; 2 h), `Sec-Fetch-Site` igual a `same-origin` quando existe, e programa que se diz Chrome/Firefox moderno sem o cabeçalho é barrado. Barrado volta ao anúncio sem lead e sem telefone ("Toque no botão de novo"), com contagem diária por motivo. Sem os cabeçalhos (iPhone), passa: confirmado se veio da página, senão não confirmado.
- **18.2 Link do contato na mensagem:** `{url}` passa a ser `/a/<ref>`; a prévia do aplicativo e a abertura em outra rede gravam só as datas e o aplicativo.
- **18.3 Painéis:** só confirmados em Leads, Início, Acompanhamento, painel do vendedor e Vendedores; funil, filtrados por motivo, últimos contatos com os sinais, alerta de pico, visitas contadas pelo navegador; leads antigos reclassificados pela migration.
- **18.4 Acompanhamento:** resposta "Não recebeu mensagem com esse código".
- Limites conhecidos: um robô que rode um navegador de verdade, abra a página e clique da mesma rede passa como confirmado; o pico e os sinais da mensagem ajudam a enxergar isso. A assinatura vale por rede, não por aparelho: o celular que troca de Wi-Fi para 4G entre abrir a página e tocar no botão precisa tocar de novo.
