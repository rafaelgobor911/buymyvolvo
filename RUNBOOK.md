# RUNBOOK: Buy My Volvo em produção

Guia de operação: como colocar no ar, rotina, o que fazer quando algo quebra.

Arquitetura:

- **Vercel** (plano Hobby, gratuito): site e funções.
- **Supabase**: Postgres, login, fotos dos vendedores e o agendamento dos jobs (Supabase Cron, desde a Fase 17).
- **GitHub Actions**: migrations, reserva do agendamento e jobs rodados à mão.

Endereço oficial: `https://buymyvolvo.com.br`. O `www` redireciona para ele.

> **Plano gratuito da Vercel:** os termos da Vercel limitam o Hobby a uso pessoal e não comercial. Quando o site gerar receita (anúncios, planos pagos ou comissão), mude para o **Pro**. O código não muda.

---

## 1. Colocar no ar (Fase 7b)

Faça na ordem. Cada passo diz onde fica a configuração.

### 1.1 Supabase

1. **Migrations:**
   1. Em **GitHub** → **Settings** → **Secrets and variables** → **Actions**, crie o segredo `MIGRATION_DATABASE_URL`. O valor é a connection string do **Session pooler**, porta 5432, em Supabase → **Connect**.
   2. Em **Actions** → **Banco: migrations** → **Run workflow**, rode primeiro **sem** marcar "Aplicar": só lista as pendentes.
   3. Rode de novo **marcando** "Aplicar".
   4. O seed fictício **nunca** vai para lá (o CLI recusa banco remoto).
2. **Auth:** **Authentication** → **URL Configuration**:
   - Site URL `https://buymyvolvo.com.br`;
   - Redirect URLs `https://buymyvolvo.com.br/**`.
3. **E-mails de login:** siga [`docs/login-email.md`](docs/login-email.md): modelos de e-mail e SMTP próprio para os vendedores.
4. **Google (opcional):** siga [`docs/login-google.md`](docs/login-google.md).
5. **Chave secreta:** em **Project Settings** → **API Keys**, copie a _Secret key_ (`sb_secret_…`). Ela vira `SUPABASE_SERVICE_ROLE_KEY` na Vercel, para as fotos dos vendedores. O bucket `listing-photos` é criado sozinho no primeiro envio.

### 1.2 Vercel

1. **New Project** → importe o repositório do GitHub. A Vercel detecta o Next.js; não mude os comandos.
2. **Settings** → **Functions**: confirme que o **Fluid Compute** está ligado. Os jobs precisam de até 300 s; sem ele, o limite cai para 60 s.
3. **Settings** → **Environment Variables**, para _Production_:

| Variável                                                                       | Valor                                                        |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| `NEXT_PUBLIC_SITE_URL`                                                         | `https://buymyvolvo.com.br`                                  |
| `NEXT_PUBLIC_SITE_NAME`                                                        | `Buy My Volvo` (opcional, é o padrão)                        |
| `NEXT_PUBLIC_DEMO_MODE`                                                        | `false`                                                      |
| `DATABASE_URL`                                                                 | Supabase → **Connect** → **Transaction pooler** (porta 6543) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`                    | URL do projeto e _Publishable key_                           |
| `SUPABASE_SERVICE_ROLE_KEY`                                                    | _Secret key_ do passo 1.1.5                                  |
| `ADMIN_EMAILS`                                                                 | e-mail(s) do admin, separados por vírgula                    |
| `HASH_SALT`                                                                    | valor aleatório novo: `openssl rand -base64 48`              |
| `CRON_SECRET`                                                                  | outro valor aleatório novo (o mesmo vai para o GitHub)       |
| `ANTHROPIC_API_KEY`                                                            | chave da Anthropic (extração)                                |
| `META_APP_ID`, `META_APP_SECRET`, `IG_BUSINESS_USER_ID`, `IG_LONG_LIVED_TOKEN` | ver [`docs/meta-setup.md`](docs/meta-setup.md)               |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID`                                                | ID do GA4 (`G-…`), ver 1.4                                   |
| `NEXT_PUBLIC_GOOGLE_ADS_ID`, `NEXT_PUBLIC_GOOGLE_ADS_LEAD_LABEL`               | só quando houver campanha (ver 1.4)                          |
| `RESEND_API_KEY`, `EMAIL_FROM`                                                 | e-mail dos alertas de busca (ver 1.6)                        |

**Nunca** defina `ADMIN_TEST_LOGIN_EMAIL` nem `SELLER_TEST_LOGIN_EMAIL` na Vercel.

O build de produção **falha de propósito** se faltar algo obrigatório ou se houver configuração de teste (`src/lib/env/production.ts`). A mensagem lista o que corrigir.

4. **Settings** → **Domains**:
   - adicione `buymyvolvo.com.br` e `www.buymyvolvo.com.br` (este redirecionando para o primeiro);
   - crie no registro.br os registros DNS que a Vercel indicar.
5. As prévias (_Preview_) podem usar o modo de prévia (`NEXT_PUBLIC_DEMO_MODE=true`) com um banco à parte. Nunca aponte uma prévia para o banco de produção com o modo de prévia ligado.

### 1.3 GitHub (reserva do agendamento e jobs à mão)

Em **Settings** → **Secrets and variables** → **Actions**:

- **Variable** `SITE_URL` = `https://buymyvolvo.com.br`. Sem ela, o workflow de jobs não faz nada.
- **Secret** `CRON_SECRET` = o mesmo valor da Vercel.

Depois rode **Actions** → **Jobs agendados** → **Run workflow** com "Ensaio" marcado e confira que todos respondem 200.

O agendamento principal é o Supabase Cron: veja "Agendamento (Supabase Cron)" na seção 2.

### 1.4 Google (Analytics, Search Console, Ads)

1. **Analytics:**
   1. Crie uma propriedade GA4 (fuso: São Paulo; moeda: real) e um fluxo da Web para `buymyvolvo.com.br`.
   2. O ID `G-…` vai para `NEXT_PUBLIC_GA_MEASUREMENT_ID`.
   3. Em **Admin** → **Eventos**, marque `generate_lead` como **evento-chave**: é o clique em "Falar com o vendedor".
   4. O script só carrega depois que o visitante aceita os cookies.
2. **Search Console:**
   1. Verifique o domínio por DNS no registro.br.
   2. Envie `https://buymyvolvo.com.br/sitemap.xml`.
   3. Se o Search Console oferecer a opção de mostrar o site nos recursos de IA do Google, deixe ligada.
3. **Bing Webmaster Tools** (desde a Fase 15a; o Copilot responde pelo índice do Bing):
   1. Entre em bing.com/webmasters com uma conta Microsoft e escolha **Importar do Google Search Console**: o site e o sitemap vêm verificados, sem DNS novo.
   2. O site já avisa o Bing pelo **IndexNow** (job `ping-indexnow`, chave em `https://buymyvolvo.com.br/indexnow-key.txt`). Na seção IndexNow do Bing Webmaster, confira se as URLs enviadas aparecem.
4. **Google Ads** (quando houver campanha):
   1. Crie a conversão "Contato" e copie o ID (`AW-…`) e o rótulo para as duas variáveis.
   2. Ligar o Ads muda a versão do consentimento: todos veem o banner de novo, agora com a opção "Publicidade".
   3. Vincule o GA4 ao Ads para importar o `generate_lead`.

### 1.5 Testes de fumaça (no site publicado)

- [ ] Home, busca, `/volvo/xc60`, um anúncio. O aviso de prévia **não** aparece.
- [ ] Clique de contato num anúncio real, num celular: o WhatsApp abre com a mensagem e o código `VX-…`. O lead aparece em `/admin/leads`.
- [ ] Login do admin pelo link no e-mail, aberto no celular.
- [ ] Banner de cookies:
  - "Recusar": nenhum pedido a `googletagmanager.com` (aba Rede do navegador);
  - "Aceitar": GA4 em **Tempo real**.
- [ ] `/sitemap.xml` e `/robots.txt` com o domínio certo.
- [ ] Primeira coleta: em `/admin/jobs`, "rodar agora" do `collect-business-discovery` em ensaio, depois de verdade, depois `process-posts`. Revise a moderação.

---

### 1.6 E-mail dos alertas de busca (Resend, desde a Fase 13a)

Sem estas duas variáveis, o site simplesmente não oferece alertas (o formulário não aparece) e o job `send-search-alerts` não tem o que fazer.

1. Crie a conta em resend.com. O plano gratuito tem limite diário e mensal de envios: confira na página de preços antes de divulgar os alertas.
2. **Domains → Add Domain:** `buymyvolvo.com.br` (escolha a região mais próxima que for oferecida). Crie no registro.br os registros que o Resend mostrar (DKIM e o SPF/MX de retorno) e espere o domínio ficar **Verified**. Recomendado também um DMARC: registro TXT em `_dmarc` com `v=DMARC1; p=none;`.
3. **API Keys → Create API Key:** permissão **Sending access**, só para esse domínio. Copie a chave direto para a Vercel, em `RESEND_API_KEY` (_Production_). Ela não volta a aparecer no Resend.
4. Na Vercel, `EMAIL_FROM` = `Buy My Volvo <alertas@buymyvolvo.com.br>` (o endereço precisa ser do domínio verificado). **Redeploy.**
5. Teste: na busca, crie um alerta com o seu e-mail e confirme pelo link. Ele aparece em `/admin/alertas`. O primeiro aviso sai na rodada seguinte do job depois que entrar um anúncio que combine.

## 2. Rotina

### Jobs

Quem chama os jobs é o **Supabase Cron** (desde a Fase 17), com o horário em UTC (Brasília = UTC−3). O workflow **Jobs agendados** do GitHub (`.github/workflows/jobs.yml`) fica de reserva: toda hora, aos 17 minutos, ele chama todos os jobs de rotina. O agendamento do GitHub não é confiável: a partir de 07/12/2026 passou a rodar só 1 ou 2 vezes por dia, e a fila do `process-posts` acumulou cerca de 1.400 posts.

| Job                          | Supabase Cron (UTC)  | O que faz em cada chamada                                                   |
| ---------------------------- | -------------------- | --------------------------------------------------------------------------- |
| `collect-business-discovery` | toda hora, :05       | lê as lojas cujo intervalo (3 h) passou, até achar um post já conhecido     |
| `collect-hashtags`           | toda hora, :10       | lê as hashtags do dia (cada uma 1 vez por dia; 240 s por chamada)           |
| `process-posts`              | toda hora, :20       | processa a fila inteira, até 240 s (o pré-filtro descarta a maioria sem IA) |
| `suggest-sources`            | toda hora, :30       | junta os @ dos anúncios de hashtag (sem API)                                |
| `send-search-alerts`         | toda hora, :35       | manda os alertas de busca                                                   |
| `ping-indexnow`              | toda hora, :40       | avisa o Bing dos anúncios novos, vendidos e removidos                       |
| `token-health`               | 09:17 (06h17 em BSB) | só se a última rodada completa tiver mais de 20 h                           |
| `expire-listings`            | 09:22 (06h22 em BSB) | só se a última rodada completa tiver mais de 20 h                           |
| `purge-stale-queue`          | 09:27 (06h27 em BSB) | só se a última rodada completa tiver mais de 20 h                           |

- As chamadas agendadas levam `?if_due=1`: os jobs diários rodam na primeira chamada depois de 20 h e as outras voltam na hora, sem registro. Por isso qualquer gatilho pode chamar todos os jobs a qualquer hora. Rodar à mão (GitHub ou `/admin/jobs`) sempre roda.
- O Supabase Cron chama com `?background=1`: o site responde 202 na hora e roda o job logo depois (até 300 s). O resultado fica em `/admin/jobs`.
- Chamadas repetidas (Supabase e GitHub na mesma hora) não causam problema: os jobs têm trava e são idempotentes.
- Para rodar um job na mão:
  - pelo GitHub: **Actions** → **Jobs agendados** → **Run workflow**, escolhendo o job (e "Ensaio" para não gravar);
  - pelo site: `/admin/jobs`.
- **Fila acumulada:** o `process-posts` avisa ("N posts ainda esperando o processamento") quando sobram 300 ou mais depois de uma rodada. Quase sempre é o agendamento parado: veja "Agendamento (Supabase Cron)".
- **Minutos do GitHub:** o repositório é público, então os minutos do Actions são gratuitos. Se ele voltar a ser privado (2.000 minutos grátis por mês), espace a linha `cron` do workflow.

### Agendamento (Supabase Cron)

Configuração, uma vez só, no projeto de produção do Supabase:

1. **Integrations** → **Cron**: ative (instala o `pg_cron`). Em **Database** → **Extensions**, ative também o **`pg_net`**.
2. **Integrations** → **Vault** → **Add new secret**: nome `cron_secret` (exatamente assim, em minúsculas: `CRON_SECRET` não é achado), valor igual ao `CRON_SECRET` da Vercel (o mesmo do GitHub).
3. **SQL Editor**: cole o conteúdo de [`supabase/cron/schedule.sql`](supabase/cron/schedule.sql) e rode. A última consulta lista os 9 jobs `bmv-…`. Rodar de novo só atualiza os horários.
4. Na hora seguinte, confira (SQL Editor):
   - respostas do site, guardadas por 6 h: `select status_code, content::text, created from net._http_response order by created desc limit 20;` (202 = aceito; 401 = segredo diferente do da Vercel);
   - o que cada job fez: `/admin/jobs`.

O segredo fica só no Vault e é lido a cada chamada: não aparece na lista de jobs. Trocou o `CRON_SECRET` na Vercel? Faça um **Redeploy** (a variável só vale no deploy seguinte) e troque também o `cron_secret` no Vault e o segredo do GitHub. Para parar todas as chamadas: `select cron.unschedule(jobname) from cron.job where jobname like 'bmv-%';`.

### Fila antiga (desde a Fase 12)

- **Configurações → Idade máxima da fila** (20 dias; 0 desliga): posts mais antigos não entram, e o `purge-stale-queue` **apaga de vez** os anúncios nunca publicados e sem autorização cujo post mais recente passou do limite, junto com os posts antigos que não viraram anúncio mantido. Autorizados, publicados, removidos e anúncios com contato, foto, reivindicação ou pedido de remoção nunca são apagados.
- Mudou o limite? Rode primeiro o job com **Ensaio** (Actions → Jobs agendados → `purge-stale-queue` + Ensaio) e confira as contagens antes da rodada de verdade.

### Alertas de busca (desde a Fase 13a)

- O comprador pede o aviso na busca, nas páginas de modelo ou num anúncio vendido e confirma pelo link do e-mail (sem confirmar em 48 h, o pedido é apagado). O alerta vale 6 meses; 14 dias antes de vencer, ele recebe um e-mail para manter por mais 6.
- `send-search-alerts` (toda hora): manda os anúncios publicados desde o último aviso (até 10 por e-mail, com link para ver todos), os avisos de renovação, e apaga os alertas vencidos ou não confirmados.
- **`/admin/alertas`:** quantos alertas e compradores há, por modelo e por estado. É um bom argumento no convite às lojas ("N pessoas esperam um XC60 em SP"). Os e-mails não aparecem no admin.
- **Pedido de exclusão (LGPD):** o comprador cancela sozinho por qualquer e-mail de alerta. Se pedir para nós, use **Apagar a pedido** em `/admin/alertas` (o registro guarda só a quantidade).
- E-mails que voltam ou marcados como spam aparecem no painel do Resend (**Emails**). Endereço que volta sempre: apague os alertas dele em `/admin/alertas`.

### Guias dos modelos (desde a Fase 13b)

- Os quatro guias (`/guia/xc60`, `/guia/xc40`, `/guia/xc90`, `/guia/v40`) foram revisados em 05/12/2026 e estão publicados: no sitemap, no rodapé ("Guias") e nas páginas do modelo.
- **Corrigir um guia:** texto, observação de motor ou nota se corrige em `src/content/guides.ts` (e o `updatedAt` vai para a data do dia); motor, versão ou ano errado se corrige na taxonomia (`src/lib/taxonomy/data.ts` + `npm run db:generate`), e a correção vale para o site todo. Se a taxonomia ganhar ou perder um motor numa geração que tem lista curada, um teste falha até a lista do guia acompanhar.
- **Guia novo** começa como rascunho (`reviewed: false`): abre normalmente, com o aviso "Rascunho em revisão", mas o Google não indexa e o site não tem links para ele. Depois da revisão, `reviewed: true`.
- **Recall novo da Volvo** (Fase 13c): baixe o comunicado na página de recalls da Volvo, acrescente a campanha no fim de `src/content/recalls.ts` (resumo com palavras próprias, anos-modelo, o que é só parte do modelo) e rode `npm test`. Os guias mostram sozinhos, na geração certa. Campanha de 1 a 4 carros leva `units`.

### Token da Meta

- O token de usuário vale 60 dias (o atual vence em **07/01/2027**). O `token-health` avisa no admin a partir de 10 dias antes. Renove pelo Graph API Explorer (passo a passo em `docs/meta-setup.md`) e troque `IG_LONG_LIVED_TOKEN` na Vercel, com um Redeploy.

### O que olhar

- **Início do admin** (`/admin`): fila de moderação (anúncios que pedem revisão e os do formulário esperando aprovação), remoções vencendo (48 h), alertas de jobs e do token.
- **E-mail do GitHub:** um job que responde diferente de 200 faz o workflow falhar e o GitHub avisa por e-mail.
- **Remoções:** o compromisso público é confirmar em até 48 h (`/admin/remocoes`).
- **Custo de IA:** os últimos 30 dias aparecem em `/admin/jobs`.

### Contato direto (desde a Fase 14)

O anúncio de terceiro vai ao ar sozinho quando os dados estão bons e o post é claramente do Brasil; o botão leva o comprador ao WhatsApp (ou ao Instagram) do próprio vendedor, com a mensagem "Olá! Vi seu Volvo … anunciado no Buy My Volvo … (ref. VX-…)". A mensagem fica em **Configurações → Contato com o vendedor**.

1. **Moderação:** só chega o que pede uma pessoa. A primeira linha de cada anúncio diz o motivo ("Pode não ser um anúncio do Brasil (…)", resumo com contato, campos faltando…). Corrija e **Aprove** (atalho A) ou **Rejeite** (R).
2. **Formulário "Anuncie seu Volvo"** (gratuito): o anúncio entra em **Autorizados**. Confirme com o vendedor pelo WhatsApp (o número digitado não é comprovado), confira as fotos (dá para excluir) e aprove.
3. **Anúncio que chegou por fora** (WhatsApp, OLX, Webmotors, Marketplace): **Anúncios → Novo anúncio a partir de texto**; ele entra na moderação.
4. **Pedido de remoção ou reivindicação:** como antes (Remoções e Reivindicações). Loja que pedir para sair: confirme a remoção, que bloqueia telefone, @ e posts.

5. **Acompanhamento** (desde a Fase 14b, de preferência pelo celular): em `/admin/acompanhamento`, para cada vendedor da aba **Para perguntar**, confira a mensagem, toque em **Abrir o WhatsApp** (ou copie e abra o Direct do @buymyvolvo) e registre a resposta quando ela chegar (a aba **Esperando resposta** guarda os que já foram perguntados). Vendido, o anúncio passa a aparecer como vendido. Vendedor que pedir para sair: registre a resposta e remova o anúncio em Anúncios (com bloqueio).

**Preço ou km fora do comum** (desde a Fase 15a): o anúncio novo com preço acima do dobro do normal do modelo, ou com menos de 1.000 km num carro com mais de um ano, chega na moderação com o motivo na primeira linha ("Preço fora do comum para o XC60: …"). Quase sempre é número lido errado: corrija preço ou km e aprove, ou rejeite. **Uma vez, depois do merge da 15a:** o job **`hold-unusual-values`** faz o mesmo com os anúncios do Instagram que já estavam no ar (só os que ninguém aprovou nem editou no admin). Rode o ensaio (**Jobs agendados** com o job `hold-unusual-values` e "Ensaio" marcado): o alerta lista os códigos e os motivos. Confira antes de rodar de verdade.

**Contas sugeridas** (desde a Fase 16): o aviso "N conta(s) sugerida(s) para conferir" no Início leva a **Fontes → Ver contas sugeridas**. Para cada @ (a loja ou o vendedor citado na legenda de um anúncio de hashtag): **Conferir** (uma chamada da API; conta pessoal vai para "Não lidas pela API", porque a API oficial não lê contas pessoais), olhe o nome, a bio e quantos posts recentes são anúncios de Volvo, e então **Acompanhar** (entra em Fontes e é lida a cada 3 h; defina o local padrão da loja em Fontes) ou **Dispensar** (fotógrafo, oficina, perfil de carros que não vende). Depois de acompanhar, a coleta seguinte junta os anúncios dela que vieram da hashtag. Conta que pedir para sair: pause a fonte em Fontes e, se pedir remoção, use Remoções (que bloqueia o @).

**Anúncios sem conta** (desde 17/12/2026): quase ninguém cita o próprio @ na legenda, e a API de hashtags não diz quem postou. Em **Fontes → Anúncios sem conta**, abra o post de cada anúncio, leia o @ no alto e digite em "Conta que postou" → **Sugerir conta** (a conta vai para "Para conferir"); **Pular** quando não der para saber (uma repostagem traz o anúncio de volta). Dá para fazer o mesmo na tela do anúncio no admin.

**Contatos confirmados** (desde a Fase 18, 23/12/2026): os números de contato do admin contam só o clique que o navegador confirmou ter vindo da página do anúncio. Em **Leads**, o funil mostra quantos tiveram a mensagem montada no aplicativo (prévia do link do contato) e o link aberto em outra rede, e "Filtrados" diz quantos cliques foram barrados e por quê; em **Últimos contatos**, cada código com o que se sabe dele. O alerta **"Pico de contatos"** no Início (10 ou mais numa hora) quase sempre é robô: confira em Leads se os contatos têm sinais. No **Acompanhamento**, quando o vendedor não achar a mensagem com o código, registre **"Não recebeu mensagem com esse código"**. Uma pessoa barrada vê "Toque no botão de novo" e consegue o contato no segundo toque; se um vendedor ou comprador disser que o botão não funciona, olhe os motivos em Filtrados.

**Uma vez, na volta ao contato direto:** o job **`publish-queue`** publica a fila que esperava autorização. Rode primeiro o ensaio (`/admin/jobs` → "Ensaio", ou **Jobs agendados** com o job `publish-queue` e "Ensaio" marcado) e confira os números (`published`, `held_*`); o alerta lista os códigos que podem não ser do Brasil. Depois rode de verdade. Rodar de novo é inofensivo: só publica o que ainda estiver na fila e passar nas checagens.

---

## 3. Quando algo dá errado

| Sintoma                                                             | O que fazer                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alerta "token da Meta vence em N dias"                              | Gere um token novo ([`docs/meta-setup.md`](docs/meta-setup.md), etapa D) e troque `IG_LONG_LIVED_TOKEN` na Vercel. A troca vale no próximo deploy: em **Deployments**, use **Redeploy**.                                                                                                                                                                                    |
| Job com `rate_limit` da Meta                                        | Nada: ele para e continua na próxima hora. Se persistir, espace o `collect-business-discovery` (workflow).                                                                                                                                                                                                                                                                  |
| Meta responde "API access blocked" (código 200)                     | O app ou a conta do Facebook que o administra foi restrito. Entre no Facebook (verificação de segurança, Status da conta) e no painel do app em developers.facebook.com (alertas, "Ação necessária"). Depois de liberado, pode levar alguns minutos.                                                                                                                        |
| Posts com erro na extração (alerta do `process-posts`)              | A mensagem do erro aparece no alerta do job (GitHub e `/admin/jobs`). Corrija a causa (por exemplo, `ANTHROPIC_API_KEY` ausente ou sem crédito; depois de mudar na Vercel, **Redeploy**) e rode **Jobs agendados** com o job `process-posts` e "Reprocessar posts com erro" marcado.                                                                                        |
| Orçamento de hashtags no limite                                     | Veja `/admin/fontes`. Pause hashtags pouco úteis; a janela é de 7 dias corridos.                                                                                                                                                                                                                                                                                            |
| Alerta "N posts ainda esperando o processamento"                    | O agendamento não está rodando de hora em hora. Confira o Supabase Cron (respostas em `net._http_response`: 202 é o certo) e `/admin/jobs`. Enquanto isso, rode **Jobs agendados** com o job `process-posts`: cada rodada processa até 240 s de fila.                                                                                                                       |
| Supabase Cron com 401 em `net._http_response`                       | O `cron_secret` do Vault não é igual ao `CRON_SECRET` da Vercel, o segredo não se chama exatamente `cron_secret` (em minúsculas) ou o valor novo da Vercel ainda não teve **Redeploy**. Acerte no Vault (Integrations → Vault). Não precisa rodar o script de novo: o segredo é lido a cada chamada.                                                                        |
| Workflow de jobs com 401                                            | `CRON_SECRET` diferente entre GitHub e Vercel. Acerte os dois (no GitHub, em **Repository secrets**, não em Environments) e faça **Redeploy** na Vercel: a variável só vale no deploy seguinte.                                                                                                                                                                             |
| Workflow de jobs com 503                                            | `CRON_SECRET` ausente na Vercel.                                                                                                                                                                                                                                                                                                                                            |
| "CRON_SECRET vazio" no workflow                                     | O segredo não está em **Repository secrets** (talvez em Environments → production ou em Variables). Crie em Settings → Secrets and variables → Actions → Repository secrets.                                                                                                                                                                                                |
| Job que estoura o tempo (504)                                       | Confira o Fluid Compute (1.2.2). Os jobs de coleta param sozinhos em 240 s e continuam na rodada seguinte.                                                                                                                                                                                                                                                                  |
| Deploy novo com problema                                            | Vercel → **Deployments** → deploy anterior → **Instant Rollback**. Migrations não voltam sozinhas: se a última mudou o banco, avalie antes.                                                                                                                                                                                                                                 |
| Migration falhou                                                    | Cada migration roda numa transação: nada fica pela metade. Corrija com uma **migration nova** (nunca edite uma já aplicada) e rode o workflow de novo.                                                                                                                                                                                                                      |
| Migration com `password authentication failed`                      | A senha do banco mudou e o segredo `MIGRATION_DATABASE_URL` do GitHub ficou com a antiga. Copie a string do **Session pooler** (porta 5432) com a senha atual e atualize o segredo. Sempre que trocar a senha do banco, atualize os dois: `DATABASE_URL` na Vercel (com **Redeploy**) e `MIGRATION_DATABASE_URL` no GitHub.                                                 |
| Supabase pausado ou fora                                            | No plano gratuito, projetos parados por dias são pausados; os jobs de hora em hora mantêm o projeto ativo. Reative no painel. O site mostra erro até o banco voltar.                                                                                                                                                                                                        |
| `send-search-alerts` falha com "E-mail dos alertas não configurado" | Faltam `RESEND_API_KEY` ou `EMAIL_FROM` na Vercel (1.6). Acerte e faça **Redeploy**. Nenhum aviso se perde: o alerta continua de onde parou.                                                                                                                                                                                                                                |
| Alerta do job com `Resend 403` ou `Resend 422`                      | Domínio não verificado ou `EMAIL_FROM` fora do domínio verificado. Confira **Domains** no Resend e o valor de `EMAIL_FROM`.                                                                                                                                                                                                                                                 |
| Alerta do job com `Resend 429`                                      | Limite de envio do plano do Resend. Os avisos que não saíram ficam para a rodada seguinte; se for frequente, troque de plano.                                                                                                                                                                                                                                               |
| Pedido de dados pessoais (LGPD)                                     | Anúncio: o próprio link "Remover" resolve. Alerta de busca: **Apagar a pedido** em `/admin/alertas`. Outros pedidos chegam pelo contato da Política de Privacidade; responda em até 15 dias.                                                                                                                                                                                |
| Segredo vazado                                                      | Gere outro e troque na Vercel (e no GitHub, se for o `CRON_SECRET`), depois redeploy. Trocar o `HASH_SALT` zera a deduplicação de cliques (24 h) e as contagens diárias por aparelho, e **invalida os links já enviados**: convites de autorização (gere novos) e links dos e-mails de alerta (os alertas continuam valendo e os próximos e-mails já saem com o link novo). |

---

## 4. Referências

- Projeto e convenções: [`CLAUDE.md`](CLAUDE.md).
- Plano e decisões: [`docs/plano.md`](docs/plano.md).
- Meta: [`docs/meta-setup.md`](docs/meta-setup.md).
- Login: [`docs/login-email.md`](docs/login-email.md) e [`docs/login-google.md`](docs/login-google.md).
- Variáveis: [`.env.example`](.env.example).
