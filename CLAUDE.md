@AGENTS.md

# CLAUDE.md: convenções do projeto

Agregador e buscador de anúncios de **Volvo seminovos e usados no Brasil**, com **contato direto** desde a Fase 14: o anúncio de terceiro vai ao ar sozinho (com Remover | Reivindicar em toda página) e o botão leva o comprador ao WhatsApp ou ao Instagram do próprio vendedor, com uma mensagem dizendo que viu o carro no Buy My Volvo. (A intermediação da Fase 8a foi desligada em 11/12/2026.) Fontes: posts do Instagram coletados **só pela API oficial da Meta** e anúncios cadastrados direto no site. Nome: **Buy My Volvo** (`NEXT_PUBLIC_SITE_NAME`), domínio **buymyvolvo.com.br**, com links cruzados para a comunidade Made by Sweden (madebysweden.com.br). Operação em produção: [`RUNBOOK.md`](RUNBOOK.md).

A especificação completa está em `docs/PROMPT.md`. O plano revisado e as decisões em aberto estão em `docs/plano.md`.

## Forma de trabalho

- O projeto anda **por fases** (`docs/PROMPT.md`, seção 13). Antes de cada fase, apresente um plano curto. Ao fim de cada fase: `npm run check`, `npm run test:e2e`, preview visual (screenshots), lista de pendências. **Pare e espere a aprovação do usuário** antes de seguir.
- Quando a decisão for ambígua ou de negócio, **pergunte**. Não invente credenciais, domínios, preços de planos ou textos jurídicos definitivos.
- **Idiomas:** converse em **português do Brasil**. Código, identificadores, tabelas, colunas e mensagens de commit em **inglês**. Toda a interface em **PT-BR**.
- Commits pequenos e descritivos ao fim de cada etapa relevante.
- Não adicione dependências pesadas sem justificar.

## Stack

- **Next.js 16** (App Router, TypeScript estrito, Server Components). `cacheComponents` e `partialPrefetching` estão ligados em `next.config.ts`: os dados são dinâmicos por padrão e o cache é opt-in com `"use cache"`. Antes de usar uma API do Next, **leia o guia em `node_modules/next/dist/docs/`**, porque esta versão difere do que você conhece. `middleware` agora se chama `proxy`.
- **Tailwind CSS v4** + **shadcn/ui** (estilo `base-nova`, primitivas **Base UI**, não Radix). Para adicionar componentes: `npx shadcn@latest add <nome>`. Os tokens de cor ficam em `src/app/globals.css` (neutros escandinavos + acento azul-aço; claro e escuro via `next-themes`, classe `.dark`).
- **Supabase** (Postgres, Auth, Storage). Migrations SQL versionadas em `supabase/migrations/`. **RLS em todas as tabelas.**
- **Busca:** Postgres full-text (`portuguese`) + `unaccent` + `pg_trgm`. Só proponha Meilisearch/Typesense se o Postgres se mostrar insuficiente.
- **IA:** Anthropic API, modelo de extração configurável (`ANTHROPIC_MODEL_EXTRACTION`, padrão `claude-haiku-5-5`), **structured outputs** (`output_config.format` com o schema Zod) e nova validação Zod com 1 retry. O Haiku 5.5 **rejeita `temperature`**: a previsibilidade vem de `thinking: disabled` + `effort: "low"`. O prompt de sistema é gerado da taxonomia, fica byte-estável e vai em cache (`cache_control`); dados do post só na mensagem do usuário, entre aspas, como dado (nunca como instrução). Antes de mexer no código da API, carregue a skill `claude-api`.
- **Testes:** Vitest (unidade, `*.test.ts` ao lado do código) e Playwright (e2e em `tests/e2e/`, projetos `desktop` e `mobile`).
- **Deploy:** Vercel (plano Hobby por enquanto: só uso não comercial) + Supabase. Crons protegidos por `CRON_SECRET`, idempotentes e com lock, chamados pelo **Supabase Cron** (`supabase/cron/schedule.sql`, desde a Fase 17), com o GitHub Actions (`.github/workflows/jobs.yml`) de reserva e para rodar à mão. Migrations de produção pelo workflow manual `db-migrate.yml` (nunca o seed).

## Comandos

| Comando                     | O que faz                                                                                                  |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `npm run dev`               | Servidor de desenvolvimento (http://localhost:3000)                                                        |
| `npm run build`             | Build de produção                                                                                          |
| `npm run lint`              | ESLint (`lint:fix` para corrigir)                                                                          |
| `npm run format`            | Prettier, com ordenação de classes Tailwind (`format:check` só verifica)                                   |
| `npm run typecheck`         | Gera os tipos de rota e roda `tsc --noEmit`                                                                |
| `npm test`                  | Vitest (`test:watch` em modo watch)                                                                        |
| `npm run test:e2e`          | Playwright. Em sandbox sem browser, use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`                              |
| `npm run check`             | format:check + lint + typecheck + test + build (critério de fim de fase)                                   |
| `npm run db:setup`          | Aplica migrations pendentes e carrega os anúncios fictícios (só banco local)                               |
| `npm run db:status`         | Lista as migrations pendentes sem aplicar (`db:migrate` aplica só as migrations)                           |
| `npm run db:reset`          | **Só local:** apaga tudo, migra e popula de novo                                                           |
| `npm run db:generate`       | Gera a migration da taxonomia e o `supabase/seed.sql` a partir do TypeScript                               |
| `npm run extract:eval`      | Avalia a extração: 40 legendas fictícias ou `--set=real` (35 reais); `--offline`: só pré-filtro, sem custo |
| `npm run job -- <job\|all>` | Jobs de coleta e manutenção (`--dry-run`, `--fixtures`, `--force`, `--only=@loja`, `--limit=N`)            |
| `npm run sources -- <cmd>`  | Contas e hashtags monitoradas: `list`, `add @loja`, `add-hashtag tag`, `pause`, `resume`, `add-fixtures`   |
| `npm run leads`             | Leads recentes (`--days=7`, `--limit=50`) até o admin da Fase 5                                            |
| `npm run icons`             | Gera `favicon.ico` e `apple-icon.png` a partir do monograma em `src/app/icon.svg`                          |

## Estrutura

```
src/
  app/                   rotas: / , /busca , /volvo (+ /[modelo]/[versão|uf]/[uf]), /anuncio/[slug] (+ /remover, /reivindicar), /anunciar (+ /enviado, /fotos), /autorizar/[código] (convite antigo), /r/[código] (+ /previa, /direct), /a/[código], /admin, /vendedor (+ /anuncios/[id]), /alertas/[código], /api/alertas/[código]/cancelar, /guia (+ /[modelo]), /termos, /privacidade, /termos-do-anunciante, /auth/callback, /fotos/[...] (só local), /api/cron/[job], /og/... (imagens de compartilhamento), /indexnow-key.txt, sitemap.xml, robots.txt
  components/            componentes do site; ui/ = shadcn; search/ = busca e filtros; admin/ = telas do admin; alerts/ = formulário do alerta; analytics/ = banner de cookies e eventos
  content/               textos editoriais (checklists por modelo, buscas populares, textos das páginas de modelo, guias dos modelos em guides.ts, recalls da Volvo em recalls.ts) e jurídicos (legal.ts, seller-terms.ts)
  lib/
    env/                 validação de env (schema.ts, public.ts, server.ts)
    taxonomy/            modelos, gerações, motores, versões (data.ts = fonte única)
    search/              parseQuery, places (UF/cidades), filters (URL ⇄ filtros, chips), where (SQL da busca)
    listings/            queries (server-only), format (pt-BR)
    db/                  pool Postgres + asAnon()
    extraction/          pré-filtro, schema, prompt, extract (Claude), normalize, dedupe, pipeline
    instagram/           cliente da Graph API (graph.ts), recursos (api.ts) e Instagram fictício (fixtures.ts)
    jobs/                executor (trava + job_runs + dry-run), coleta, manutenção e registro dos jobs
    leads/               código do lead, mensagem (message.ts), links (contact.ts), hash/robôs (request.ts), recordClick (record.ts)
    admin/               acesso (auth, access), formulário, anúncios, anúncio colado (manual.ts), configurações e painel inicial do admin
    authorization/       convite assinado e autorização do vendedor (Fase 8a, desligada na Fase 14; mantido para a cobrança futura)
    submissions/         formulário público "Anuncie" (opções, validação, criação, token das fotos)
    sellers/             acesso e sessão do vendedor, perfil, termos, reivindicação e painel
    removals/            pedido de remoção sem login
    photos/              fotos do vendedor: processamento (sharp), armazenamento (Supabase ou local) e banco
    billing/             planos (só estrutura) e a interface BillingProvider
    alerts/              alertas de busca: filtros, link assinado, e-mails (Resend), dados e job de envio
    guides/              guias dos modelos: fatos da taxonomia + textos de content/guides.ts (guide.ts, puro)
    recalls/             recalls por anúncio (modelo, ano-modelo, motor e combustível) e os textos que o guia também usa (recalls.ts, puro)
    seo/                 páginas por modelo/versão/UF (landing.ts, puro), contagens (queries.ts) e JSON-LD
    analytics/           consentimento (LGPD), Google tag (GA4/Ads) e itens dos eventos
    auth/                login por link no e-mail (Supabase) e retorno das sessões
scripts/db/              CLI de banco (migrate, seed, reset, generate) + fixtures fictícias
scripts/extract-eval.ts  avaliação da extração (relatórios em evals/extraction/reports/)
scripts/job.ts           roda jobs localmente · scripts/sources.ts: fontes monitoradas
evals/extraction/        gabaritos: 40 legendas fictícias e 35 reais anonimizadas (dataset-real.ts) + placar
supabase/
  migrations/            SQL versionado (formato Supabase CLI)
  cron/schedule.sql      agendamento dos jobs no Supabase Cron (roda-se à mão no SQL Editor de produção; não é migration)
  local/bootstrap.sql    recria roles/schemas do Supabase num Postgres comum (só local)
  seed.sql               GERADO: anúncios fictícios (nunca em produção)
tests/
  integration/           Vitest contra TEST_DATABASE_URL (RLS, buscas de aceitação)
  unit/                  Vitest sem banco
  e2e/                   Playwright (desktop + mobile)
docs/                    PROMPT.md, plano.md, meta-setup.md, login-google.md, login-email.md, fontes.md (outras fontes de anúncios)
RUNBOOK.md               colocar no ar, rotina e incidentes
.github/workflows/       ci.yml, jobs.yml (agendamento), db-migrate.yml (manual)
```

## Banco de dados

- **Postgres direto** (driver `postgres`, sem ORM) via `DATABASE_URL`. No Supabase, use a URL do pooler (modo transaction); o pool já usa `prepare: false`.
- **Migrations** em `supabase/migrations/AAAAMMDDHHMMSS_nome.sql`. Nunca edite uma migration já aplicada em produção; crie outra. O runner (`scripts/db/lib.ts`) registra em `supabase_migrations.schema_migrations`, a mesma tabela do Supabase CLI.
- **Taxonomia:** edite `src/lib/taxonomy/data.ts` e rode `npm run db:generate`. Revisada pelo dono do produto em 07/11/2026; o que ainda é dúvida leva `review`. Um teste falha se o SQL gerado estiver desatualizado. Itens duvidosos levam `review: "..."`, que vira `-- REVISAR:` no SQL.
- **RLS em toda tabela nova**: `enable row level security`, `revoke all ... from anon, authenticated`, e só então `grant select (colunas)` + policy para o que for público. Um teste de integração falha se alguma tabela de `public` estiver sem RLS.
- **Leituras públicas** passam por `asAnon()` (`set local role anon`), então a RLS vale também no servidor. Liste as colunas explicitamente: `anon` tem grants por coluna (telefone, legenda e campos internos ficam de fora).
- **Escritas** só no servidor, com o papel dono das tabelas. O navegador nunca fala com o banco.
- Dados fictícios: telefones com DDD 20 (inexistente), sem fotos, sem links para posts reais. `NEXT_PUBLIC_DEMO_MODE=true` mostra o aviso de prévia.

## Busca

- `parseQuery(texto)` é determinístico e sem IA: regex para km/ano/preço, depois um dicionário de aliases (taxonomia + lugares) com n-gramas de até 5 palavras e segmentação de tokens colados ("s60t5"). O que sobra vai para full-text (`pt_unaccent`) com fallback por trigram (erros de digitação).
- Regras de produto: "v40" inclui o V40 Cross Country; "ultimate"/"ultra" incluem as versões Dark ("ultimate dark" restringe); "xc40 elétrico" inclui o EX40; "c40" ⇄ "ec40"; "polestar" = Polestar Engineered (a série Polestar 2014–2018 não veio ao Brasil); "São Paulo"/"Rio de Janeiro" sozinhos = estado, com atalho para a cidade; "cidade de…", "capital" e "sampa" = cidade.
- **Mercado brasileiro:** `brazil: false` na taxonomia marca o que nunca foi vendido oficialmente aqui (V90, S60/V60 Cross Country, B4/B5/B6, D3/D4, T2, Summum, Polestar 2014–2018, V70 3ª geração). A busca continua reconhecendo esses termos e mostra um aviso, mas eles saem das opções do painel de filtros. Motores com `brazil: [...]` (T3, T4, D5) só valem nos modelos/anos listados. Exclusões por modelo (dono do produto, 05/12/2026): `notInBrazil` no motor (XC90 sem T5; XC60 T6 só na 1ª geração; V40 Cross Country sem T3; XC40 Twin Motor desde 2022 e Single Motor desde 2023) e `exceptModelIds` na versão (Dynamic e Kinetic fora do XC90). `brazilYearsFor()` junta tudo; não vão para o SQL nem para o prompt (a normalização reduz a confiança e a busca avisa: "No Brasil, o XC60 teve o T6 nos anos-modelo 2009–2017."). Os anúncios fictícios só usam combinações vendidas no Brasil (há teste para isso).
- URL: `q` é o texto; parâmetros explícitos do painel (`modelo`, `motor`, `versao`, `combustivel`, `cambio`, `vendedor`, `ano_min`, `ano_max`, `preco_min`, `preco_max`, `km_max`, `uf`, `cidade`, `repasse`, `carroceria`, `texto`, `ordem`, `pagina`) **sobrescrevem** o que veio do texto, inclusive quando vazios (= "qualquer").
- **Carroceria (Fase 11):** "suv", "sedã"/"sedan", "perua"/"station"/"sw", "hatch", "cupê"/"coupé" e "conversível"/"cabriolet" viram filtro (`carroceria=suv|sedan|perua|hatch|cupe|conversivel`). Quem diz a carroceria é a taxonomia (`bodyTypes` do modelo; da geração quando o modelo teve mais de uma: V40 1ª perua, 2ª hatch), por `bodyTypeMatches()`, sem migration. Modelo digitado que nunca teve aquela carroceria gera aviso ("S60 é sedã, não perua."). A home agrupa os modelos pela carroceria da geração mais recente (`primaryBodyType`). O texto que a busca não reconhece aparece como "Também buscamos o texto:", nunca como "Entendemos".
- **Repasse:** "repasse" no texto filtra só repasses e "sem repasse" os exclui (`repasse=so|sem` na URL). Cards mostram o selo "Repasse" e a página do anúncio, o quadro de cuidados (repasse ou ágio) e a linha "O anúncio menciona: …". Os alertas públicos saem de `red_flags` (`PUBLIC_ALERTS` em `listings/queries.ts`; `sem_contato` é interno) e dizem só o que o próprio post declara.

## Extração (Fase 2)

- Ordem do pipeline (`src/lib/extraction/pipeline.ts`): blocklist → pré-filtro (regex, sem IA) → Claude → normalização e coerência → blocklist do telefone → deduplicação → publica (`canPublish`: `confidence ≥ publish_confidence_threshold`, campos mínimos e nenhum problema que bloqueia; e `brazilMarket` diz que o post é do Brasil) ou manda para moderação. Cada `raw_post` sai de `pending` uma única vez; a exceção é o reprocessamento explícito dos que deram **erro** na extração (`requeueFailedRawPosts`: `?retry_errors=1` na rota, `--retry-errors` no CLI ou a opção do workflow), depois de corrigir a causa. O alerta do `process-posts` mostra as mensagens de erro (sem chaves).
- A normalização é a fonte da verdade: re-lê preço/km dos trechos originais (`price_text`, `km_text`), casa a taxonomia, valida telefone (E.164, DDD válido) e **reduz a confiança** em combinações impossíveis ou não vendidas no Brasil.
- O resumo precisa ser em palavras próprias: se repetir 8 palavras seguidas da legenda, a confiança cai e o anúncio vai para moderação.
- O resumo é público (página e meta description) e o telefone não: frases que só dizem como contatar saem; telefone, @ ou link no resumo mandam para moderação; preço no resumo reduz a confiança.
- **Pré-filtro por origem** (`prefilter(caption, { origin })`): post de loja cadastrada (Business Discovery) pula a checagem de Brasil; post de hashtag precisa de R$, +55 ou telefone com DDD **e** passar por `brazilMarket`. Sigla de UF só conta em maiúsculas.
- **Mercado brasileiro do post** (`extraction/market.ts`, puro): `brazilMarket(caption, { origin })` junta sinais fortes (loja cadastrada, R$/reais, +55; contra: moeda estrangeira, telefone com outro código de país) e fracos (telefone com DDD escrito do jeito de hoje, cidade, estado, IPVA/Detran/laudo cautelar; contra: ñ e letras turcas, palavras de Portugal, Angola, Espanha, Itália, Índia, Turquia etc., cidades de fora; detalhes na Fase 16). Publica só com sinal forte do Brasil, ou sinal fraco e nada estrangeiro; o resto vai para a moderação com a nota (`marketNote`) em `review_note`. Palavra nova na lista: confira antes os falsos positivos ("usa", "roma", "florida", "braga" e "financiamos" já saíram).
- Preço em moeda estrangeira (€, US$, £, Kz) não vira preço em reais: fica vazio e o anúncio vai para moderação.
- Preço ou km fora do comum (acima de 2× o normal do modelo, ou menos de 1.000 km em carro com mais de um ano) também vai para a moderação, com o motivo: ver a Fase 15a.
- "Único dono" descreve o histórico do carro, não o vendedor (lojas também usam): não define `seller_type`.
- O resumo fala só do carro (estado, histórico, equipamentos): nada de vendedor, loja, financiamento, troca, propostas, sinal, pressa ou entrega. A bio da conta serve só de reserva para cidade, UF e tipo de vendedor.
- **Motor só quando escrito:** a normalização descarta o motor que a legenda não nomeia, e o motor escrito na versão vale mais que o campo do modelo. P6 = Single Motor, P8 = Twin Motor.
- O par de anos escrito na legenda ("20/20", "2023/2024") vale mais que a leitura do modelo; telefone da legenda vem antes do da bio.
- Mudou o prompt ou a normalização? Rode os dois gabaritos (`npm run extract:eval` e `-- --set=real`) e compare. O gabarito real nunca é editado para "passar".
- **Repasse e ágio vêm do texto:** `writtenSaleType()` (normalize.ts) decide os alertas `repasse` e `agio` pelas palavras da legenda, ignorando negações ("não é repasse"); o que o modelo sugerir sem apoio no texto sai. Repasse ou ágio com `pedido_de_sinal` vai para moderação.
- Um anúncio `removed` nunca volta: uma repostagem do mesmo carro é ignorada.
- **Local quando o post não diz** (`extraction/location.ts`, aplicado no pipeline depois da normalização): post/bio > **local padrão da loja** (`sources.default_city/default_uf`, definido em Fontes) > **estado pelo DDD** do telefone (`UF_BY_DDD`, nunca a cidade; `listings.uf_from_ddd`, e a página diz "estado pelo DDD do telefone"). A função SQL `public.uf_from_phone()` espelha o mapa (há teste). Salvar o local da loja preenche os anúncios dela sem local (ou só com o estado do DDD), com `audit_log` (`listing.location_fill`); edição manual de cidade/UF tira a marca de estimativa.

## Coleta do Instagram (Fase 3)

- Jobs em `src/lib/jobs/` (registro em `index.ts`), disparados por `npm run job` ou por `GET/POST /api/cron/<job>` com `Authorization: Bearer <CRON_SECRET>` (`?dry_run=1` para ensaio; `?if_due=1` e `?background=1` nas chamadas agendadas, ver a Fase 17): `collect-business-discovery` (2–3h), `collect-hashtags` (1h), `process-posts`, `token-health` e `expire-listings` (diários).
- Todo job roda por `runJob()`: trava com prazo em `job_locks` (rodada concorrente vira `skipped`), registro em `job_runs` (estatísticas, tokens, custo de IA, alertas). Escritas só via `ctx.write()`, que no `--dry-run` desfaz a transação no final.
- Jobs recebem `sql` e `JobDeps` por parâmetro e não importam `server-only`: o mesmo código roda no CLI, nos testes e no Next. Credenciais são exigidas só quando o job usa (`requireKeys` dentro de `createJobDeps`).
- Cliente da Graph (`instagram/graph.ts`): token **no header**, nunca na URL; `appsecret_proof` quando há `META_APP_SECRET`; erros classificados (`rate_limit`, `auth`, `permission`, `not_found`, `transient`). Não peça `media_url` nem métricas.
- **Fixtures:** `--fixtures` usa o Instagram fictício de `instagram/fixtures.ts` e só toca fontes terminadas em `.demo`/`_demo`; sem a flag, essas fontes são ignoradas. Novos casos de API entram primeiro nas fixtures, com o formato observado na API real.
- **Orçamento de hashtags:** qualquer consulta a uma hashtag nova gasta uma das 30 vagas por 7 dias da conta (`ig_hashtag_search` já conta). Não teste hashtags reais à toa; o dry-run com a API real não consulta hashtags que gastariam vaga nova.
- **Hashtags rodam 1 vez por dia** (decisão do dono do produto; `add-hashtag` usa 1440 min). Cada leitura de hashtag leva 7–20 s na API real: os jobs de coleta têm orçamento de tempo (`maxSeconds`; 240 s nas rotas de cron) e as fontes não lidas ficam para a chamada seguinte.
- Ciclo de vida: legenda editada para "vendido" → `sold`; post que sumiu do trecho lido → `expired`; anúncio só de hashtag mostra "pode não estar mais disponível" após `hashtag_stale_after_days` e expira após `hashtag_expire_after_days`.
- Nesta sandbox, o `fetch` do Node precisa de `NODE_USE_ENV_PROXY=1` para chegar à API; `ANTHROPIC_API_KEY` vem de `BUYMYVOLVO_ANTHROPIC_API_KEY` (ver `docs/plano.md`).

## Leads e WhatsApp (Fase 4)

- O botão do anúncio é um `<a href="/r/<short_id>">` simples (sem `next/link`, para nada pré-carregar o clique). `short_id` é a última parte do slug (coluna gerada, única). O telefone **nunca** vai para o HTML: só aparece no redirect de `/r`; a página só sabe `has_phone`.
- `/r/[código]` (`recordClick` em `leads/record.ts`, com `sql` por parâmetro como os jobs): grava o lead (código `VX-XXXXX`, canal, HMAC de IP e user agent com `HASH_SALT`, página de origem e UTMs) e responde 302 para `wa.me/<número do vendedor>?text=<mensagem>`. Sem telefone, canal `instagram`: 302 para `/r/direct/<código>` (`instagramContact`), que mostra a mensagem para copiar e o botão para o Direct (`ig.me/m/<@>`) ou o post (o Direct não aceita texto pronto). Essa página é `noindex`, sem referrer e sem Google tag.
- **Não é clique:** prefetch (`Sec-Purpose`) e `HEAD` → 204; robôs e pré-visualizações de link → página do anúncio, sem lead e sem telefone. Anúncio vendido/expirado/sem contato → página do anúncio; em moderação, removido ou inexistente → `/busca`.
- **Dedupe:** mesmo anúncio + mesmo hash de IP e UA dentro de `lead_dedupe_hours` (24) reaproveita o código e soma `click_count`; uma trava (`pg_advisory_xact_lock`) impede leads duplicados em cliques simultâneos.
- **Auditoria:** um trigger impede apagar leads e só deixa mudar `seller_id`, `outcome`, `outcome_reported_at` e os contadores. Testes limpam com `set local buymyvolvo.allow_lead_delete = 'on'` (só em bancos descartáveis).
- Mensagem: `app_settings.whatsapp_message_template` com `{modelo} {versao} {ano} {site} {url} {ref}` (aceita `{versão}`, `{nome_do_site}`, `{url_curta}`); `{url}` é o link curto `/a/<short_id>`.
- Anúncios fictícios (DDD 20) não abrem WhatsApp: o clique mostra `/r/previa/<código>` com a mensagem. Essa página só existe para eles.
- `HASH_SALT` é obrigatório em `/r`; o Playwright e a CI usam um salt descartável de teste.

## Admin (Fase 5)

- `/admin` (grupo `(painel)`): Início (contagens e alertas), Moderação, Anúncios e Configurações. Login com **Google via Supabase Auth**; o e-mail precisa estar em `ADMIN_EMAILS`. A sessão é validada no servidor com `getUser()`; `src/proxy.ts` (só `/admin`) renova o cookie e marca `noindex`.
- **Toda página e Server Action do admin chama `requireAdmin()`** (`lib/admin/auth.ts`), dentro de `<Suspense>`. Nunca confie só no layout. `currentAdmin()` chama `connection()` (a checagem lê o relógio).
- **Login de teste:** `ADMIN_TEST_LOGIN_EMAIL` entra sem Google, só com `NEXT_PUBLIC_DEMO_MODE` ligado e fora de `VERCEL_ENV=production`; cookie assinado com `HASH_SALT` (12 h). Playwright e CI usam `admin.teste@example.com`. **Nunca defina num ambiente publicado.**
- Dados do admin em `src/lib/admin/` com `sql` por parâmetro (como os jobs). Toda escrita grava `audit_log` (append-only: ator, ação, antes e depois). Correções feitas na moderação vão para `extraction_corrections` (material para o gabarito).
- **`rejected`** some do site, mas uma repostagem volta para `pending_review` (o pipeline grava `listing.reopen`). **`removed`** é o pedido do vendedor e nunca volta.
- Aprovar exige ano-modelo e preço ou contato (a mesma regra do banco). Anúncio ainda em moderação ganha slug novo com os dados corrigidos (mesmo `short_id`); anúncio publicado mantém o slug.
- Formulários: `useActionState` com envio por `startTransition` (o React não limpa os campos quando o servidor devolve erro). Telefone já gravado é mantido mesmo com DDD fictício; telefone novo precisa ser válido.
- Atalhos da moderação: A aprova, S salva, R vai ao motivo da rejeição, J/K próximo/anterior, Ctrl+Enter aprova de dentro de um campo.
- **Fila da moderação:** 50 por página (`?pagina=`, links numerados) e filtro por modelo (`?modelo=`) junto com as abas das etapas (`?etapa=`); `lib/admin/queue.ts` (puro) lê e escreve o filtro. A página do anúncio leva o filtro no anterior/próximo (J/K), na volta à fila (na página certa) e nos formulários: depois de aprovar, rejeitar ou registrar a recusa, abre o próximo **do mesmo filtro** (campos ocultos `queue` e `queue_next`, lidos por `goToNext`). Anúncio fora do filtro diz isso e o próximo é o primeiro do filtro.
- **Operação (5b):** Fontes (contas e hashtags, com o local padrão de cada loja; fontes `.demo`/`_demo` só rodam com `--fixtures`; hashtag nova gasta uma vaga na primeira leitura), Leads, Jobs ("rodar agora" com ensaio e 45 s de orçamento), Remoções, Blocklist e Vendedores (só leitura até a Fase 6).
- **Visitas:** a página do anúncio soma `listing_views_daily` com `after()` (só contador por dia, sem dado do visitante; robôs e prefetch fora). Taxa de contato = leads ÷ visitas. O CSV de leads usa `;` + BOM (Excel em PT-BR), não traz hash de IP/UA e a exportação vai para o `audit_log`.
- **Remoção:** confirmar o pedido põe telefone, @ e posts do anúncio na blocklist (`blockListingContacts`); recusar devolve o anúncio ao ar. Mudar o status para "removido" no admin oferece o mesmo bloqueio.
- **Legenda editada:** o `process-posts` re-extrai uma vez cada legenda editada (`raw_posts.reprocessed_at`) de anúncios não reivindicados no ar ou em moderação, e atualiza preço e km; os valores anteriores ficam no `audit_log` (`listing.caption_update`).
- O e2e reaplica o `seed.sql` antes da suíte (`tests/e2e/global-setup.ts`), porque os testes do admin aprovam e rejeitam anúncios fictícios. Capturas de tela do admin usam o banco de teste (só dados fictícios).

## Vendedor (Fase 6)

- **Remoção sem login** (`/anuncio/[slug]/remover`, `lib/removals/create.ts`): o anúncio sai do ar na hora (`removed`) e o pedido espera o admin (48 h). Contra abuso: campo armadilha e limite de pedidos por aparelho (`removal_requests_per_day`, por hash de IP). O contato de quem pede é opcional.
- **Login do vendedor:** Google via Supabase Auth (`/auth/callback?next=…`) ou login de teste (`SELLER_TEST_LOGIN_EMAIL`, mesmas travas do admin; cookie `bmv_seller_test` assinado com escopo próprio). `requireSellerUser(next)` em toda página e ação do vendedor. O passo a passo do Google está em `docs/login-google.md`.
- **Reivindicação manual:** o vendedor preenche o perfil, aceita os Termos do Anunciante (versão em `content/seller-terms.ts`, aceite em `terms_acceptances`) e recebe um código `RV-XXXXXX` para mandar pelo Direct do Instagram do anúncio para `@buymyvolvo` (`site.instagramHandle`). O admin aprova em Reivindicações: o anúncio passa a ser do vendedor (`seller_id`, `is_claimed`, selo verificado) com os leads antigos; as outras reivindicações pendentes do mesmo anúncio são recusadas.
- **Painel** (`/vendedor`): anúncios do vendedor com visitas (30 dias), contatos (data, canal e código, sem dado do comprador) e "Marcar como vendido" com a pergunta "Vendeu para alguém que chegou pelo site?" (`listings.sold_via_site`; com o código do contato, `leads.outcome`).
- O `audit_log` aceita os atores `seller:<id>` e `public:<origem>`. O e2e limpa o vendedor de teste, as fotos e os pedidos de remoção que criou antes de reaplicar o seed.
- **Edição pelo vendedor (6b)** (`/vendedor/anuncios/[id]`): preço, km, cor, câmbio, combustível, cidade/UF, WhatsApp, Instagram, itens e a descrição própria (`listings.seller_description`, pública, no lugar do resumo automático). Modelo, motor, versão e ano ficam com o admin. Tudo vai para o `audit_log` (`listing.seller_update`).
- **Fotos** (só de anúncio reivindicado, com a licença aceita em `terms_acceptances`/`photo_license`): até 15 por anúncio, 10 MB por arquivo. O navegador reduz a foto antes de enviar (cada pedido fica pequeno) e a rota `POST /vendedor/anuncios/[id]/fotos` confere sessão, dono, licença e limite, depois o `sharp` gira, reduz e grava em WebP (1600 e 640 px) **sem metadados** (EXIF/GPS saem). A primeira foto é a capa (galeria na página e capa no card).
- **Armazenamento:** Supabase Storage (bucket público `listing-photos`, criado no primeiro envio) quando `SUPABASE_SERVICE_ROLE_KEY` existe; sem a chave, só em modo de prévia fora de produção, a pasta local `.data/photos` servida por `/fotos/...`. Sem nenhum dos dois, o envio fica indisponível.
- Consultas públicas de fotos só usam as colunas liberadas ao `anon` (ordem por `position, id`; `created_at` não é público).
- **Planos:** só a estrutura (`lib/billing/plans.ts`: Gratuito, Destaque, Loja Pro; preços "[a definir]") e `BillingProvider` sem implementação. O admin define o plano à mão em Vendedores.

## Produção (Fase 7)

- **SEO:** `/volvo/<modelo>[/<motor|versão|uf>][/<uf>]` (`lib/seo/landing.ts`, puro: as mesmas regras servem página, sitemap e links). Ids de motor, versão e UF não colidem. É a forma indexável dos filtros da busca; `/busca` continua `noindex, follow`. O `proxy.ts` responde 308 (maiúsculas) e 404 (caminho inválido) antes da página começar o streaming. Página com menos de 1 anúncio (modelo) ou 2 (versão/UF) aparece, mas fica `noindex` e fora do sitemap.
- **Preço nas páginas de modelo:** só a faixa dos preços **pedidos** nos nossos anúncios ativos, sem repasses, com o aviso de que não é tabela de referência. Nada de FIPE ou média de mercado sem fonte.
- **Texto das páginas de modelo:** gerado da taxonomia (anos-modelo no Brasil, gerações, combustível); parágrafo editorial opcional em `content/landing-texts.ts` (REVISAR).
- **JSON-LD:** `Car` + `Offer` só em anúncio ativo (sem telefone; imagem só das fotos licenciadas), `BreadcrumbList` nas páginas de modelo, `WebSite` na home. Use `<JsonLd>` (escapa `<`).
- **Metadados para robôs:** o Googlebot e os robôs de busca por IA (Fase 15a) entram na lista `htmlLimitedBots` (`next.config.ts`), então canonical, descrição e `noindex` chegam no primeiro `<head>`. Navegadores recebem metadados por streaming.
- **Páginas jurídicas** (`/termos`, `/privacidade`, `/termos-do-anunciante`): rascunhos, `noindex` e fora do sitemap até a revisão do advogado. Descrevem o que o sistema faz hoje; mudou o tratamento de dados, mude o texto.
- **Analytics:** só com `NEXT_PUBLIC_GA_MEASUREMENT_ID` (e/ou `NEXT_PUBLIC_GOOGLE_ADS_ID`). Sem eles, nem banner nem script. Consent Mode **básico**: o Google tag só carrega depois do consentimento; categorias medição e publicidade (a de publicidade só aparece com o Ads configurado, e ligar o Ads pede o consentimento de novo). Eventos: `view_item` (anúncio), `generate_lead` (clique de contato, + conversão do Ads com `NEXT_PUBLIC_GOOGLE_ADS_LEAD_LABEL`) e `search` (sem e-mail/telefone no termo). Clique rastreado = `data-track="<evento>"` + `data-track-params` (JSON). Nunca mande dado pessoal ou do vendedor para o Google.
- **Login por link no e-mail** (`lib/auth/login-link.ts`): admin só para `ADMIN_EMAILS` (resposta igual para qualquer e-mail); vendedor, qualquer e-mail. As rotas de retorno aceitam `token_hash` (modelo de e-mail de `docs/login-email.md`) e `code` (PKCE).
- **Build de produção** (`VERCEL_ENV=production`) falha se faltar `NEXT_PUBLIC_SITE_URL` https, `DATABASE_URL`, `HASH_SALT`, `CRON_SECRET` ou `ADMIN_EMAILS`, ou se houver modo de prévia, login de teste ou salt de teste (`lib/env/production.ts`).
- **Esqueletos de carregamento** têm pelo menos a altura da tela (`min-h-svh`): sem isso o rodapé aparece e pula quando a página chega (CLS no celular).
- **Testes:** `tests/e2e/a11y.spec.ts` (axe, WCAG 2.1 AA, claro e escuro) e `tests/e2e/seo.spec.ts`. O Playwright usa um GA4 falso (`G-E2ETEST000`) e começa com os cookies já "recusados"; `analytics.spec.ts` testa o banner sem isso e nunca carrega o script real.

## Contato direto (Fase 14)

- **Decisão do dono do produto (11/12/2026):** volta ao modelo de agregador. O anúncio de terceiro vai ao ar **sozinho**, sem autorização do vendedor, e o comprador fala **direto com o vendedor**. A intermediação da Fase 8a foi desligada; a cobrança (por anúncio ou por venda) fica para depois.
- **Publicação:** a migration `20261211120000_direct_contact.sql` tirou a exigência de `authorized_at` (`listings_active_requires_authorization`) e a política pública voltou a ser `status in ('active','sold','expired')`. O pipeline publica com dados bons e post do Brasil (`canPublish` + `brazilMarket`, ver Extração); o resto vai para a moderação. Problemas que sempre seguram (`BLOCKING_ISSUES` em `normalize.ts`): contato ou texto copiado no resumo, repasse/ágio com pedido de sinal, moeda estrangeira, modelo nunca vendido no Brasil.
- **`publish-queue`** (`lib/jobs/publish-queue.ts`, **uma vez só**, à mão no admin ou no workflow; fora do `npm run job -- all`): publica a fila de moderação da época da 8a, ignorando a confiança mas não o que pede uma pessoa (campos mínimos, mercado do post nos anúncios do Instagram, os problemas que bloqueiam conferidos nos dados atuais, blocklist e vendedor que recusou o convite). `audit_log` `listing.publish` (`system:publish-queue`); o alerta lista os códigos que podem não ser do Brasil. Rode o ensaio antes.
- **Botão de contato:** "Falar com o vendedor no WhatsApp" (telefone do anúncio) ou "…no Instagram" (sem telefone). A mensagem (`whatsapp_message_template`, padrão "Olá! Vi seu Volvo {modelo} {versao} {ano} anunciado no {site} ({url}). Ainda está disponível? (ref. {ref})") diz ao vendedor que o comprador veio do site. O telefone continua fora do HTML.
- **Página do anúncio:** crédito "Anúncio de @loja no Instagram" (link para o perfil) nos anúncios do Instagram, aviso de anúncio de terceiro ("Quem vende o carro é o vendedor: o {site} não participa da negociação e não recebe pagamento pelo carro."), dicas de segurança e **Remover | Reivindicar**. O JSON-LD usa o @ como vendedor.
- **Fotos do Instagram: só a incorporação oficial** (`instagram/embed.ts` + `components/instagram-embed.tsx`): iframe `https://www.instagram.com/p/<código>/embed/` (sem a legenda), servido pelo Instagram, com o crédito e o link para o post. Nada é baixado, copiado ou guardado (`media_url` continua proibido). Ordem: fotos licenciadas (vendedor que reivindicou ou formulário) → incorporação → placa. Em modo de prévia, um quadro no lugar do iframe (testes e CI nunca falam com o Instagram).
- **Home com os posts** (decisão do dono do produto, 12/12/2026; `lib/listings/home.ts`, puro): o hero é um **carrossel** (`components/home/post-carousel.tsx`) dos 6 anúncios mais recentes com post do Instagram, e "Anúncios recentes" mostra os 6 seguintes, sem repetir. O post aparece **inteiro, reduzido** (`InstagramPostPreview`: montado a 400px, escala até caber na moldura, `inert`), e o clique vai para a página do anúncio. O carrossel passa a cada 7 s, para com o ponteiro ou o foco em cima, tem pausa e não passa sozinho com `prefers-reduced-motion`; só carrega o post visível e o seguinte. O quadro do Instagram é criado só no navegador (no HTML do servidor ele avisaria a altura antes de a página escutar). Sem post, a foto do site; no modo de prévia, a placa (6 anúncios fictícios do seed têm post de exemplo).
- **Busca com os posts** (pedido do dono do produto, 12/12/2026): os cards de `/busca`, das páginas de modelo (`/volvo/...`), dos guias e do "veja também" mostram o post do mesmo jeito (`postPermalink` vem em todo `ListingCard`). O `ListingGrid` usa a moldura 4:5 em todos os cards (a partir de 640px; no celular, foto e placa continuam baixas) quando algum tem post para mostrar (`cardPostEmbed`: sem foto do site, fora do modo de prévia); sem nenhum post (modo de prévia, só anúncios do formulário), os cards ficam baixos, com a placa. Cada quadro carrega só quando chega perto da tela (`loading="lazy"`).
- **Formulário "Anuncie"** continua (para medir a procura): gratuito, sem comissão, com CPF; entra em moderação já com os Termos aceitos (aba "Autorizados") e o comprador fala com o WhatsApp informado.
- **Moderação:** abas "Todos" e "Autorizados"; a primeira linha de cada anúncio é a nota (`review_note`, como "Pode não ser um anúncio do Brasil (…)") ou o primeiro problema. Aprovar não pede autorização. O painel de autorização só aparece em anúncio com autorização ou recusa registradas.
- **O que ficou da 8a** (para a cobrança futura, sem uso hoje): `authorized_at`, `listing_outreach`, `lib/authorization/`, as configurações `bmv_whatsapp_numbers`, `seller_commission_brl` e `authorization_invite_template` (fora da tela de Configurações) e `leads.routed_to`. Links de convite antigos (`/autorizar/<código>`) mostram "Este convite não vale mais" com o link para o formulário.
- **Limpeza da fila:** `purge-stale-queue` nunca apaga anúncio que já foi publicado (`published_at`), mesmo sem autorização.
- Termos do Anunciante v3 (`content/seller-terms.ts`, `2026-12-11-rascunho`), Termos de Uso e Privacidade (`2026-12-11-rascunho`) descrevem o contato direto, a incorporação do Instagram e o acompanhamento com os vendedores. Rascunhos para o advogado.
- **Identidade do vendedor:** quem cadastra pelo formulário (ou autorizou um convite da 8a) informa o **CPF**, obrigatório (de loja, o do responsável), e o **CNPJ**, opcional para loja. Os dois são conferidos pelos dígitos verificadores (`lib/identity/document.ts`, com o CNPJ alfanumérico de 2026), no navegador ao sair do campo e de novo no servidor. Ficam em `sellers.cpf`/`sellers.cnpj` (privados; um vendedor por CPF), aparecem só no painel do admin e nunca no site. O vendedor é encontrado primeiro pelo CPF, depois pelo WhatsApp.

## Acompanhamento dos contatos (Fase 14b)

- **O que é:** `/admin/acompanhamento` lista os contatos (leads) de `lead_followup_after_days` (3, em Configurações) a 30 dias atrás, agrupados por vendedor: o WhatsApp do anúncio, senão o @ (do anúncio ou do post), senão o próprio anúncio. Ficam de fora os contatos com `leads.outcome` já informado (painel do vendedor), os da intermediação da 8a (`routed_to`) e os de anúncio fora do ar (só `active`, `sold`, `expired`). Dados em `lib/admin/followups.ts` (`sql` por parâmetro); mensagem e rótulos em `lib/leads/followup.ts` (puro).
- **Pergunta:** a mensagem pronta (editável) diz quem somos, os anúncios com os códigos `VX-…` que a mensagem do comprador trazia, pergunta se vendeu e oferece tirar o anúncio do site. "Abrir o WhatsApp" (`wa.me` com o texto) ou, sem telefone, "Copiar a mensagem" + "Abrir o Direct" (`ig.me/m/<@>`, mandado pelo @buymyvolvo). Abrir o link (ou "Já perguntei") grava a pergunta (`lead_followups.asked_at`); o formulário da resposta aparece na hora.
- **Resposta, por anúncio:** "Vendeu para quem veio do site" (com o código do comprador quando há mais de um contato), "Vendeu para outra pessoa", "Ainda está à venda" ou "Não respondeu"; "Dispensar sem perguntar" para clique de teste ou vendedor que não quer contato. Venda: o lead do comprador vira `sold_via_site`, os outros do anúncio `not_sold`, e o anúncio passa a `sold` (com `sold_via_site`). À venda e sem resposta deixam o `outcome` como está. Resultado já informado pelo vendedor no painel não é sobrescrito.
- **Tabela `lead_followups`** (uma linha por lead, só o admin escreve; RLS sem acesso público; cascade só importa nos bancos de teste). Tudo vai para o `audit_log` do anúncio (`lead.followup_ask`, `lead.followup_answer`, `lead.followup_dismiss`, com os códigos, sem dado do comprador), e o histórico do anúncio no admin mostra.
- **Números:** a tela mostra, nos últimos 90 dias e por anúncio, perguntados, responderam, venderam pelo site, para outra pessoa, à venda e sem resposta; o Início do admin mostra "Para perguntar se vendeu", "Vendas pelo site em 30 dias" e o alerta "N vendedor(es) para perguntar se a venda saiu".
- A Política de Privacidade já descreve a pergunta ao vendedor ("podemos falar com o vendedor … para perguntar se deu negócio"). O e2e cria dois contatos antigos no anúncio fictício d63 (`EE-FUP001/002`, em `global-setup.ts`).

## Fontes legítimas (Fase 9)

- **Anúncio a partir de texto colado (9a)** (`/admin/anuncios/novo`, `lib/admin/manual.ts`): o admin cola o texto que o vendedor mandou ou que **copiou à mão** de um anúncio dele em outro site (WhatsApp, OLX, Webmotors, Marketplace…), com a origem, o link (opcional, só para consulta) e o WhatsApp (opcional, vale mais que o do texto). A mesma extração e normalização dos posts lê o texto; bloqueio e deduplicação valem igual ("criar mesmo assim" para outro carro; anúncio `removed` nunca volta). Cria um anúncio `origin = 'admin'` em moderação; o admin aprova quando os dados estiverem certos.
- O texto fica em `manual_sources` (privada, como a legenda; nunca publicado). **Nada é buscado automaticamente** em outros sites: nem scraping, nem leitura do link.
- Anúncios do admin não expiram sozinhos (não há post para reler): o admin marca vendido/expirado.
- **Formulário público "Anuncie seu Volvo" (9b)** (`/anunciar`, `lib/submissions/`): o vendedor preenche o carro (modelo e, por modelo, só motores e versões vendidos no Brasil), o local, as fotos e os dados dele, vê as condições (gratuito desde a Fase 14) e aceita os Termos do Anunciante. O anúncio entra em moderação **já autorizado** (`origin = 'direct'`, `authorized_at`, `listing_outreach` autorizado, sem comissão; aba "Autorizados"). O WhatsApp digitado não é comprovado (`verified_via` nulo): o admin confirma com o vendedor antes de aprovar.
- Descrição do formulário é pública (`seller_description`): telefone, e-mail, @ ou link nela são recusados (o contato é pelo botão do anúncio).
- **Fotos do formulário:** o navegador manda uma por pedido para `POST /anunciar/fotos` com um token assinado (HMAC com `HASH_SALT`, 2 h, `lib/submissions/photo-token.ts`), só para anúncio do formulário ainda em moderação; mesmo processamento da Fase 6 (sharp, sem metadados, até 15). A licença é a seção 5 dos Termos do Anunciante. O admin vê as fotos na moderação e pode excluí-las.
- Contra abuso: campo armadilha, limite por aparelho (`public_listings_per_day`, hash do IP em `listing_submissions`) e blocklist; anúncio parecido com um existente entra com a nota em `review_note`.

## Design (Fase 10)

- **Fonte da verdade visual:** `DESIGN.md` (tokens no frontmatter, regras na prosa) e `PRODUCT.md` (público, posicionamento, princípios); o espelho `.impeccable/design.json` acompanha o DESIGN.md. Mudou cor, tipo ou componente? Atualize os dois.
- **Skill `impeccable`** (`.claude/skills/impeccable`; o binário vem de impeccable.style e fica fora do git): depois de mexer em interface, `impeccable detect --json <arquivos>`. Avaliações locais em `.impeccable/critique/` (fora do git e do Prettier).
- **Placa do modelo** (`model-plate.tsx`): Gelo Azul, nome em Azul Fiorde a 70% (60% no escuro, para manter 3:1 como todo texto grande) e linha de ficha de `lib/listings/plate.ts` (só taxonomia).
- **Termos Volvo explicados** (`lib/taxonomy/explain.ts`): "Entenda o nome" no anúncio, motores com o combustível na página de modelo e agrupados por combustível nos filtros, "V40 (inclui Cross Country)" nos filtros e nos chips. Os textos saem só da taxonomia e do significado geral do termo; o mesmo termo usa sempre as mesmas palavras.
- **Formulários públicos:** `PUBLIC_FIELDS` no `<form>` (campos de 44px em Papel, 16px no celular), `CHOICE_ROW`/`CHOICE_BOX` para rádios e caixas, `SellerTypeChoice` (o CNPJ só aparece para loja) e `PhotoPicker` (nenhuma foto sai em silêncio: acima de 10 MB, além do limite ou que não seja imagem, aparece um aviso). O `Field` liga a dica ou o erro ao campo (`aria-describedby`) sozinho.
- **Alvos de toque:** no celular, tudo o que se toca tem pelo menos 44px (links soltos ganham área com `-my-3 py-3`, sem mudar o layout). Títulos equilibram as linhas e parágrafos evitam palavra sozinha (base do `globals.css`).
- O aviso "did not produce a static shell" no servidor de desenvolvimento já existia antes da Fase 10 (só em dev; o build passa).

## Limpeza da fila (Fase 12)

- **Idade máxima da fila:** `app_settings.queue_max_age_days` (90 desde 17/12/2026, decisão do dono do produto: lojas que postam pouco deixam o carro meses no mesmo post; antes 20, de 04/12; 0 desliga; em Configurações). A coleta não guarda post **desconhecido** mais antigo que isso (post já conhecido continua sendo relido: é assim que "vendido" e post apagado funcionam nos anúncios publicados), e o `process-posts` descarta post pendente mais antigo antes da IA (`too_old`).
- **`purge-stale-queue`** (`lib/jobs/purge.ts`, diário às 06h17 de Brasília): **apaga de vez** os anúncios nunca publicados e sem autorização (`pending_review`, `rejected` ou `expired` com `authorized_at` e `published_at` nulos) cuja referência passou do limite: o post mais recente (repostagem renova), um convite mais novo ou, no anúncio colado no admin, o cadastro. Vai junto o que é deles (cascade: fontes, convite, texto colado, correções, visitas) e os posts; e também os posts antigos que não sustentam um anúncio mantido. **Nunca apaga:** autorizado ou publicado, `removed` (o bloqueio depende dele), anúncio com lead, foto, reivindicação ou pedido de remoção. O `audit_log` não é apagado; o `job_runs` guarda só contagens.
- A limpeza é global: o teste (`tests/integration/purge.test.ts`) usa um relógio anterior às datas do seed para não apagar os dados fictícios compartilhados.

## Alertas de busca (Fase 13a)

- **O que é:** o comprador deixa o e-mail numa busca (também nas páginas de modelo e no anúncio vendido ou expirado, com o mesmo modelo e ±2 anos) e recebe os anúncios **novos** que combinam, logo que entram (`send-search-alerts`, toda hora). Dados em `lib/alerts/` com `sql` por parâmetro (como os jobs).
- **Consentimento:** caixa de aceite + **double opt-in** (o link do e-mail confirma; sem confirmar em 48 h, o pedido é apagado). O alerta vale **6 meses**, renovável com um clique (e-mail 14 dias antes); vencido ou cancelado, é **apagado** (sem nenhum alerta, o e-mail some). O IP entra só em hash (limite diário por aparelho, `search_alerts_per_day`) e o hash é limpo em 24 h. Até 5 alertas por e-mail.
- **Filtros:** guardados como os parâmetros explícitos da URL (`canonicalAlertParams`: o texto livre vira modelo/motor/UF etc.; `ordem` e `pagina` saem), únicos por e-mail. O envio roda **como `anon`** com o mesmo `searchWhere` da busca pública (`lib/search/where.ts`), então só aparecem anúncios autorizados e no ar.
- **Janela:** `listings.published_at` (trigger: a primeira vez que o anúncio fica `active`). Cada alerta guarda `checked_until`; o job manda o que foi publicado depois disso e até 2 min atrás (até 10 por e-mail, com o total e o link da busca). E-mail que falha não avança a janela.
- **Link do e-mail** (`/alertas/<id>.<assinatura>`, HMAC com `HASH_SALT`): confirma, renova e cancela; mostra o e-mail mascarado. A página não é indexada, não manda referrer e não carrega o Google tag (`isUntrackedPath`). Cancelar exige um botão (leitores de link não cancelam); o cabeçalho `List-Unsubscribe` aponta para `POST /api/alertas/<código>/cancelar` (um clique, RFC 8058).
- **Pedir de novo** um alerta pendente reenvia o e-mail (no máximo a cada 10 min); um ativo recebe o e-mail "já está ativo". A tela responde igual nos dois casos (não revela se o e-mail já tinha alerta).
- **E-mail:** Resend pela API HTTP (`RESEND_API_KEY` + `EMAIL_FROM`, com `Idempotency-Key`), HTML com estilos inline e cores hex (`lib/alerts/email.ts`). Sem as chaves, o formulário não aparece; em modo de prévia fora de produção, os e-mails vão para `.data/emails` (o e2e lê dali). Testes usam `memoryMailer()`.
- **Admin** (`/admin/alertas`): só contagens (ativos, compradores, pendentes, por modelo e UF) e **Apagar a pedido** por e-mail (o `audit_log` guarda só a quantidade).
- Política de Privacidade (rascunho), seção 3 "Alertas de busca" (`/privacidade#alertas`).

## Guias dos modelos (Fase 13b)

- **O que é:** `/guia/<slug>` (XC60, XC40 + EX40, XC90, V40 + V40 Cross Country) e o índice `/guia`. Gerações, motores e versões vendidos no Brasil, anos-modelo e o que checar saem da **taxonomia** (`lib/guides/guide.ts`, puro: `guideFacts()`); `content/guides.ts` guarda a introdução, uma nota por geração, as observações dos motores e uma frase extra das versões. Um teste barra preço, FIPE, porcentagem, "desvaloriza", "mais vendido" nesses textos.
- **Revisados pelo dono do produto em 05/12/2026** (`reviewed: true`): indexados, no sitemap, no rodapé ("Guias") e nas páginas de modelo. Guia novo começa com `reviewed: false`: no ar com o aviso "Rascunho em revisão", mas `noindex`, fora do sitemap e sem links; o índice `/guia` mostra só os revisados (todos, enquanto nenhum foi revisado).
- **Motores por geração:** cada geração lista os seus motores com os anos no Brasil quando são mais estreitos que ela (D5 no XC60 1ª: 2015 a 2017). `engines` (por geração) é a lista curada: a ordem, observações certas do dono do produto (mecânicas diferentes sob o mesmo nome, câmbio, potência; número em dúvida fica de fora), o combustível quando o código tem vários mas o modelo não (`fuel`) e motores que a taxonomia ainda não tem (3.2 e V8 do XC90 1ª; 2.0, 2.0 Turbo e T4 da perua V40, só com `name`). Um teste exige que a lista curada tenha exatamente os motores que a taxonomia oferece à geração. `engineNotes` vai embaixo da lista ("O XC90 não teve o motor T5 no Brasil"). Geração sem nenhum motor é dita na página ("ainda não estão nesta lista"), nunca escondida.
- **Fatos honestos:** o EX40 só tem motores elétricos (`brazilEnginesFor`, também usado no formulário "Anuncie"). Versões divididas em "Lançadas até 2022" e "Lançadas desde 2023" quando o guia tem as duas eras (os anos de cada versão vão ao lado); versão com `exceptModelIds` some do guia desse modelo.
- **Parte do mercado** (dentro de `<Suspense>`, com `connection()`): a faixa dos preços pedidos (`PriceSummary`, a mesma das páginas de modelo, sem repasse), até 6 anúncios, links para as páginas de modelo e o alerta de busca (origem `guia`). A busca do guia usa só os modelos-base (`v40` já inclui o Cross Country; `xc40,ex40`).
- **Rotas:** só os slugs de `GUIDES` (`generateStaticParams`); o `proxy.ts` responde 308 para maiúsculas e 404 para slug ou caminho inválido. JSON-LD `Article` + `BreadcrumbList`.

## Recalls nos guias (Fase 13c)

- **Fonte:** os comunicados de recall da Volvo Car Brasil (nº 00001, de 2016, em diante) na página oficial `VOLVO_RECALLS_URL` (https://www.volvocars.com/br/l/proprietario/recalls/), onde também fica a consulta pelo chassi. O dono do produto baixou os PDFs à mão; **nada é buscado automaticamente** do site da Volvo.
- **Dados:** `src/content/recalls.ts`, uma entrada por campanha: número, início do atendimento como o comunicado diz (dia, mês ou nulo quando é "imediato"), modelos com anos-modelo (o título do comunicado ou a 10ª letra do chassi), o que é só parte do modelo (`only`: "híbridos plug-in (T8)", "versão Excellence", "blindados pela Carbon"), peça, defeito e risco, reparo e o que fazer até o reparo. Tudo **com palavras nossas**; os PDFs não são copiados nem hospedados (trazem a marca e fotos de produto da Volvo, regra 6), e a página linka a fonte oficial.
- **Guia** (`guideFacts().recalls`): seção "Recalls" por geração, do comunicado mais novo ao mais antigo, com os anos cortados à geração. Campanha de 1 a 4 carros (`units`) vira uma linha só ("Outras duas campanhas atingiram um único carro…"); geração sem comunicado é dita ("Nenhum comunicado desde 2016 inclui o XC90 1ª geração"). O texto lembra que a campanha vale só para os chassis listados e que o recall acompanha o carro.
- **Anúncio** (`listingRecalls()` em `lib/recalls/recalls.ts`, seção "Recalls do XC90 2020" entre "O que checar" e as dicas de segurança, só em anúncio no ar): campanhas do mesmo modelo e ano-modelo, da mais nova à mais antiga. Campanha de um motor ou combustível sai quando o anúncio diz outro e fica com o limite à mostra ("só híbridos plug-in (T8)") quando não diz; limites que a taxonomia não confere ("versão Excellence", "blindados pela Carbon") sempre ficam. Cada campanha abre (`<details>`) com defeito, reparo e o que fazer até lá. Sem campanha, a página diz isso (ou que as do ano são de outras motorizações) e sempre manda pedir o chassi na conversa e consultar na página da Volvo; link para o guia (`#recalls`) quando há guia revisado.
- **Testes** (`src/content/recalls.test.ts`): modelos, anos, motores e combustíveis existem na taxonomia (motor vendido no Brasil naqueles anos); números únicos e em ordem; nada de preço, FIPE, telefone ou link nos textos. Comunicado novo: acrescente a entrada no fim (mesmo formato) e rode os testes.
- **Divergências com a taxonomia ficam no comentário e vão para o dono do produto**, sem mudar a taxonomia por conta própria. As duas primeiras foram resolvidas por ele em 06/12/2026: o D5 do XC90 começa no ano-modelo 2017 (fabricação 2016; taxonomia corrigida, prompt `2026-12-06.1` e a migration `20261206120000_d5_xc90_from_2017.sql`), e o XC40 elétrico começa no ano-modelo 2022 (o chassi de 2021 do 00033 é o ano de fabricação).

## SEO e busca por IA (Fase 15a)

- **As palavras de quem busca:** títulos e H1 dizem "usados e seminovos à venda" (`landingHeading()` nas páginas de modelo; home "Volvo usados e seminovos à venda"; `/volvo` "… por modelo"). O título do anúncio (`listingPageTitle()` em `lib/seo/titles.ts`, puro) junta os anos, "usado" ou "seminovo" (até 2 anos-modelo, contando o ano no Brasil) e o lugar: "Volvo XC60 T8 Inscription 2019/2020 usado em Curitiba, PR".
- **Robôs de IA:** OAI-SearchBot, ChatGPT-User, GPTBot, PerplexityBot, ClaudeBot, Claude-SearchBot, DuckAssistBot, Amazonbot, meta-externalagent e outros (`AI_CRAWLERS` em `next.config.ts`) entram em `htmlLimitedBots` com o Googlebot: título, descrição e canonical no primeiro `<head>`. O robots.txt continua liberando todos. Sem `llms.txt` (o Google não usa).
- **Imagem de compartilhamento** (`lib/seo/share-image.tsx`, `ImageResponse` 1200×630): a placa do modelo à esquerda; título, duas linhas e preço à direita; domínio e "Não afiliado à Volvo Car Corporation." embaixo. Rotas `/og/volvo/...`, `/og/guia/<slug>` e `/og/anuncio/<slug>` (fora de `/volvo` e `/guia`, onde o `proxy.ts` dá 404 para segmento desconhecido); a página aponta com `shareImageMetadata()`. Anúncio com foto licenciada usa a capa; sem ela, a imagem gerada (nunca a foto do Instagram).
- **Dados estruturados:** `Organization` com `@id` (`<site>/#organization`), logo e `sameAs` do Instagram; `WebSite` com `@id`; `CollectionPage` + `ItemList` dos anúncios em `/volvo` e nas páginas de modelo; `Article` com imagem nos guias. O resultado rico de veículos do Google só vale nos EUA: o `Car` fica para os outros buscadores.
- **Sitemap:** cada página de modelo leva o `lastmod` do seu anúncio mais novo (`published_at`).
- **IndexNow** (Bing, e o Copilot, que responde pelo índice do Bing; o Google não usa e lê o sitemap): a chave é derivada do `HASH_SALT` (HMAC, sem variável nova) e servida em `/indexnow-key.txt`. O job `ping-indexnow` (toda hora) manda os anúncios publicados, vendidos ou removidos desde a última rodada bem-sucedida, as páginas dos modelos deles e a home. Só com `NEXT_PUBLIC_SITE_URL` https público (nunca localhost nem `.vercel.app`); resposta diferente de 200/202 falha a rodada, e a seguinte reenvia.
- **Links do anúncio:** "Outros XC60 à venda" termina com as páginas do modelo, do motor, da versão, do estado e das combinações (`listingLandingLinks()`), só as indexáveis.
- **Preço ou km fora do comum** (decisão do dono do produto, 12/12/2026; `extraction/unusual.ts`, puro): preço acima de 2× o P90 dos outros anúncios ativos do mesmo modelo sem repasse (com pelo menos 5), ou menos de 1.000 km em carro de ano-modelo anterior ao ano corrente, vai para a moderação com o motivo em `review_note`. Vale para post novo e para legenda editada (o anúncio no ar volta à moderação: `listing.hold` no `audit_log`). O job **`hold-unusual-values`** (uma vez só, fora do `all`) faz o mesmo com os anúncios do Instagram já no ar que ninguém aprovou nem editou no admin; rode o ensaio antes (o alerta lista os códigos e os motivos).

## Contas sugeridas e filtro do Brasil (Fase 16)

- **Filtro do Brasil (16.1, `extraction/market.ts`):** rúpias (₹, Rs, INR, lakh, o agrupamento 12,50,000), lira turca (₺, TL), AED e PKR são moeda estrangeira (`FOREIGN_CURRENCY` em `normalize.ts`; "Rs" só com R maiúsculo e s minúsculo, porque "RS" é estado); inglês da Índia, turco (palavras e as letras ı/ş/ğ) e cidades da Índia, Turquia, Golfo e Paquistão são sinais fracos de fora. Telefone só conta como sinal do Brasil escrito do jeito de hoje (`modernBrazilianPhones`: celular com o 9, fixo 4-4); o celular antigo de 10 dígitos continua sendo contato, mas tem o formato do celular indiano. Estado: nome, sigla em maiúsculas (nunca "AC", que é ar-condicionado; em legenda toda em maiúsculas, só "/SP", "- SP" ou "(SP)") ou sigla minúscula marcada ("curitiba/pr", "em sp"); o `uf` do `parseQuery` não conta (ele lê "ba", "go" e "ac" minúsculos, certo na busca e errado em legenda). Antes de mexer: os dois gabaritos no pré-filtro (`npm run extract:eval -- --offline` e `-- --set=real --offline`).
- **Contas sugeridas (16.2):** a API de hashtags não diz quem postou; a legenda cita o @ da loja ou do vendedor. O job **`suggest-sources`** (toda hora, sem API; `lib/jobs/suggest-sources.ts`) lê os @ (`instagram/mentions.ts`, puro) dos posts de hashtag com anúncio não rejeitado nem removido e que passam no filtro do Brasil para hashtag. Nunca sugere o @ do site, a Made by Sweden, contas oficiais da Volvo (`volvocars…`), contas já seguidas, na blocklist ou de anúncio removido. Tabelas `source_suggestions` (status `pending`, `added`, `personal`, `dismissed`) e `source_suggestion_posts` (as provas), sem acesso público.
- **Admin (16.3, `/admin/fontes/sugeridas`, `lib/admin/suggestions.ts`):** **Conferir** lê o perfil e 25 posts pelo Business Discovery (handle `.demo`/`_demo` usa o Instagram fictício) e guarda o perfil e as contagens, **nunca as legendas**; código 110 vira `personal`. **Acompanhar** (só depois de conferir) cria a fonte com o perfil (`source.add`); **Dispensar** e **Voltar para conferir**. Tudo no `audit_log` (`source_suggestion.*`). Nada é seguido automaticamente.
- **Posts adotados:** `upsertPosts(..., { adopt: true })` na coleta das lojas: post que a hashtag achou primeiro passa para a conta seguida (`source_id`), então o `markGone` e o "vendido" valem para ele, a página mostra o crédito do @ e o anúncio sem @ ganha `contact_ig_username` (`listing.source_adopted`, ator `system:collect-business-discovery`). A estatística `adopted` aparece no `collect-business-discovery`.
- **Fixtures:** `world.others` tem a loja ainda não seguida `aurora.multimarcas.demo` (que postou o `fxm_tag_02`); `joana.particular.demo` responde 110. O e2e cria as duas sugestões no `global-setup.ts`.
- **Sugestão assistida (16.4, 17/12/2026):** quase nenhuma legenda cita o @ de quem postou (nas 24 h conferidas, 1 de 421 posts tinha "@", e nenhum @ servia), e a API de hashtags não diz o autor. Por isso o admin lê o @ no post e digita: **Fontes → Contas sugeridas → "Anúncios sem conta"** (`listPostsWithoutAccount` em `lib/admin/suggestions.ts`) lista os anúncios de hashtag no ar ou em moderação sem @, sem post de loja seguida e sem conta ligada a nenhum post, com o link do post e o campo "Conta que postou" (`typedHandle()` em `instagram/mentions.ts`: @, nome ou link do perfil; recusa o link do post e as contas que nunca são sugeridas). **Sugerir conta** (`suggestFromPost`) cria a sugestão ou soma o post como prova (dispensada volta para conferir; conta já seguida fica como acompanhada); **Pular** (`skipPostAuthor`) tira da lista. Os dois marcam os posts de hashtag do anúncio (`raw_posts.author_checked_at/by`, migration `20261217120000_post_author_review.sql`): repostagem nova traz o anúncio de volta. A tela do anúncio no admin mostra o mesmo campo e as contas ligadas ao post. `audit_log`: `source_suggestion.suggest`, `listing.post_author`, `listing.post_author_skip`. O @ digitado nunca vira crédito público: o "Anúncio de @…" continua vindo da API, quando a conta é acompanhada e a coleta assume o post. O e2e põe dois anúncios antigos do seed (d52, d56) numa hashtag fictícia inativa (`e2esemconta_demo`).

## Agendamento e fila (Fase 17)

- **Por quê:** o agendamento do GitHub Actions passou a rodar 1 ou 2 vezes por dia (07/12/2026) em vez de toda hora, e o `process-posts` (50 posts por rodada) ficou com cerca de 1.400 posts na fila. Um S60 da @luxxrepasses de 10/12 não tinha entrado no site em 13/12.
- **Supabase Cron** (decisão do dono do produto, 13/12/2026): `supabase/cron/schedule.sql` agenda os 9 jobs de rotina com `pg_cron` + `pg_net`, lendo o segredo do Vault (`cron_secret`) a cada chamada. Não é migration (os bancos locais não têm as extensões): o dono roda no SQL Editor de produção (RUNBOOK, "Agendamento (Supabase Cron)"). O workflow do GitHub continua de reserva e chama todos os jobs de rotina em toda rodada.
- **`?if_due=1`** (`ifDue`, `--if-due` no CLI): jobs com `minIntervalMinutes` no registro (`token-health`, `expire-listings`, `purge-stale-queue`: 20 h) só rodam se a última rodada completa (sucesso, ou "nada a fazer"; trava não conta) for mais antiga; senão voltam `skipped` sem linha em `job_runs`. Rodar à mão sempre roda. As coletas já se controlam pelo intervalo de cada fonte.
- **`?background=1`:** a rota responde 202 na hora e roda o job com `after()` (dentro do `maxDuration` de 300 s); o resultado vai para `job_runs`. O `pg_net` desiste em segundos e não pode esperar minutos.
- **`process-posts` processa a fila inteira** (`processPendingRawPosts` em lotes de 100, oldest first) até o orçamento de tempo (240 s; `--limit=N` ainda limita). Posts reprovados no pré-filtro não custam IA. Legendas editadas só se sobrar tempo (até 20). Estatística `pendingLeft` e alerta a partir de 300 posts esperando.
- **Business Discovery até um post conhecido:** depois das páginas de `business_discovery_pages` (2), a coleta segue lendo (até `MAX_BUSINESS_DISCOVERY_PAGES` = 8, 200 posts) enquanto a última página não tiver nenhum post já gravado nem post mais velho que `queue_max_age_days`. Conta que posta muito não perde post quando a rodada atrasa.

## Variáveis de ambiente

- Segredos **só** em variáveis de ambiente. **Nunca** commite `.env*` (o `.gitignore` já bloqueia). Mantenha `.env.example` atualizado a cada variável nova.
- Variáveis públicas (`NEXT_PUBLIC_*`) passam por `src/lib/env/public.ts`, com referência literal para o Next conseguir inlinar. Segredos passam por `serverEnv()` em `src/lib/env/server.ts`, que importa `server-only`.
- Cada módulo exige o que usa com `requireKeys(serverEnv(), ["ANTHROPIC_API_KEY"])`, que gera um erro claro listando o que falta.

## Regras inegociáveis (compliance)

1. **Proibido scraping do Instagram.** Nada de navegador headless, login automatizado, bibliotecas não oficiais (instaloader, instagrapi etc.), proxies ou engenharia reversa. Somente a **API oficial da Meta** (Graph API em `graph.facebook.com`). Vale também "só para testar".
2. **Imagens de terceiros:** fotos no nosso storage só de anúncio autorizado ou reivindicado, com a licença aceita (Termos do Anunciante, `terms_acceptances`). Sem isso, as fotos do post aparecem **só pela incorporação oficial do Instagram** (iframe servido por ele, com crédito e link para o post; nos cards e no carrossel, o post inteiro reduzido, nunca cortado): nenhuma foto é baixada, copiada, reprocessada ou guardada, e `media_url` não é pedido. A Meta proíbe manipular ou extrair o conteúdo incorporado, e a incorporação não entrega miniatura.
3. **Legenda original:** a página mostra dados estruturados + um resumo escrito com palavras próprias (IA) ou a descrição do vendedor; nunca a legenda completa (a incorporação usa a forma sem legenda). A página mostra o @ da loja como crédito, nunca o telefone (só no redirect de `/r`).
4. **LGPD:** do vendedor, guarde o que o anúncio publicou e o que ele informou no formulário ou ao autorizar (nome, tipo, WhatsApp, CPF, CNPJ opcional, e-mail opcional), só para o anúncio e o acompanhamento. CPF e CNPJ nunca vão para o site nem para o Google. Toda página de anúncio tem **"Este anúncio é seu? Remover | Reivindicar"**. Remoção processada em até 48h, com **blocklist** que impede reimportar. **O clique no botão de contato não coleta dado pessoal do comprador**: IP e user agent só em **hash com salt** (`HASH_SALT`). A conversa é entre comprador e vendedor: o site não a recebe.
5. **Transparência:** todo anúncio diz que é de terceiro ("Anúncio de terceiro, publicado no Instagram e divulgado pelo {site}." ou "…cadastrado pelo vendedor no {site}."), que quem vende é o vendedor e que o {site} não participa da negociação nem recebe pagamento pelo carro, e mostra o bloco de dicas de segurança. Cobrança futura do vendedor só com aceite de novos termos.
6. **Marca Volvo:** uso apenas descritivo. **Sem logotipo, sem "iron mark", sem elementos visuais oficiais.** O rodapé sempre mostra "Não afiliado à Volvo Car Corporation." (`site.brandDisclaimer`).
7. **Segredos** só em env; `.env.example` sempre atualizado.
8. Textos jurídicos (termos, privacidade, termos do anunciante) são **rascunhos marcados para revisão por advogado**.

Também não faça:

- Não invente dados de mercado (preço médio, FIPE) sem fonte; proponha a integração antes.
- Não armazene dados pessoais do comprador (nada no clique; a conversa é com o vendedor). A exceção é o e-mail do alerta de busca: só com consentimento e confirmação, só para os alertas, apagado ao cancelar ou vencer, e nunca enviado ao Google.
- Não pule fases.

## Fatos da API da Meta (conferidos em nov/2026; detalhes em `docs/meta-setup.md`)

- **Conta:** @buymyvolvo, app "Buy My Volvo" em modo de desenvolvimento, token de usuário de 60 dias (vence 07/01/2027). Página no Business Suite ⇒ o token precisa também de `business_management` e `ads_read`.
- **Confirmado em 08/11/2026:** Business Discovery funciona com _Standard Access_ (sem App Review, sem CNPJ). Hashtag Search também respondeu em modo de desenvolvimento (contrariando a doc); tratar como bônus. Conta inexistente, pessoal ou com restrição de idade responde `110`/`2207013`.

- Graph API vigente: **v27.0** (`META_GRAPH_VERSION`).
- **Business Discovery:** `GET /{IG_USER_ID}?fields=business_discovery.username(x){...}`. Permissões: `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`. Paginação por `before`/`after` montados à mão. Contas age-gated e pessoais não retornam. `GET` direto num media retornado falha.
- **Hashtag Search:** exige App Review do recurso **Instagram Public Content Access** + `instagram_basic`. Limite de **30 hashtags únicas por 7 dias (janela móvel)**. `recent_media` **e** `top_media` contam no limite. `recent_media` traz só as últimas 24h, até 50 por página, só cursor `after` (sempre igual), **sem `username`** e sem posts impulsionados. `GET /{ig-user-id}/recently_searched_hashtags` mostra o que já contou na janela.
- Business Discovery e Hashtag Search seguem o **Platform Rate Limiting** (header `X-App-Usage`), não o BUC. Leia os dois headers (`X-App-Usage` e `X-Business-Use-Case-Usage`).
- O endpoint de oEmbed exige App Review de **Meta oEmbed Read**. Os metadados servem **só para exibição**; nunca extraia nem persista nada deles.
