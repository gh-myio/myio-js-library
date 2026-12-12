# Showcase — Main Dashboard Shopping v-5.4.0 (100% mock)

Roda o **controller e o template reais** da v-5.4.0
(`src/thingsboard/main-dashboard-shopping/v-5.4.0/`) fora do ThingsBoard, com **toda a rede
simulada em memória**: sem login, sem chaves, sem nenhuma API real.

> A showcase antiga (`showcase/main-view-shopping/`, porta 3339) usa login e APIs reais.
> Esta é independente dela e não precisa de `config.json`.

## Como abrir

Pré-requisito: a lib compilada em `dist/` (a página carrega `dist/myio-js-library.umd.js`).

```bash
npm run build                                           # na raiz do repositório
showcase/main-view-shopping-5.4.0/start-server.sh       # ou start-server.bat (Windows)
```

Abre `http://localhost:3340/showcase/main-view-shopping-5.4.0/index.html`.
Para parar: `stop-server.sh` / `stop-server.bat`.

Manualmente, a partir da raiz do repositório:

```bash
npx serve . -p 3340 -c showcase/main-view-shopping-5.4.0/serve.json
```

- **Porta 3340** (a showcase antiga usa 3339).
- O `-c …/serve.json` (`cleanUrls: false`) é obrigatório: como o nome da pasta tem pontos, sem
  ele o `serve` mostra a listagem do diretório em vez do `index.html`. Abra sempre a URL com
  `/index.html` no fim.
- Depois de alterar a lib, rode `npm run build` de novo e recarregue a página. Alterações no
  `controller.js`, `template.html` e `styles.css` só precisam de recarregar.

## Arquivos

| Arquivo | Papel |
|---------|-------|
| `index.html` | Página + cockpit (formulário de settings, console, cenários). Monta `self.ctx` e chama `onInit` / `onDataUpdated` / `onDestroy` do controller real. |
| `mock-server.js` | Camada de rede simulada. Carregada **antes** do controller e da lib. |
| `mocks/mock-data.js` | Gerador com semente fixa: devices, alarmes, chamados, anotações, usuários, atributos, séries. |
| `mocks/classification-tree.json` | Árvore de classificação (formato de `GET /entities/resolve`): 3 domínios × 3 colunas. |
| `mocks/settings.json` | Settings do widget: só hosts `*.mock.invalid` e chaves `mock-…`. |
| `serve.json` | Configuração do `serve` (ver acima). |

## O que é mockado

`mock-server.js` substitui `window.fetch`, `XMLHttpRequest` (inclui `$.ajax`), `sendBeacon`,
`WebSocket` e `EventSource`. Requisição ao próprio servidor estático passa; requisição a um host
mockado é respondida em memória (com latência simulada); **qualquer outro host é bloqueado** e
aparece no console do cockpit como `BLOQUEADO`. Como garantia extra, a página tem uma
Content-Security-Policy com `connect-src 'self'` — uma violação também vai para o console.

| Host fictício | Simula | Rotas |
|---------------|--------|-------|
| `tb.mock.invalid` | ThingsBoard | `/api/auth/user`, atributos `CUSTOMER` / `USER` / `DEVICE` (leitura e escrita), `deviceInfos`, timeseries de device |
| `gcdr.mock.invalid` | GCDR | `/entities/resolve`, `/devices` (paginado), `/customers/:id`, RBAC (`/users`, assignments, roles, policies — vazio) |
| `alarms.mock.invalid` | Alarms API | lista, `stats`, `trend`, `top-offenders`, `by-device`, `availability`, histórico, ações individuais e em lote (ack / silence / escalate / close) |
| `data.mock.invalid` | Data API | `/auth` (token falso), totais do customer por domínio, série por device (variam com o período) |
| `freshdesk.mock.invalid` | FreshDesk | busca, listagem, detalhe, criação, notas |
| `registry.npmjs.org` | versão publicada da lib | respondido em memória com a versão carregada (a requisição não sai) |

Escritas (atributos, ações de alarme, chamados) alteram só o estado em memória — recarregar a
página volta ao estado inicial. Rota de um host mockado sem handler dedicado devolve uma resposta
vazia bem-formada e gera um aviso no console do cockpit.

As imagens de device que a lib referencia num host real são trocadas por um ícone SVG local.

### Dados

Tudo fictício e determinístico: "Shopping Demonstração", 52 devices (49 classificados + 3 com
`deviceProfile` fora da árvore), 12 alarmes (um de conectividade, um de device que não está no
dashboard, um de regra de suporte interno), 4 chamados, 6 anotações. UUIDs inventados, e-mails
`@example.com`.

## Cockpit (painel à direita)

Sem interação, a página faz *Run* sozinha após uma contagem regressiva (`?countdown=0` pula).

| Controle | Efeito | Parâmetro de URL |
|----------|--------|------------------|
| Perfil | **SuperAdmin** (`showcase@myio.com.br` — e-mail fictício no domínio que o controller reconhece), **Admin do cliente**, **Usuário comum** com `restrict_view` (esconde as abas Água, Alarmes e Relatórios e o botão de chamados). Recarrega a página. | `profile=superadmin\|admin\|restricted` |
| Tema | Claro / escuro. Recarrega. Fica gravado em `localStorage` (`myio:theme`), como no dashboard. | `theme=light\|dark` |
| Devices fora da taxonomia | Inclui ou não os 3 devices sem coluna na árvore (indicador ⚠ do header, só para SuperAdmin). Recarrega. | `unknown=0\|1` |
| Latência | Atraso de cada resposta mockada (ms). Vale na hora. | `latency=250` |
| Falhar domínio | A Data API responde 503 para o domínio. Use *Carregar* no header para refazer a busca. | `fail=water` |
| Domínio lento | Soma 4 s às respostas do domínio. | `slow=energy` |
| Formulário de settings | Gerado do `settingsSchema.json` real, preenchido com `mocks/settings.json`. | — |
| Run / onDataUpdated / onDestroy | Ciclo de vida do widget. *Run* de novo destrói e recria. | — |
| Mobile | Abre a mesma página num iframe de 390 px. | `embed=mobile` |

A linha de status "mock" mostra quantas respostas foram simuladas e quantas requisições foram
bloqueadas. No console do navegador: `ShowcaseMockServer.stats`, `.state`, `.config`.

## Requisições externas

Só as mesmas CDNs que a showcase antiga já carrega (são `<script>` / `<link>`, não chamadas de API):

- `fonts.googleapis.com`, `fonts.gstatic.com` — fonte Nunito
- `code.jquery.com` — jQuery 3.7.1
- `cdn.jsdelivr.net` — Chart.js 4.4.7 e, carregados pela lib para o seletor de período,
  `moment`, `daterangepicker` e `jquery`

Sem internet o dashboard abre sem a fonte e sem o seletor de período.

## Limitações conhecidas

- **3 colunas por domínio.** O `styles.css` da v-5.4.0 tem grade fixa de 3 colunas + painel de
  informações; a árvore mock segue isso.
- **Modais de device / comparação / relatórios** não foram exercitados na validação desta
  showcase. Os que dependem de um SDK ou script externo (ex.: gráficos via charts SDK) têm o
  carregamento barrado pela CSP da página — o bloqueio aparece no console do cockpit.
- **Falha da Data API**: os cards do domínio ficam em `0,00` e o erro só aparece no console
  (comportamento atual do controller, sem aviso na tela).
- **RBAC do GCDR** devolve "sem papéis" para os perfis não-admin.
- **Largura estreita**: abaixo de ~1500 px o header corta os itens da direita (o componente de
  header não quebra linha).
- O estado é só em memória; nada é persistido além do tema e do `jwt_token` falso no
  `localStorage`.
