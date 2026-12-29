- Feature Name: `shopping_automation_tab`
- Start Date: 2026-12-28
- RFC PR: a abrir (`feat/rfc-0246-automation-tab` → `desenv`)
- GCDR: branch `feat/customer-automation` (a abrir, PR para a `desenv` do GCDR)
- Status: **Draft rev. 1 (2026-12-28)**. Componente, testes e showcase implementados. O painel real ainda
  **não foi aberto** com esta versão e **nenhum comando real foi enviado** a uma central. O lado GCDR
  (endpoint, permissões e auditoria) ainda não existe.

# RFC-0246: Aba "Automação" no dashboard shopping v-5.2.0

## Resumo

Uma aba **Automação** no MENU do dashboard shopping v-5.2.0. Ela só aparece quando o customer tem a
automação habilitada no GCDR e o usuário logado tem permissão para ver. Ao abrir, o conteúdo ocupa o lugar do
TELEMETRY com um painel compacto de cards: um card por fancoil, com estado de conexão, posição da chave
automático/manual e um botão de liga/desliga.

O painel é um componente da lib (`createAutomationPanel`), inspirado no MAIN_BAS e reaproveitando o contrato de
comando que o BAS já usa.

## Motivação

Shoppings com automação de fancoil hoje dependem do dashboard BAS, separado do dashboard de consumo. O pedido
é ter o acionamento dentro do dashboard do shopping, ligado por uma configuração por customer, sem montar um
dashboard novo para cada cliente.

Piloto: Shopping Taboão (12 fancoils).

## Desenho

### 1. Quem decide se a aba aparece

`MAIN_VIEW` chama `_initAutomation()` logo depois de `_initCustomer3D()` e publica:

```js
window.MyIOUtils.automation = { ready, enabled, canView, canOperate, reason, source, mount() }
```

e dispara `myio:automation-ready`. O MENU mostra o link dinâmico "Automação" quando
`ready && enabled && canView` (e o `restrict_view` do usuário não esconde `menu.automation`). É o mesmo padrão
do botão "3D" (RFC-0245).

| Campo | Origem |
|---|---|
| `enabled` | GCDR — ver seção 2 |
| `canView` | `MyIOAuthContext.can('customers.automation.read')` |
| `canOperate` | `MyIOAuthContext.can('customers.automation.operate')` |

As duas permissões são fail-closed: sem contexto de permissões resolvido, ficam `false`. Sem `canOperate` o
usuário vê os cards em modo somente leitura. `TENANT_ADMIN` e super admin MyIO têm tudo liberado pelo
`MyIOAuthContext`, como nas outras features.

### 2. Flag no GCDR (`fetchAutomationAvailability`)

1. `GET /customers/:customerId/automation?summary=true` → `{ enabled, updatedAt, version }`. Quando responde
   200, **ele decide**, inclusive com `enabled: false`.
2. Só se o endpoint responder **404** (ainda não publicado): `GET /customers/:id` e
   `metadata.automation.enabled === true`.
3. Qualquer outra resposta, erro ou rede fora do ar = desligado.

O passo 2 existe para a lib funcionar antes do deploy do GCDR. Depois que o endpoint estiver em produção em
todos os ambientes, o fallback pode ser removido.

### 3. De onde vêm os equipamentos

Do **ThingsBoard**, não do GCDR: no GCDR o profile `FANCOIL` hoje é o medidor de energia do fancoil, não o
atuador. O painel lista os devices do customer (`GET /api/customer/:id/deviceInfos?textSearch=FANCOIL`) e lê os
últimos valores numa única chamada (`POST /api/entitiesQuery/find`).

Entram só os devices no padrão de nome:

| Nome | Papel |
|---|---|
| `SW <PREFIXO>_FANCOIL_<NN>` | acionamento (slave e canal 0 têm o mesmo nome) — é o device comandado |
| `SW <PREFIXO>_FANCOIL_<NN>_AUTOMATICO` | entrada da chave automático/manual — só leitura |
| `SW <PREFIXO>_FANCOIL_<NN>_S2` | segundo canal de acionamento — **fora** desta versão |

`centralId` e `slaveId` vêm dos atributos do próprio device no ThingsBoard (o sync da central já grava).

Estado lido:

- `status` do device de acionamento: `on` / `off`. Ausente = "Estado desconhecido" (nunca presumido).
- `connectionStatus`: `online` / `offline` / `waiting`.
- `status` do device `_AUTOMATICO`: `detected` = Automático, `not_detected` = Manual. **Premissa a confirmar
  em campo** (ver Questões em aberto).

### 4. Comando

Direto na central, mesmo contrato do widget `acionamento-solenoide-com-on-off` e do `OnOffDeviceModal`:

```
POST https://<centralId>.y.myio.com.br/api/OnOff
{ "device": "SW <PREFIXO>_FANCOIL_<NN>", "status": "on" | "off", "relatedDevices": [] }
```

Fluxo no card: confirmação → envio → "aguardando a central confirmar" (leitura a cada 3 s) → estado novo. Se
a central recusar, o erro aparece no card e o estado não muda. Se aceitar e o estado não mudar em 30 s, o card
avisa que a confirmação não chegou. O painel nunca mostra como ligado algo que a central não confirmou.

`centralId` só é aceito se for um UUID, para não montar host arbitrário.

### 5. Auditoria

Depois de cada comando (com sucesso ou erro) o painel chama, sem bloquear a tela:

```
POST /customers/:customerId/automation/commands
{ commandId, centralId, slaveId, channel, target: "power", action, result, errorMessage?,
  requestedAt, deviceName?, tbDeviceId?, userEmail?, userId? }
```

`commandId` é um UUID gerado pelo painel (idempotência). `centralId` + `slaveId` identificam o alvo.

**`userEmail` / `userId` são dado informado, não identidade comprovada**: a chamada usa a chave de API do
customer, que não identifica o usuário. O GCDR grava a chave como ator real e o usuário declarado em campo
separado; quem tem a chave pode declarar qualquer e-mail.

Falha de auditoria (403, 404, rede) não aparece para o usuário e não desfaz o comando.

### 6. Encaixe no dashboard

- `MAIN_VIEW/template.html`: novo `<div data-content-state="automation_content">` com um container próprio.
  **Não** há `tb-dashboard-state`: não é preciso criar estado nem widget novo no dashboard do ThingsBoard de
  cada shopping. A MAIN monta o painel da lib no primeiro acesso à aba.
- `MENU`: link dinâmico `automation_content` (ícone 🎛️), domínio `automation`. A troca de conteúdo é sempre
  por show/hide dos containers; ao sair da aba o MENU devolve o container de destino.
- `MAIN_VIEW`: `myio:dashboard-state { tab: 'automation' }` não hidrata telemetria; `myio:update-date` é
  ignorado nessa aba. No HEADER, período e "Carregar" ficam desabilitados (regra já existente para domínio
  sem suporte).
- A aba não entra no deep link do hash: ela só existe depois da consulta assíncrona ao GCDR.

## Contrato GCDR (alinhado com a sessão do GCDR em 2026-12-28)

| Item | Contrato |
|---|---|
| Estado | `GET /customers/:id/automation?summary=true` — 200 sempre; sem linha = `enabled:false`. Chave de customer lê (`customers:read`). |
| Ligar/desligar a feature | `PATCH { enabled }` — só JWT com `customers.automation.manage` ou chave master. |
| Permissões | `customers.automation.read`, `.operate`, `.manage` — policies criadas por migration, sem papel por padrão. |
| Auditoria | `POST /customers/:id/automation/commands` — scope novo `automation:write`; replay do mesmo `commandId` → 200 `duplicate`. |
| Histórico | `GET /customers/:id/automation/commands?limit=&centralId=&slaveId=` (não usado pela lib nesta versão). |

Depois do merge no GCDR ainda é preciso, em produção: rodar a migration, redeploy, atribuir as policies aos
papéis e acrescentar o scope `automation:write` às chaves dos customers do piloto.

## Limites conhecidos

- **O bloqueio de quem aciona é de tela.** O comando vai direto do navegador para a central, sem cabeçalho de
  autenticação. O GCDR não está no caminho e não impede quem chamar a central por fora. Fechar isso exige
  autenticação na central ou um proxy; está fora desta RFC.
- Até o lado GCDR entrar em produção, não há registro de quem ligou ou desligou.
- A lista depende do padrão de nome. Device fora do padrão não aparece.
- Só fancoil. Iluminação (`SW <PREFIXO>_ILUMINACAO_<NN>`) segue o mesmo padrão de nome mas não entra aqui.

## Testes

`tests/components/automation-panel/automationPanel.test.ts` (15 testes): padrão de nome e agrupamento; flag
(endpoint vence, fallback só em 404, `true` estrito); auditoria nunca lança; URL da central só com UUID;
painel somente leitura por padrão; fluxo confirmar → enviar → auditar → confirmar estado; cancelamento; erro
de envio; escape de HTML; estados de erro e vazio.

Showcase: `showcase/automation-panel/index.html` (dados de exemplo, central simulada).

## Questões em aberto

1. **Posição da chave automático/manual.** `detected` = Automático é premissa. Confirmar num fancoil do
   Taboão antes de confiar no chip.
2. **Comando com a chave em Manual.** O painel avisa na confirmação, mas não bloqueia. Bloquear?
3. **Canal `_S2`** dos fancoils 14 e 15: o que ele aciona e se entra numa próxima versão.
4. **Iluminação** na mesma aba, como segundo grupo.
5. **Autenticação do comando na central** (ver Limites).
