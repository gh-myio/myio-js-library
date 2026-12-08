# Plano de migração total das anotações: ThingsBoard → GCDR

- Data: 2026-12-08
- Status: **RASCUNHO**, aguardando aprovação
- Base: RFC-0218 (client), RFC-0219 (Shopping v5.2.0), RFC-0221 (Head Office) e a proposta do GCDR para o endpoint de import (RFC-0036, Phase 1 Backfill)
- Arquivos anexos:
  - `PLANO-MIGRACAO-ANOTACOES-GCDR-correspondencia.csv`: dashboard ↔ cliente TB ↔ cliente GCDR ↔ volumes
  - `PLANO-MIGRACAO-ANOTACOES-GCDR-pendencias-devices.csv`: devices com anotação que precisam de saneamento

## 1. Objetivo

O GCDR passa a ser a **única** fonte das anotações de device: leitura, escrita e histórico. O atributo `log_annotations` do ThingsBoard deixa de ser usado.

Resultado esperado:
- uma anotação criada no GCDR aparece no dashboard;
- as travas de permissão passam a ser validadas pelo servidor;
- o Head Office carrega em cerca de 1 s.

## 2. Escopo

24 dashboards v5.2.0 no TB. **20 entram** no escopo. Ficam fora os 4 de teste/homolog:
- Pre Setup VICTOR-TESTE
- Pre Setup HOMOLOG
- Pre Setup BAS
- TABOÃO TESTE-HOMOLOG-DESENV

O TABOÃO homolog será usado como **ambiente de teste** (ver §6).

### Levantamento do TB em 2026-12-08 (só leitura)

| Dashboard | Cliente | Devices | c/ gcdrDeviceId | Anotações | Ativas | Arquivadas | Sem gcdrDeviceId |
|---|---|---:|---:|---:|---:|---:|---:|
| Rio Poty | Rio Poty | 431 | 401 | 194 | 38 | 156 | 1 |
| Metrópole Ananindeua | Metrópole | 379 | 350 | 186 | 23 | 163 | 4 |
| Mestre Álvaro | Mestre Álvaro | 422 | 404 | 174 | 34 | 140 | 0 |
| Montserrat | Montserrat | 207 | 183 | 77 | 55 | 22 | 0 |
| Moxuara | Moxuara | 377 | 350 | 75 | 33 | 42 | 3 |
| Shopping da Ilha | Shopping da Ilha | 475 | 417 | 69 | 20 | 49 | 0 |
| Campinas Shopping | Campinas Shopping | 459 | 260 | 46 | 7 | 39 | 2 |
| Ilha Plaza | Ilha Plaza | 172 | **0** | 28 | 11 | 17 | **28** |
| Shopping Plaza Macaé | Shopping Plaza Macaé | 184 | 168 | 25 | 22 | 3 | 0 |
| Praia da Costa | Praia da Costa | 553 | 315 | 22 | 19 | 3 | 5 |
| Contagem | Shopping Contagem | 298 | **23** | 11 | 9 | 2 | 9 |
| West Plaza | West Plaza | 273 | 248 | 10 | 8 | 2 | 1 |
| Melicidade (BAS) | Melicidade | 60 | 31 | 3 | 3 | 0 | 2 |
| Shopping Taboão | Shopping Taboão | 359 | 339 | 2 | 2 | 0 | 0 |
| Tecon Imbituba | Tecon Porto de Imbituba | 12 | 6 | 2 | 2 | 0 | 0 |
| Mogi Shopping | Mogi Shopping | 184 | 181 | 1 | 0 | 1 | 0 |
| Capim Dourado | Shopping Capim Dourado | 269 | 259 | 1 | 1 | 0 | 0 |
| Park Lagos | Park Lagos | 67 | **0** | 0 | 0 | 0 | 0 |
| Goiabeiras | Goiabeiras Shopping | 177 | 175 | 0 | 0 | 0 | 0 |
| Head Office Sá Cavalcante | Sá Cavalcante (holding) | 0 | 0 | 0 | 0 | 0 | 0 |
| **Total** | | **5.358** | **4.110** | **926** | **287** | **639** | **55** |

**Números gerais:**
- 687 devices têm anotação.
- Período das anotações: 17/12/2025 a 02/12/2026.
- Todas usam o schema `1.0.0`. Não há anotações de alarme (`alarmGroups`, schema 1.1.0).
- Os dados passam nas validações do GCDR: ids uuid válidos, texto até 255, importância de 1 a 5.
- Todos os 20 clientes têm `gcdrCustomerId` e `gcdrApiKey`. Em 11 deles o `gcdrCustomerId` é diferente do id no TB.
- O Head Office cobre 6 shoppings: Montserrat, Moxuara, Shopping da Ilha, Mestre Álvaro, Rio Poty e Metrópole. Ele não tem devices próprios; a migração dele é a dos contadores do welcome (RFC-0221).

## 3. Pré-requisitos

| # | Item | Dono | Situação |
|---|---|---|---|
| P1 | Endpoint `POST /api/v1/annotations/import` (contrato §4) | GCDR | Proposto; aguarda o OK do owner do GCDR |
| P2 | **Saneamento**: devices sem `gcdrDeviceId` (Ilha Plaza, Contagem, Park Lagos), `gcdrDeviceId` compartilhado e anotação duplicada (§5) | MyIO ops | A fazer |
| P3 | Lib: orquestrador com `source: 'gcdr'`, `AnnotationsTab` lendo e gravando no GCDR, `AnnotationIndicator` e `AlarmAnnotations` (RFC-0219, alterações na lib) | lib | A fazer |
| P4 | **Identidade de quem grava.** Com a `gcdrApiKey` do cliente, o GCDR não sabe qual usuário fez a ação. | GCDR + lib | **Decisão pendente**, ver §7 |
| P5 | Ajustes de widget por dashboard: `annotationsSource` (`tb`\|`gcdr`) e `gcdrAnnotationsBaseUrl` | lib/widget | A fazer |

## 4. Backfill (contrato proposto pelo GCDR)

`POST /api/v1/annotations/import`:
- Aceita só JWT de super-admin; chave de API de cliente é recusada.
- Fica atrás da flag `ANNOTATIONS_IMPORT_ENABLED`, desligada por padrão.
- `dryRun` vem ligado por padrão.
- Um cliente por requisição, com até 500 anotações.

**O que é preservado:**
- `createdAt`, `createdBy` e `version` originais;
- `acknowledged*`;
- responses com a data original;
- o histórico vira `events`, com timestamp e autor originais (`source: 'thingsboard'`);
- `archived` vira `finalized=true` com `finalized_reason='archived'`.

**Identificação e repetição:**
- O GCDR gera um id novo. O id do TB fica em `legacy_id`, que é a chave de idempotência.
- Uma reimportação **pula** o que já existe (`onConflict: skip`). Existe também o modo `update_if_newer`.

**Device:** é localizado pelo `gcdrDeviceId`. Se não houver, o GCDR tenta `devices.external_id = tbDeviceId`.

**Sem efeitos colaterais:** nenhuma notificação, menção ou webhook. Fica uma linha de auditoria por lote.

**Resposta:** contagens (importadas, puladas, conflitos, erros) e o resultado de cada item, com código de erro.

**Script de import (nosso):**
1. Lê o TB por cliente, como no levantamento.
2. Chama o import em `dryRun`.
3. Gera um relatório.
4. Com aprovação, chama de novo com `dryRun=false`.
5. Gera um CSV de conciliação `legacyId → id GCDR`.

**Já existentes:** o GCDR tem cerca de 3.600 anotações. 137 delas já têm `legacy_id`, vindas de um backfill antigo (abr–jul/2026).

**Ajuste do contrato, combinado com o GCDR:** quando o `gcdrDeviceId` vem preenchido, ele decide sozinho qual é o device. O GCDR só confere que o device existe e pertence ao cliente. O `tbDeviceId` é guardado em `meta.import` e não é comparado com o `external_id`. O fallback por `external_id` vale só quando não há `gcdrDeviceId`. A v1 traz apenas `skip` mais reimport incremental: ficam para depois o `update_if_newer` e as anotações de alarme (`alarmGroups`).

### Cruzamento das 926 anotações com o GCDR de produção (só leitura, 2026-12-08)

| Resultado | Anotações |
|---|---:|
| **Já importadas** (backfill antigo, mesmo device): serão puladas | 136 |
| Importáveis de primeira | ~733 |
| Device inexistente no GCDR: `Hidr. ADM (Campinas Shopping)`, gcdrDeviceId `644e970f…` | 2 |
| Sem gcdrDeviceId e sem device achado por `external_id` | 54 (só 1 das 55 acha) |
| Duplicada a decidir (Pipa / LOBO) | 1 |

- O fallback por `external_id` **quase não ajuda**: os devices sem `gcdrDeviceId` não estão cadastrados no GCDR com o id do TB. É preciso casá-los antes (§5); se não forem casados, ficam fora da v1.
- Uma das 137 anotações já importadas antes não está mais na nossa lista: ou saiu do TB, ou é de um cliente fora dos 20.
- Arquivo do GCDR com os ids: `C:\Users\ounic\AppData\Local\Temp\claude\5f7e7550a7381223\5b699c29-dbc2-4846-a888-f635e9c392c8\scratchpad\ann-cross.json`.

## 4.1 Usuários: cadastrar no GCDR antes de tudo

**Decisão do usuário em 2026-12-08:** toda pessoa que cria ou mexe em anotação precisa existir como usuário no GCDR. O ideal é **cadastrar todos antes**; quem estiver faltando é criado na hora.

**Levantamento no TB (só leitura):**
- **128 usuários** nos 20 clientes, com 128 e-mails distintos.
  - Principais domínios: sacavalcante 66, soulmalls 22, santosbrasil 5, shoppingparklagos 4, myio 4, gmail 4.
  - Mais usuários: Mestre Álvaro 13, Moxuara 11, Metrópole 11, Rio Poty 10, Campinas 10.
- **24 pessoas distintas** aparecem como autor, aprovador ou em histórico nas 926 anotações.
  - 15 delas são usuários de cliente.
  - 9 não são usuários de cliente: equipe MyIO (tenant) ou usuários já apagados.
  - Ninguém aparece com dois ids diferentes.
- Listas locais (não vão para o repositório porque têm e-mails):
  - `scratchpad/ann-migr/tb-customer-users.json`
  - `scratchpad/ann-migr/annotation-actors.json`

**Passos:**
1. **Pré-cadastro em lote no GCDR, por cliente.**
   - Fonte: os usuários de cliente no TB (e-mail, nome, tbUserId, cliente).
   - Guardar o vínculo com o TB: `external_id = tbUserId`, com `source: 'thingsboard'`.
   - Papel mínimo: ler e anotar nos devices do próprio cliente.
   - A equipe MyIO entra com o papel interno que já tem.
   - **Sem e-mail de convite nem notificação** na criação, a menos que o usuário decida o contrário.
2. **Pessoas das anotações que não existem mais no TB** (usuários apagados): ficam como snapshot só leitura (nome e e-mail) e não ganham conta.
3. **No import:** cada `createdBy`, autor de resposta e autor de histórico é ligado ao usuário GCDR pelo **e-mail**, ou pelo `tbUserId`. O snapshot original continua guardado junto.
4. **Depois da migração:** a troca "login do TB → token GCDR" identifica a pessoa pelo `tbUserId` ou pelo e-mail. Se o usuário **não existir**, é criado na hora (just-in-time) com o mesmo papel mínimo e o mesmo vínculo. Isso cobre quem for criado no TB mais tarde.
5. **Regra "só mexe nas suas":** passa a comparar o usuário GCDR, ou o e-mail como reserva. Assim cada autor continua dono das anotações antigas que criou.

### Resposta do GCDR em 2026-12-08 (desenho, nada executado)

**Cruzamento:**
- Dos 128 e-mails, **só 4 já existem no GCDR**; faltam **124**.
- O GCDR de produção tem hoje cerca de 30 usuários. Os 124 novos **quadruplicam** a base.

**O que existe e o que falta:**

| Item | Hoje | Falta |
|---|---|---|
| Cadastro em lote | Não existe; só `POST /users`, um por vez | Endpoint `POST /users/import` (dryRun, idempotente por e-mail) |
| Criar sem enviar e-mail | ✅ `POST /users` cria em silêncio, como UNVERIFIED e sem senha | Conferir se a ativação (`PATCH status`) envia e-mail |
| Vínculo com o usuário do TB | `external_links` (JSONB, sem unicidade) | Tabela `user_external_identities`, com único em (tenant, system, external_id) |
| Papel mínimo do usuário de cliente | Não existe | Papel novo `customer-annotator`. Para a holding: uma atribuição por cliente, ou subárvore (depende do gcdr#90) |
| Autoria no import | — | `created_by = {id GCDR, email, name, tbUserId, source}`. Quem não tem conta fica só como snapshot |
| Criação automática na troca de token | **A troca "login do TB → token GCDR" não existe** (adiada) | Criar a troca. Só criar conta para `CUSTOMER_USER`, nunca elevar papel, auditar |
| Regra "só mexe nas suas" | **Não existe no servidor** | Regra nova: userId GCDR, com e-mail como reserva |

🔴 **Alerta de segurança, que bloqueia abrir o GCDR para cliente:** a rota `/annotations` só restringe por cliente quando o acesso vem com **chave de API**. Com login (JWT), um usuário de cliente poderia, pelo que o GCDR leu no código, **ver anotações de outros clientes**. É o mesmo problema apontado no ED-1466 para as centrais. Isso precisa ser corrigido **antes** de qualquer usuário de cliente ter login.

**Ordem recomendada pelo GCDR:**
1. Isolamento por cliente com JWT em `/annotations`.
2. Papel novo e tabela de identidades externas.
3. Cadastro de usuários em lote, com dryRun.
4. Import das anotações, resolvendo os autores.
5. Regra de autoria no servidor.
6. Troca "login do TB → token GCDR" com criação automática.

Sem o passo 6, os 124 usuários existem mas não conseguem entrar. Isso não atrapalha o backfill, mas impede o uso.

**Situação em 2026-12-08:** os passos 1 a 5 foram implementados e mergeados na `desenv` do GCDR (gcdr#332 e gcdr#333). Eles **ainda não estão em produção**: faltam a migration 0167, o redeploy e o OK do owner. O passo 6, a troca "login do TB → token GCDR", continua adiado.

- `POST /api/v1/users/import`:
  - recebe `customerId`, `dryRun` (ligado por padrão) e `users[{email, firstName, lastName, externalId=tbUserId}]`, até 500 por chamada;
  - cria conta CUSTOMER sem senha e sem e-mail; conta que já existe não é alterada;
  - dá o papel `role:customer-annotator` com escopo do cliente.
- `POST /api/v1/annotations/import`:
  - segue o contrato do §4;
  - o autor é resolvido pelo vínculo com o TB e, se não houver, pelo e-mail;
  - a resposta traz `authorsResolved` e `authorsUnresolved`;
  - fica desligado até a flag `ANNOTATIONS_IMPORT_ENABLED` ser ligada.
- Os dois endpoints exigem JWT de super-admin; chave de API recebe 403.
- **Mudança no uso normal:**
  - um usuário com login fica restrito aos próprios clientes;
  - ele só edita ou arquiva o que escreveu (`403 ANNOTATION_NOT_AUTHOR`).
- **Ordem de uso:**
  1. `users/import` do cliente, primeiro em dryRun.
  2. `annotations/import` do mesmo cliente, também primeiro em dryRun.
  3. O primeiro lote real deve ser **pequeno**, e conferido antes de seguir, porque as gravações não têm teste automatizado contra banco.

## 5. Saneamento de dados (antes do backfill)

1. **Ilha Plaza:** **nenhum** dos 172 devices tem `gcdrDeviceId`; há 28 anotações.
   - Opção 1: popular o `gcdrDeviceId` dos devices (sync TB↔GCDR).
   - Opção 2: depender do fallback `external_id` do GCDR.
   - A Opção 1 é a preferida, porque o dashboard também usa o `gcdrDeviceId` para ler.
2. **Contagem:** só 23 de 298 devices têm `gcdrDeviceId`; há 9 anotações sem ele. **Park Lagos:** 0 de 67, sem anotações, mas fica sem badge depois da migração.
3. **Outros devices sem `gcdrDeviceId` com anotação:**

   | Cliente | Anotações |
   |---|---:|
   | Praia da Costa | 5 |
   | Metrópole | 4 |
   | Moxuara | 3 |
   | Melicidade | 2 |
   | Campinas | 2 |
   | West Plaza | 1 |
   | Rio Poty | 1 |

   A lista está no CSV de pendências.
4. **46 `gcdrDeviceId` compartilhados por 2 devices do TB.**
   - Por cliente: Capim Dourado 17, Praia da Costa 13, Moxuara 9, Campinas 4, outros 3.
   - Dois desses grupos têm anotação:
     - `HIDR. SCMOXUARA108BL1`, Moxuara, 3 anotações;
     - `3F SMCD0137A`, Capim Dourado, 1 anotação.
   - Para cada par é preciso decidir qual device é o verdadeiro e limpar o outro.
5. **Campinas, `Hidr. ADM (Campinas Shopping)`** (TB `b5fb5920-e062-11ef-9eb2-6f10bea6c4a8`): o `gcdrDeviceId` gravado no TB (`644e970f…`) **não existe no GCDR**, e o device tem 2 anotações. É preciso corrigir o atributo para o id certo do GCDR.
6. **Anotação duplicada entre devices:** 2 anotações idênticas estão em `Pipa (Melicidade)` e em `3F SCMT208D` (Metrópole, LOJA LOBO). O atributo foi copiado. Só uma pode ser importada; falta definir qual é a original.

## 6. Ondas de execução

Cada cliente passa pelas fases A → B → C da RFC-0219. O controle é o ajuste `annotationsSource` por dashboard; voltar atrás é trocar o ajuste.

| Onda | Clientes | Por quê |
|---|---|---|
| **0. Homolog** | Dashboard TABOÃO TESTE-HOMOLOG-DESENV, mais o GCDR com o import ligado só para esse cliente | Valida a lib, o import e o rollback sem afetar ninguém |
| **1. Piloto** | Campinas Shopping (46 anotações; o teste de hoje foi feito ali) | Volume médio e cliente acompanhado de perto |
| **2. Baixo volume** | Mogi, Capim Dourado, Taboão, Tecon Imbituba, Melicidade (BAS), Goiabeiras, Park Lagos, West Plaza, Macaé, Praia da Costa | Até 25 anotações cada |
| **3. Sá Cavalcante** | Montserrat, Moxuara, Shopping da Ilha, Mestre Álvaro, Rio Poty, Metrópole e, **no fim**, o Head Office (RFC-0221) | Maior volume (775 anotações); o Head Office depende dos 6 |
| **4. Pendentes de saneamento** | Ilha Plaza, Contagem | Só depois do §5 |

### Passo a passo por cliente

1. **Fase A, só leitura:**
   1. Rodar o backfill em `dryRun` e corrigir os erros.
   2. Rodar o backfill real.
   3. Ligar `annotationsSource='gcdr'`. O dashboard passa a ler do GCDR e volta para o TB se o GCDR falhar.
   4. Validar:
      - os badges e as contagens batem com o TB, usando o dump de hoje como referência;
      - o filtro "com anotação" retorna os mesmos devices;
      - uma anotação criada direto no GCDR aparece no painel.
2. **Corte, fase B, escrita:**
   1. Congelar a escrita no TB para esse cliente.
   2. Rodar um backfill incremental: com `skip`, entram só as anotações novas desde a fase A.
   3. Ligar as gravações no GCDR (criar, editar, aprovar, rejeitar, arquivar), com tratamento do erro 409.
3. **Fase C:** depois de N dias estáveis, remover a leitura do TB e o dataKey `log_annotations`. O atributo fica congelado como cópia de segurança por X dias.

## 7. Decisões pendentes do usuário

1. **Quem grava (P4).**
   - (a) A v1 grava com a `gcdrApiKey` e manda o `createdBy` informado pela tela. Equivale ao risco de hoje.
   - (b) Esperar a troca "login do TB → token do GCDR" (`/auth/tb-exchange`, a mesma necessidade do PR #152).
   - **Recomendo (b)**, porque resolve as duas frentes de uma vez. Se o prazo apertar, usar (a) só na fase A, que é só leitura.
   - Decidido em 2026-12-08: todo autor precisa ser um usuário do GCDR. Os usuários são cadastrados antes; quem faltar é criado na hora da troca de token (§4.1).
2. A anotação duplicada Pipa / LOBO: qual é a original?
3. Ilha Plaza e Contagem: popular o `gcdrDeviceId` ou depender do `external_id`?
4. Os prazos N e X da fase C.
5. O GCDR já tem cerca de 3.600 anotações. Depois da fase A, as criadas direto no GCDR também aparecem no dashboard. Confirmar que isso é o desejado: inclui as do tipo `system` e as de teste, como a "Teste MYIO".

## 8. Riscos

- **GCDR fora do ar:** sem anotações no dashboard. Mitigação: na fase A o dashboard volta a ler do TB; o orquestrador mantém um cache.
- **Device sem `gcdrDeviceId`:** a anotação some do painel. Mitigação: o saneamento do §5 e um contador desses casos no evento `myio:annotations-ready`.
- **Escrita no TB entre o backfill e o corte:** coberta pelo backfill incremental no corte.
- **Customer API key no navegador:** já é assim hoje para alarmes e metas; não piora.

## 9. Próximos passos

- [ ] GCDR: aprovação do owner e implementação do endpoint de import (P1)
- [x] GCDR: cruzamento das 926 anotações, só leitura (resultado no §4)
- [ ] GCDR: como fazer o cadastro de usuários em lote sem convite, qual o papel mínimo do usuário de cliente e se cria na hora (just-in-time) na troca de token (§4.1)
- [ ] Pré-cadastrar no GCDR os 128 usuários de cliente, com OK explícito antes de gravar em produção
- [ ] Usuário: decisões do §7
- [ ] Lib: implementar P3 e P5 (RFC-0219, alterações na lib) numa branch feat com PR para `desenv`
- [ ] Script de backfill (lê o TB e chama o import em dry-run e depois em modo real)
- [ ] Onda 0 em homolog
