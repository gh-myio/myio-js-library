# Auditoria de backlog da MYIO JS Library

Data de corte: **11/12/2026** · integração: `desenv @ c6a48c12` · release: v0.1.606 (tag e npm latest, 09/12/2026)

Painel navegável com os mesmos itens: `LIB-BACKLOG-AUDIT-2026-12-11.html` (nesta pasta).

## 1. Resumo executivo

A lib tem três frentes grandes abertas ao mesmo tempo: a migração dos widgets do Shopping para o controller único v-5.4.0 (em implementação, hoje só em worktree local), a migração das anotações do ThingsBoard para o GCDR (cliente pronto, consumidores não migrados) e o conjunto Settings do device (RFC-0243 integrada, wizard RFC-0244 em desenho).

O que mais trava entregas já integradas são permissões no GCDR: os escopos devices:write, tariffs:write, reports:write e bot:use nas chaves dos dashboards bloqueiam RFC-0243, Modo R$, Demand Panel v2 e o Bot.

Há um descompasso administrativo relevante: pelo menos 20 tickets seguem como novos com código já mergeado e publicado, e no sentido inverso o ED-983 está concluído sem a correção ter sido mergeada. A branch main não representa o release.

Segurança: há credenciais embutidas em código de widgets e componentes, e a API key do FreshDesk é usada direto do navegador. A retirada depende de um backend que ainda não tem dono definido.

**Números:** 90 entregas únicas; 73 ativas (exigem trabalho, decisão, validação ou publicação); 16 a confirmar; 1 ideias futuras.

| Estado | Entregas |
| --- | ---: |
| Decisão pendente | 16 |
| Bloqueada | 7 |
| Em revisão | 7 |
| Integrada, falta validar ou publicar | 9 |
| Em implementação | 4 |
| Parcial | 7 |
| Pronta para iniciar | 14 |
| Proposta | 9 |
| A confirmar | 16 |
| Ideia futura | 1 |

## 2. Data de corte e cobertura

Auditoria somente leitura do repositório myio-js-library em 11/12/2026, feita por três frentes: 143 RFCs de 0001 a 0199, 45 RFCs de 0200 a 0244 mais planos e runbooks, e git (9 worktrees, 40 branches locais, 21 remotas), 13 PRs abertos, 100 PRs mergeados e 154 tickets do projeto ED no Jira. Merge em desenv comprova integração; a publicação da lib é comprovada até a v0.1.606. O sync dos widgets no ThingsBoard e o deploy de flows nas centrais não deixam rastro no git, então nenhum item afirma produção para eles.

- **Repositório:** gh-myio/myio-js-library (único remote: origin)
- **Integração:** origin/desenv = desenv local = c6a48c12 (10/12/2026)
- **Release:** package.json 0.1.606 = tag v0.1.606 (fa0de6d5, 09/12) = npm latest; dist-tag homolog parada em 0.1.563-homolog.0
- **Branch main:** 53583609, parada desde 27/02/2026, 1.239 commits atrás de desenv; não é a referência real de release
- **Worktrees:** 9 registradas
- **Branches:** 40 locais, 21 remotas, 24 nomes fora de desenv
- **PRs:** 13 abertos (nenhum draft), 100 mergeados e 2 fechados consultados
- **RFCs:** 188 números com disposição (143 de 0001–0199 e 45 entradas de 0200–0244)
- **Jira:** 154 tickets da lib, dashboards e centrais, de 802 abertos no projeto ED; coleta ao vivo em 11/12 entre 13:40 e 13:55 (-03:00)

**Limites de cobertura**

- Produção não verificada: o sync manual dos widgets no ThingsBoard e o deploy de flows Node-RED não ficam no git.
- RFCs 0001–0149 foram conferidas por amostragem: "implementada" significa que o símbolo existe em src/ e tem consumidor, não que cada critério de aceite foi validado.
- As RFCs 0200+ tiveram leitura dirigida (fases, critérios de aceite, perguntas abertas, rollout), não integral.
- O universo Jira da lib foi montado por heurística de título e chaves citadas, porque o projeto ED não tem componente nem label que isole a lib. Só título, status, responsável e prioridade foram lidos; "encerrável" quer dizer "PR mergeado", não "aceite validado".
- O repositório não roda CI em PR; não há checks para consultar.
- Nada foi executado: sem build, sem testes, sem verificação em dashboard real. Toda conferência de código é estática.
- Backends (GCDR, Ingestion, alarms-backend, rule chains) ficaram fora; aparecem só como contraparte.
- A comparação de branches com desenv foi por símbolos-chave, não por diff completo. Linhas marcadas como parcial ou não verificado precisam de conferência antes de apagar qualquer branch.

A contagem de fontes (RFCs, branches, PRs, tickets) é diferente da contagem de entregas: várias fontes podem ser evidência da mesma entrega.

## 3. Quadro consolidado por grupo funcional

| Grupo | Objetivo | Itens | Estados | Impacto | Dependência ou decisão dominante | Próxima entrega |
| --- | --- | ---: | --- | --- | --- | --- |
| Dashboard Shopping v-5.4.0 | Um controller único e agnóstico, dirigido pela árvore do GCDR, com paridade com o v-5.2.0. | 7 | 1 decisão pendente · 1 em implementação · 4 pronta para iniciar · 1 proposta | Substitui 7 widgets e destrava a retirada do v-5.2.0. | Trabalho de S0–S5 só existe em disco local; catálogo de relatórios dirigido pela árvore ainda sem formato. | PR das fatias S0–S5 para desenv. |
| Dashboard Shopping v-5.2.0 | Manter a versão em produção e definir quando ela sai. | 5 | 3 decisão pendente · 1 integrada, falta validar ou publicar · 1 pronta para iniciar | É o que os clientes usam hoje. | Data e critério de retirada do v-5.2.0; tempo real por WebSocket ou polling. | Validar deep link e comparativo com período anterior. |
| Settings/Device | Cadastro do device editável no dashboard, com atualização na hora, histórico e criação por wizard. | 15 | 3 decisão pendente · 1 bloqueada · 2 em revisão · 1 integrada, falta validar ou publicar · 1 em implementação · 1 parcial · 1 pronta para iniciar · 2 proposta · 2 a confirmar · 1 ideia futura | Reduz cadastro manual e erros de LUC e etiqueta. | Escopo devices:write nas chaves GCDR; tickets duplicados de hoje e de 25/11; decisões de prefixo e papel de central do wizard. | Sync dos widgets e validação da RFC-0243 em dashboard real. |
| Anotações | Tirar as anotações do atributo log_annotations do ThingsBoard e passar para a API do GCDR. | 6 | 2 bloqueada · 1 integrada, falta validar ou publicar · 1 pronta para iniciar · 2 proposta | Elimina carga lenta no welcome do Head Office e unifica histórico. | Credencial de escrita: token GCDR por login ou API key do cliente. | Aprovar o plano de migração e sanear devices antes do backfill. |
| Auth/Permissões | Permissões e credenciais vindas do GCDR, sem segredo no navegador. | 8 | 3 decisão pendente · 1 em revisão · 2 parcial · 1 pronta para iniciar · 1 a confirmar | Segurança e pré-requisito de várias escritas no GCDR. | Onde fica o backend que guarda credenciais; troca login TB por token GCDR. | Aplicar o guard MyIOAuthContext nos widgets. |
| Metas | Metas de consumo e financeiras vindas do GCDR, com Modo R$. | 6 | 1 decisão pendente · 1 bloqueada · 1 integrada, falta validar ou publicar · 1 parcial · 1 pronta para iniciar · 1 proposta | Visão financeira para o cliente. | Escopo tariffs:write nas chaves e tarifas por faixa horária. | KPI Meta do Período e ajustes MET-3 a MET-8. |
| Relatórios/Export | Relatórios por granularidade, hub de relatórios e painel de demanda. | 7 | 1 bloqueada · 1 integrada, falta validar ou publicar · 1 parcial · 2 pronta para iniciar · 1 proposta · 1 a confirmar | Entrega direta ao cliente e ao financeiro. | Escopo reports:write; validações de QA pendentes. | AllReport com seletor Consolidado, Diário e Horário. |
| Head Office | Painel da holding com dados reais em todos os blocos. | 9 | 1 decisão pendente · 1 bloqueada · 1 em revisão · 1 integrada, falta validar ou publicar · 1 parcial · 4 a confirmar | Visão de portfólio para a diretoria do cliente. | Lista operacional ainda em mock; escopo do piloto do Command Center. | Decidir o PR #146 e liberar indicadores por customer. |
| Classificação de devices | Classificação por deviceProfile a partir do perfil no GCDR, sem regra fixa no código. | 4 | 1 decisão pendente · 1 bloqueada · 1 em revisão · 1 a confirmar | Corrige devices em grupo errado sem novo release. | RFC-0207 contradiz o código já integrado; troca do classificador de produção. | Mergear ou refazer a correção do PR #133. |
| Alarmes | Alarmes completos e notificações coerentes no dashboard. | 2 | 1 decisão pendente · 1 pronta para iniciar | Alarmes acima de 100 ficam fora do pré-carregamento. | Decidir se o Log de Notificações ainda será construído. | Paginar o pré-carregamento de alarmes. |
| Chamados/OS | Chamados FreshDesk no dashboard sem chave no navegador. | 2 | 1 integrada, falta validar ou publicar · 1 proposta | Segurança da integração. | Onde hospedar o proxy do FreshDesk. | Validar o fluxo em uso real. |
| Temperatura | Status e histórico de temperatura confiáveis. | 4 | 1 em revisão · 2 integrada, falta validar ou publicar · 1 pronta para iniciar | Evita falso offline e buracos de dado. | Limiar de offline do Head Office: 24 h fixo ou por perfil. | Corrigir delayMins e revisar o PR #142. |
| Água | Pacote de alterações do Taboão. | 1 | 1 parcial | Um cliente. | Itens restantes do pacote. | Fechar os tickets com código integrado. |
| BAS | Evoluir o MAIN_BAS: relatórios, agendamento, grupos e correções. | 4 | 1 em revisão · 1 pronta para iniciar · 2 a confirmar | Clientes BAS. | Backlog sem ordem definida. | Revisar os PRs #150 e #151. |
| Centrais/Node-RED | Centrais configuradas e migradas, com cadastro e runbooks em dia. | 5 | 2 em implementação · 3 a confirmar | Leitura em campo; afeta o dado de todos os painéis. | Runbooks sem registro de execução; junção de histórico no Ingestion. | Concluir a migração do Campinas. |
| Build/Release/Qualidade | Release rastreável e gates de qualidade que valem. | 4 | 2 decisão pendente · 1 proposta · 1 a confirmar | Confiança no que está publicado. | Papel da branch main; gate de bundle fora da realidade. | Decidir o gate de tamanho e registrar o sync dos widgets. |
| Showcase/Docs | Documentação coerente com o código. | 1 | 1 a confirmar | Evita planejar em cima de RFC desatualizada. | Cerca de 15 RFCs com código presente ainda como Draft ou Proposed. | Reconciliar a pauta de jan/2026 com o backlog. |

## 4. Backlog detalhado

### Dashboard Shopping v-5.4.0 (7)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-001 | Migração dos widgets Shopping para o controller único v-5.4.0: integrar S0–S5 (ED-1524) | Em implementação | Medium (Jira ED-1524) | alta — destrava a descontinuação do conjunto de 6 widgets v-5.2.0 e há trabalho ativo sem backup remoto. | Publicar a branch e abrir o PR para desenv; validar em dashboard real por injeção. |
| LIB-BKL-002 | v-5.4.0 S6 — paridade do menu (Reports Hub, logout, version checker, tema, restrict_view, deep links) | Decisão pendente | sem registro | media — relatórios são a principal lacuna funcional visível do menu. | Decidir o formato do catálogo de relatórios dirigido pela árvore e registrar no plano. |
| LIB-BKL-003 | v-5.4.0 S7 — paridade do header (domínios carregáveis, filtro de alarme, status de device, wizard de chamado, modo de valor) | Pronta para iniciar | sem registro | media — sem isso o header só carrega dois domínios. | Implementar loadableDomains a partir da árvore com teste de componente. |
| LIB-BKL-004 | v-5.4.0 S8 — paridade do grid de cards (campos por perfil, filtros rápidos, roteamento de ações, badges) | Pronta para iniciar | sem registro | media — é a maior superfície de uso diário do painel. | Implementar o construtor de entidade do card dirigido por perfil com testes. |
| LIB-BKL-005 | v-5.4.0 S11 — modais SuperAdmin fora do controller e save do perfil de classificação | Pronta para iniciar | sem registro | media — o botão de salvar perfil falha para o usuário no v-5.4.0. | Portar o save via /entities/bulk-replace do MAIN_VIEW v-5.2.0 para o v-5.4.0. |
| LIB-BKL-006 | v-5.4.0 S9/S10 — paridade do painel de informações e do footer | Pronta para iniciar | sem registro | baixa — complementa S8; sem dependência externa. | Implementar o filtro de grupo (myio:group-filter-changed) no componente de info. |
| LIB-BKL-007 | v-5.4.0 — portar features pós-paridade (modo R$, settings ao vivo, validação de contrato, poços, OS/incidentes, sync GCDR) | Proposta | sem registro | baixa — depende da paridade básica. | Ordenar os ports quando S10 fechar. |

#### LIB-BKL-001 — Migração dos widgets Shopping para o controller único v-5.4.0: integrar S0–S5 (ED-1524)

- **Estado:** Em implementação · **Natureza:** migracao · **Evidência:** alta (Branch com 2 commits de hoje e ticket criado hoje; nada publicado.)
- **Camadas:** Componente da lib · Publicação e rollout · Showcase e docs · Widget Shopping v-5.4.0
- **Responsável:** Rodrigo Lago (assignee ED-1524)
- **Resultado esperado:** Controller v-5.4.0 com paridade funcional do v-5.2.0 (alarmes, auth context, header, notificações, grid) via componentes da lib + showcase main-view-shopping-5.4.0.
- **O que já existe:** Branch feat/v540-widget-migration na worktree myio-js-library-wt-v540-migration: 2 commits locais (S0–S4 com spinner de valor, e S5 tela de alarmes), cerca de 30 arquivos e testes em tests/components/shopping-v540. Em 11/12 havia 22 arquivos alterados sem commit (S6 em andamento por agente).
- **O que falta:** Push da branch e PR para desenv; validação em dashboard real (o plano registra que só rodou com fakes em jsdom); release e sync do widget no ThingsBoard.
- **Dependências:** Componentes de alarme/auth da lib; RFC-0201/0214; ED-1010.
- **Divergência entre fontes:** O plano de migração na worktree diz que S0–S5 estão sem commit; o git mostra 2 commits locais, sem upstream e sem PR.
- **Prioridade:** oficial Medium (Jira ED-1524); sugerida alta — destrava a descontinuação do conjunto de 6 widgets v-5.2.0 e há trabalho ativo sem backup remoto.
- **Próximo passo verificável:** Publicar a branch e abrir o PR para desenv; validar em dashboard real por injeção.
- **Evidências:**
  - jira [ED-1524](https://myio.atlassian.net/browse/ED-1524) — Itens Novos, criado em 11/12
  - worktree `C:/Projetos/GitHub/myio/myio-js-library-wt-v540-migration (feat/v540-widget-migration@d6559632)` — 2 commits à frente de desenv, árvore limpa, agente ativo
  - branch `rfc-201@436c0a8e, feature-0201@30de11f5` — tentativa anterior (abr/2026) da RFC-0201, não integrada
  - branch `fix/rfc-0211-grid@15cedba5` — fix local de jun/2026 no mesmo controller, não integrado
  - jira [ED-1010](https://myio.atlassian.net/browse/ED-1010) — anotações GCDR-first no v-5.4.0, Itens Novos
  - worktree `myio-js-library-wt-v540-migration/docs/plans/v540-widget-migration-plan.md §6` — S0–S5 'done', 'nothing committed', trabalho parado na fronteira S5/S6 em 2026-12-11
  - rfc `RFC-0201 §Phased Migration Plan; RFC-0209 Phasing 1–2; RFC-0214` — RFCs de origem

#### LIB-BKL-002 — v-5.4.0 S6 — paridade do menu (Reports Hub, logout, version checker, tema, restrict_view, deep links)

- **Estado:** Decisão pendente · **Natureza:** funcionalidade · **Evidência:** alta
- **Camadas:** Componente da lib · Widget Shopping v-5.4.0
- **Responsável:** a definir
- **Resultado esperado:** Menu do v-5.4.0 com as mesmas entradas do MENU v-5.2.0, com catálogo de relatórios derivado da árvore GCDR.
- **O que já existe:** createMenuShoppingComponent com abas da árvore, nome do shopping e hub de configurações; aba Alarmes condicionada (S5, worktree).
- **O que falta:** Forma agnóstica do catálogo de relatórios (createDashboardReportsHubContext usa as 13 chaves fixas de enabledReportItems); logout, version checker, toggle de tema, demais chaves de restrict_view e deep links por hash.
- **Dependências:** B-001; decisão do catálogo de relatórios.
- **Prioridade:** oficial sem registro; sugerida media — relatórios são a principal lacuna funcional visível do menu.
- **Próximo passo verificável:** Decidir o formato do catálogo de relatórios dirigido pela árvore e registrar no plano.
- **Evidências:**
  - worktree `v540-widget-migration-plan.md §5 S6, §9 pergunta 5` — not started; decisão do catálogo pendente
  - rfc `RFC-0210 Phase D; RFC-0239 §11` — catálogo tree-driven; 'Reports hub in v-5.4.0' como follow-up

#### LIB-BKL-003 — v-5.4.0 S7 — paridade do header (domínios carregáveis, filtro de alarme, status de device, wizard de chamado, modo de valor)

- **Estado:** Pronta para iniciar · **Natureza:** funcionalidade · **Evidência:** alta
- **Camadas:** Componente da lib · Widget Shopping v-5.4.0
- **Responsável:** a definir
- **Resultado esperado:** Header do v-5.4.0 com o comportamento do HEADER v-5.2.0 para qualquer domínio da árvore.
- **O que já existe:** createHeaderShoppingComponent com botões e badges de alarmes, chamados e anotações; tooltips extraídos para a lib em S4 (worktree).
- **O que falta:** loadableDomains vindo da árvore (hoje dois códigos fixos), evento myio:alarm-filter-change na aba de alarmes, filtro de status, wizard de novo chamado, toggle de isInternalSupportRule e o switch kWh/m³ ↔ R$.
- **Dependências:** B-001; o switch de modo de valor depende do port do RFC-0241 (B-007).
- **Prioridade:** oficial sem registro; sugerida media — sem isso o header só carrega dois domínios.
- **Próximo passo verificável:** Implementar loadableDomains a partir da árvore com teste de componente.
- **Evidências:**
  - worktree `v540-widget-migration-plan.md §3 G11, §5 S7, §9 pergunta 2` — not started
  - rfc `RFC-0214 §Unresolved 1` — mecânica do filtro de alarmes nos grids dinâmicos

#### LIB-BKL-004 — v-5.4.0 S8 — paridade do grid de cards (campos por perfil, filtros rápidos, roteamento de ações, badges)

- **Estado:** Pronta para iniciar · **Natureza:** funcionalidade · **Evidência:** alta
- **Camadas:** Componente da lib · Widget Shopping v-5.4.0
- **Responsável:** a definir
- **Resultado esperado:** TelemetryGridShopping com o que o TELEMETRY v-5.2.0 entrega: entidade do card por perfil, filtros rápidos/faixa/estatísticas, ações por perfil, badges de incidente, OS e anotação, filtro de grupo e período na exportação.
- **O que já existe:** Busca, ordenação, checklist, exportação, badges de alarme e chamado, ações genéricas (RFC-0211); refresh de badge de alarme por evento (S1, worktree).
- **O que falta:** Tudo do slice S8; validação em browser dos parâmetros de openDashboardPopup* (pendência do RFC-0211).
- **Dependências:** B-001.
- **Prioridade:** oficial sem registro; sugerida media — é a maior superfície de uso diário do painel.
- **Próximo passo verificável:** Implementar o construtor de entidade do card dirigido por perfil com testes.
- **Evidências:**
  - worktree `v540-widget-migration-plan.md §3 G12, §5 S8` — not started
  - rfc `RFC-0211 §Drawbacks e §Unresolved 2` — chrome das colunas e shapes dos popups não verificados

#### LIB-BKL-005 — v-5.4.0 S11 — modais SuperAdmin fora do controller e save do perfil de classificação

- **Estado:** Pronta para iniciar · **Natureza:** divida-tecnica · **Evidência:** alta
- **Camadas:** Componente da lib · Widget Shopping v-5.4.0
- **Responsável:** a definir
- **Resultado esperado:** Os 3 modais (integração, dashboard padrão, config do cliente) em src/components/settings-hub e 'Salvar perfil' funcional no v-5.4.0.
- **O que já existe:** Modais inline (~1.150 linhas) no controller v-5.4.0; openSettingsHubModal na lib; no v-5.2.0 o save do perfil grava no GCDR.
- **O que falta:** Extração dos modais com contexto TB injetado; definição de saveDeviceClassificationProfile no v-5.4.0 (hoje só a mensagem de erro em controller.js:434).
- **Dependências:** B-001.
- **Prioridade:** oficial sem registro; sugerida media — o botão de salvar perfil falha para o usuário no v-5.4.0.
- **Próximo passo verificável:** Portar o save via /entities/bulk-replace do MAIN_VIEW v-5.2.0 para o v-5.4.0.
- **Evidências:**
  - worktree `v540-widget-migration-plan.md §3 G15, §5 S11` — not started
  - code `src/thingsboard/main-dashboard-shopping/v-5.4.0/controller.js:434` — 'Persistência do perfil indisponível…' sem implementação
  - doc `docs/rfcs/RFC-AUDIT-nao-implementados.md §2.1 D-1` — mesmo achado em 2026-07-24

#### LIB-BKL-006 — v-5.4.0 S9/S10 — paridade do painel de informações e do footer

- **Estado:** Pronta para iniciar · **Natureza:** funcionalidade · **Evidência:** alta
- **Camadas:** Componente da lib · Widget Shopping v-5.4.0
- **Responsável:** a definir
- **Resultado esperado:** Info com filtro de grupo, tooltips com lista de devices, arrastar para o footer, banner de filtro de alarme e base do percentual residual; footer com formatação por unidade, drop de grupo e de id, setas de rolagem e comparação de temperatura.
- **O que já existe:** Cards + pizza + modal no info; chips, totais, alertas e comparação via openDashboardPopupEnergy no footer; tema e limpeza de seleção corrigidos em S0 (worktree).
- **O que falta:** Slices S9 e S10 inteiros.
- **Dependências:** B-001.
- **Prioridade:** oficial sem registro; sugerida baixa — complementa S8; sem dependência externa.
- **Próximo passo verificável:** Implementar o filtro de grupo (myio:group-filter-changed) no componente de info.
- **Evidências:**
  - worktree `v540-widget-migration-plan.md §3 G13–G14, §5 S9–S10` — not started

#### LIB-BKL-007 — v-5.4.0 — portar features pós-paridade (modo R$, settings ao vivo, validação de contrato, poços, OS/incidentes, sync GCDR)

- **Estado:** Proposta · **Natureza:** funcionalidade · **Evidência:** alta
- **Camadas:** Widget Shopping v-5.4.0 · Componente da lib
- **Responsável:** a definir
- **Resultado esperado:** v-5.4.0 com as features que hoje só existem no v-5.2.0 e que os próprios RFCs adiaram.
- **O que já existe:** Implementações no v-5.2.0 (RFC-0241, RFC-0243, RFC-0107, ED-1354, RFC-0195).
- **O que falta:** Port de cada uma para o controller único, depois de S6–S10; cadastro de device (RFC-0240/0244) está explicitamente fora.
- **Dependências:** B-002 a B-005.
- **Prioridade:** oficial sem registro; sugerida baixa — depende da paridade básica.
- **Próximo passo verificável:** Ordenar os ports quando S10 fechar.
- **Evidências:**
  - worktree `v540-widget-migration-plan.md §3 G16–G17, §7` — follow-ups e fora de escopo
  - rfc `RFC-0241 Q12; RFC-0243 Q5; RFC-0244 Scope` — v-5.4.0 adiado para depois do RFC-0201

### Dashboard Shopping v-5.2.0 (5)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-008 | MYIO Bot no Shopping v-5.2.0 (Fase S) com piloto SuperAdmin | Decisão pendente | Medium (Jira) | media — lib pronta, falta o host. | Responder D-1 a D-5 do action plan. |
| LIB-BKL-009 | Comparativo com o período anterior nos cards e totais (C-1 a C-4) | Pronta para iniciar | Medium (C-1..C-3) / Low (C-4) | media | Iniciar por C-1 (lib pura, testável). |
| LIB-BKL-010 | Decidir tempo real: WebSocket ou manter polling | Decisão pendente | sem registro | baixa — polling atende hoje; registrar a decisão evita retrabalho. | Levar a pergunta ao responsável de arquitetura e marcar as RFCs como adiadas ou aprovadas. |
| LIB-BKL-011 | Definir a retirada do v-5.2.0 e a migração dos clientes para o v-5.4.0 | Decisão pendente | sem registro | baixa — só destrava depois da paridade. | Decisão de produto sobre o critério de corte do v-5.2.0. |
| LIB-BKL-012 | Deep link por hash (aba do MENU e settings do device) — validação | Integrada, falta validar ou publicar | Medium (Jira) | baixa | Executar as 3 validações. |

#### LIB-BKL-008 — MYIO Bot no Shopping v-5.2.0 (Fase S) com piloto SuperAdmin

- **Estado:** Decisão pendente · **Natureza:** integracao · **Evidência:** alta
- **Camadas:** Contraparte GCDR · Componente da lib · Publicação e rollout · Widget Shopping v-5.2.0
- **Responsável:** Rodrigo Lago
- **Resultado esperado:** Pill do bot montada pelo MAIN_VIEW atrás de enableMyIOBot (default false), invisível para shopping sem entitlement.
- **O que já existe:** Cliente e widget na lib com acesso via GCDR (PR #176, #181); showcase/myio-bot. PRs #176 (SDK + widget embutível) e #181 (acesso via GCDR) em desenv.
- **O que falta:** Aprovação do action plan e decisões D-1 a D-5; settings e _mountMyIOBot no MAIN_VIEW; pré-requisitos G-1 a G-6 no GCDR (ALLOWED_ORIGINS, entitlement, canal, escopo bot:use); validação no TB real da derivação da URL do bundle. Contraparte GCDR e habilitação nos dashboards — não verificado.
- **Dependências:** Decisão de credencial (API key do cliente vs JWT da pessoa); operação GCDR. GCDR RFC-0092.
- **Divergência entre fontes:** O plano listava a Fase L como pré-requisito a fazer; o PR #181 (2026-12-07) já entregou o acesso via GCDR. Conferir se cobre L-1 a L-10 (o teste widget.access.test.ts tem 1 falha na linha de base registrada pelo plano v-5.4.0).
- **Prioridade:** oficial Medium (Jira); sugerida media — lib pronta, falta o host.
- **Próximo passo verificável:** Responder D-1 a D-5 do action plan.
- **Evidências:**
  - rfc `RFC-0242 Action Plan §2, §4, §6` — 'aguardando aprovação' (2026-11-25)
  - pr [#176, #181](https://github.com/gh-myio/myio-js-library/pull/176) — lib
  - code `src/thingsboard/` — enableMyIOBot ausente
  - jira [ED-1403](https://myio.atlassian.net/browse/ED-1403) — Itens Novos
  - pr [#176](https://github.com/gh-myio/myio-js-library/pull/176) — merged 25/11
  - pr [#181](https://github.com/gh-myio/myio-js-library/pull/181) — merged 08/12

#### LIB-BKL-009 — Comparativo com o período anterior nos cards e totais (C-1 a C-4)

- **Estado:** Pronta para iniciar · **Natureza:** funcionalidade · **Evidência:** media (Tickets detalhados em 4 fatias; zero código localizado.)
- **Camadas:** Componente da lib · Widget Shopping v-5.2.0 · Contraparte Ingestion
- **Responsável:** Victor Hugo da Silva
- **Resultado esperado:** Helpers resolveComparisonPeriod/computeComparison, chip no card v5, busca do período anterior no /summary e comparativo em totais.
- **O que já existe:** Nada em desenv (símbolos ausentes).
- **O que falta:** As quatro fatias.
- **Dependências:** Endpoint /summary do Ingestion por período.
- **Prioridade:** oficial Medium (C-1..C-3) / Low (C-4); sugerida media
- **Próximo passo verificável:** Iniciar por C-1 (lib pura, testável).
- **Evidências:**
  - jira [ED-1420](https://myio.atlassian.net/browse/ED-1420) — C-1
  - jira [ED-1421](https://myio.atlassian.net/browse/ED-1421) — C-2
  - jira [ED-1422](https://myio.atlassian.net/browse/ED-1422) — C-3
  - jira [ED-1423](https://myio.atlassian.net/browse/ED-1423) — C-4, Low

#### LIB-BKL-010 — Decidir tempo real: WebSocket ou manter polling

- **Estado:** Decisão pendente · **Natureza:** funcionalidade · **Evidência:** media
- **Camadas:** Widget Shopping v-5.2.0 · Head Office · Contraparte GCDR
- **Responsável:** a definir
- **Resultado esperado:** Decisão registrada sobre migrar telemetria/alarmes para push (WebSocket) ou encerrar os estudos.
- **O que já existe:** Estudo RFC-0093 (WebSocket Migration Study) marcado "Ready for Implementation"; modo real-time só no simulador HO legado (src/thingsboard/MYIO-SIM/v5.2.0/EQUIPMENTS/controller.js). Alarmes atualizam por timer.
- **O que falta:** Nenhum uso de WebSocket em widgets de produção; Fase E da RFC-0175 e perguntas de RFC-0152/0158/0177 seguem sem resposta.
- **Prioridade:** oficial sem registro; sugerida baixa — polling atende hoje; registrar a decisão evita retrabalho.
- **Próximo passo verificável:** Levar a pergunta ao responsável de arquitetura e marcar as RFCs como adiadas ou aprovadas.
- **Evidências:**
  - rfc `RFC-0093-WebSocket-Migration-Study.md` — 9 checkboxes abertos
  - rfc `RFC-0175 Phase E; RFC-0177 Open Question #2; RFC-0152 Open Questions #3`

#### LIB-BKL-011 — Definir a retirada do v-5.2.0 e a migração dos clientes para o v-5.4.0

- **Estado:** Decisão pendente · **Natureza:** descontinuacao-legado · **Evidência:** media (Só há perguntas abertas no RFC-0201; nenhum plano de corte.)
- **Camadas:** Widget Shopping v-5.2.0 · Widget Shopping v-5.4.0 · Publicação e rollout
- **Responsável:** a definir
- **Resultado esperado:** Data de entrada do v-5.2.0 em manutenção, inventário de integrações que usam window.* e roteiro de migração por cliente.
- **O que já existe:** v-5.2.0 em produção em 20 dashboards (contagem do plano de anotações); v-5.4.0 em desenvolvimento.
- **O que falta:** Decisão de sunset, auditoria de escrita em globais, nota de migração de settings (chaves divergentes do RFC-0210).
- **Dependências:** Paridade B-002 a B-005.
- **Prioridade:** oficial sem registro; sugerida baixa — só destrava depois da paridade.
- **Próximo passo verificável:** Decisão de produto sobre o critério de corte do v-5.2.0.
- **Evidências:**
  - rfc `RFC-0201 §Unresolved Questions 1–2` — sunset e integrações customizadas
  - rfc `RFC-0210 §Drawbacks` — settings não copiam 1:1

#### LIB-BKL-012 — Deep link por hash (aba do MENU e settings do device) — validação

- **Estado:** Integrada, falta validar ou publicar · **Natureza:** funcionalidade · **Evidência:** alta (PR mergeado e subtarefas de QA criadas no mesmo dia.)
- **Camadas:** Widget Shopping v-5.2.0 · Publicação e rollout
- **Responsável:** Rodrigo Lago / Letícia Camargo (QA)
- **Resultado esperado:** URL reabre a aba e a Settings do device; hash inválido/sem permissão tratado.
- **O que já existe:** PR #174 mergeado em 08/12.
- **O que falta:** QA ED-1473..1475 e sync do widget no ThingsBoard.
- **Prioridade:** oficial Medium (Jira); sugerida baixa
- **Próximo passo verificável:** Executar as 3 validações.
- **Evidências:**
  - jira [ED-1400](https://myio.atlassian.net/browse/ED-1400) — Itens Novos
  - pr [#174](https://github.com/gh-myio/myio-js-library/pull/174) — merged 08/12
  - jira [ED-1473](https://myio.atlassian.net/browse/ED-1473) — QA 1/3
  - jira [ED-1474](https://myio.atlassian.net/browse/ED-1474) — QA 2/3
  - jira [ED-1475](https://myio.atlassian.net/browse/ED-1475) — QA 3/3

### Settings/Device (15)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-013 | Wizard de device — Slice A: concluir namePrefix, centralRole, shopping piloto e gates Q-11/Q-14 | Em implementação | sem registro | alta — é pré-requisito de dados para tudo que vem depois. | Decidir os papéis das 2 centrais mistas e atualizar a rev. 3 da RFC-0244 (hoje modificada e sem commit). |
| LIB-BKL-014 | Settings — troca de etiqueta confirmada e registrada como anotação Sistema no GCDR | Em revisão | Medium (Jira) | alta — PR pequeno que corrige defeito visível de entrega recente. | Revisar e mergear o #191. |
| LIB-BKL-015 | RFC-0229 — migrar Customer Server Scope (TB) para GCDR customer-config | Em revisão | Medium (Jira) | alta — quanto mais espera, maior o conflito com MAIN_VIEW/TELEMETRY. | Decidir: rebase + review do #122 ou fatiar. |
| LIB-BKL-016 | Deep scan de contaminação entre customers no GCDR (Raio X fase 4) | Proposta | sem registro | media — a contaminação já ocorreu uma vez e afeta alarmes indexados por gcdrDeviceId. | Confirmar se a causa raiz foi corrigida no sync v2.0.0; se sim, rebaixar para ideia futura. |
| LIB-BKL-017 | Inventory Panel v2: decisões de calibração D1–D4 e backfill de lifecycleStatus | Decisão pendente | sem registro | media — 1.674 devices aparecem como 'Crítico' em parte por regra ainda não calibrada. | Decidir D1 e D2 e registrar no RFC. |
| LIB-BKL-018 | Fluxo legado de device manual (RFC-0240): fechar perguntas operacionais | A confirmar | sem registro | media — o risco de Run All remover devices manuais é operacional e atual. | Registrar no runbook do Pre-Setup a regra de reimportar do GCDR antes de qualquer Run All. |
| LIB-BKL-019 | Wizard de device — Slice B: UI, rascunhos, revisão com plano congelado e provisionador simulado | Pronta para iniciar | sem registro | media — pode andar em paralelo ao Slice A. | Criar os tickets por slice e a branch feat do RFC. |
| LIB-BKL-020 | Wizard de device — Slice C: escrita real em shopping interno piloto | Bloqueada | sem registro | media — depende dos slices anteriores. | Fechar Q-11 e Q-14. |
| LIB-BKL-021 | RFC-0243 — Settings do device atualiza o dashboard na hora (fatias A, A2, B, C, O-11) | Integrada, falta validar ou publicar | Medium (Jira ED-1453/ED-1462) | media — código integrado; falta fechar o ciclo administrativo e validar. | Mover ED-1453/ED-1462 para revisão/QA e confirmar o sync dos widgets. |
| LIB-BKL-022 | Settings — campos alterados (de/para), registro de diff no GCDR e aba Linha do Tempo | Decisão pendente | Medium (Jira, todos) | media — definir o conjunto canônico de tickets evita trabalho duplicado. | Decidir quais tickets valem (ver decisions). |
| LIB-BKL-023 | Fase FIX do Check & Fix (gravar a correção no ThingsBoard) | Ideia futura | sem registro | baixa — sem compromisso; reavaliar junto com a retirada de deviceType. | Decidir se a fase FIX ainda faz sentido e com quais atributos. |
| LIB-BKL-024 | Limpeza dos atributos legados de limites de potência por device | A confirmar | sem registro | baixa — sem sinal de problema em uso. | Consultar um device antigo no TB para ver se ainda há atributos legados. |
| LIB-BKL-025 | Wizard de device — Slice D: desfazer lote, coordenação por central, credenciais no backend e liberação a clientes | Proposta | sem registro | baixa — depois do piloto. | Reavaliar após o piloto do Slice C. |
| LIB-BKL-026 | Utilitários de código (RFC-0206): API mint*, endpoint /customers/exists e verificação de device no GCDR | Parcial | sem registro | baixa — RFC-0244 definiu nomes por namePrefix e não depende disto. | Confirmar se o gcdr-frontend e o presetup ainda precisam da API mint*. |
| LIB-BKL-027 | Tickets de Pre-Setup após a descontinuação do widget Pre-Setup-Constructor | Decisão pendente | High (ED-971) | baixa | Triagem dos 4 tickets. |

#### LIB-BKL-013 — Wizard de device — Slice A: concluir namePrefix, centralRole, shopping piloto e gates Q-11/Q-14

- **Estado:** Em implementação · **Natureza:** operacao · **Evidência:** media
- **Camadas:** Contraparte GCDR · Publicação e rollout
- **Responsável:** Rodrigo Lago (fonte: RFC, decisões pendentes atribuídas a ele)
- **Resultado esperado:** Metadados no GCDR suficientes para o wizard nomear devices e rotear para a central certa.
- **O que já existe:** namePrefix gravado para os 15 customers (os 4 que faltavam foram gravados depois da rev. 3 da RFC, conforme a sessão de 11/12); contrato da árvore e lookups confirmados (Q-15 fechada).
- **O que falta:** Gravar centralRole (2 centrais mistas a decidir); verificar o shopping candidato a piloto; tipo de asset LUC (Q-11) e faixas de endereço Modbus (Q-14); atualizar a RFC, que ainda lista 4 prefixos como pendentes e não descreve a regra de prefixo vazio.
- **Dependências:** Decisões do Rodrigo; Q-11 e Q-14 são gates do Slice C.
- **Divergência entre fontes:** A RFC-0244 rev. 3 no working tree lista 4 prefixos pendentes; os 15 já foram gravados no GCDR. A gravação dos 4 últimos vem de relato de sessão, sem fonte persistente conferida.
- **Prioridade:** oficial sem registro; sugerida alta — é pré-requisito de dados para tudo que vem depois.
- **Próximo passo verificável:** Decidir os papéis das 2 centrais mistas e atualizar a rev. 3 da RFC-0244 (hoje modificada e sem commit).
- **Evidências:**
  - rfc `RFC-0244 §Slice A — status (rev. 3)` — 'Still open in Slice A'

#### LIB-BKL-014 — Settings — troca de etiqueta confirmada e registrada como anotação Sistema no GCDR

- **Estado:** Em revisão · **Natureza:** funcionalidade · **Evidência:** alta (Entrega principal mergeada; correção pós-teste em PR aberto.)
- **Camadas:** Componente da lib · Contraparte GCDR · Publicação e rollout
- **Responsável:** Victor Hugo da Silva
- **Resultado esperado:** Diálogo de confirmação ao trocar etiqueta, registro no GCDR (anotação Sistema) e exibição somente leitura na AnnotationsTab.
- **O que já existe:** PR #177 (ED-1412) e #178 (ED-1413) mergeados.
- **O que falta:** PR #191: diálogo aparece por baixo do overlay da Settings e falta aviso quando o GCDR nega a anotação Sistema (achado no teste em Mestre Álvaro).
- **Dependências:** Permissão/scopes de anotações no GCDR (ED-1471).
- **Divergência entre fontes:** ED-1343 (pop-up atrás do modal de relatório) descreve sintoma da mesma família de z-index.
- **Prioridade:** oficial Medium (Jira); sugerida alta — PR pequeno que corrige defeito visível de entrega recente.
- **Próximo passo verificável:** Revisar e mergear o #191.
- **Evidências:**
  - jira [ED-1412](https://myio.atlassian.net/browse/ED-1412) — PENDENTE
  - jira [ED-1413](https://myio.atlassian.net/browse/ED-1413) — Itens Novos
  - pr [#177](https://github.com/gh-myio/myio-js-library/pull/177) — merged 01/12
  - pr [#178](https://github.com/gh-myio/myio-js-library/pull/178) — merged 02/12
  - pr [#191](https://github.com/gh-myio/myio-js-library/pull/191) — aberto, sem review, MERGEABLE

#### LIB-BKL-015 — RFC-0229 — migrar Customer Server Scope (TB) para GCDR customer-config

- **Estado:** Em revisão · **Natureza:** migracao · **Evidência:** alta (PR grande aberto há 3 meses sem review; conteúdo ausente em desenv.)
- **Camadas:** Contraparte GCDR · Componente da lib · Publicação e rollout · Widget Shopping v-5.2.0
- **Responsável:** Victor Hugo da Silva (PR e ED-1149); Rodrigo Lago (ED-1144/1141)
- **Resultado esperado:** Dual-read TB→GCDR para os atributos do Grupo A, featureButtons granular ligado à UI, backfill automático e avaliação dos settings do Grupo B.
- **O que já existe:** PR #122 (feature/ED-1149): customerConfigApiClient.ts + alterações em HEADER/MAIN_VIEW/MENU/TELEMETRY v-5.2.0 e testes (+3498/-429). Flag única canShowDemandButtons em MAIN_VIEW, MENU e TELEMETRY; tema centralizado no MAIN.
- **O que falta:** Review e merge (branch 351 commits atrás de desenv, toca os mesmos controllers alterados pela RFC-0243); 26 subtarefas do Grupo B, ED-1171, ED-1172; cutover e retirada da leitura do TB. Fase 0 no GCDR (RFC-0057), dual-read no widget, escrita pelo setup, backfill único e retirada dos fallbacks TB; 5 perguntas abertas.
- **Dependências:** Endpoint customer-config do GCDR; backfill (ED-1141). GCDR RFC-0057 (endpoints /customers/:id/config).
- **Divergência entre fontes:** O snapshot docs/jira/README.md diz que o PR #122 está aprovado e mergeado; no GitHub ele está aberto, sem review, 351 commits atrás, e customerConfigApiClient.ts não existe em desenv. ED-1144 descreve o mesmo frontend que ED-1149.
- **Prioridade:** oficial Medium (Jira); sugerida alta — quanto mais espera, maior o conflito com MAIN_VIEW/TELEMETRY.
- **Próximo passo verificável:** Decidir: rebase + review do #122 ou fatiar.
- **Evidências:**
  - jira [ED-1149](https://myio.atlassian.net/browse/ED-1149) — EM REVISÃO
  - jira [ED-1144](https://myio.atlassian.net/browse/ED-1144) — Itens Novos — mesmo escopo, outro assignee
  - jira [ED-1141](https://myio.atlassian.net/browse/ED-1141) — backfill, lado GCDR
  - pr [#122](https://github.com/gh-myio/myio-js-library/pull/122) — aberto desde 01/09, REVIEW_REQUIRED, sem reviews
  - doc `docs/jira/README.md (nota de 08/09)` — afirma 'PR #122 já aprovado/mergeado' — não confere com o GitHub
  - rfc `RFC-0229 §3.7 Migration mechanics, §Unresolved questions`
  - code `v-5.2.0/WIDGET/{MAIN_VIEW,MENU,TELEMETRY}/controller.js` — canShowDemandButtons; featureButtons ausente

#### LIB-BKL-016 — Deep scan de contaminação entre customers no GCDR (Raio X fase 4)

- **Estado:** Proposta · **Natureza:** confiabilidade · **Evidência:** media (Ausência verificada por busca em GCDR-Upsell-Setup e openUpsellModal; não há referência a RFC-0187 no código.)
- **Camadas:** Componente da lib · Contraparte GCDR
- **Responsável:** a definir
- **Resultado esperado:** O Raio X detecta devices de um customer criados sob outro no GCDR (busca por externalId) e lista as divergências.
- **O que já existe:** O sync da RFC-0186 ignora assets/devices de outros customers no bundle (src/thingsboard/GCDR-Upsell-Setup/v.2.0.0/controller.js:2645-2649). Guia do endpoint de busca em docs/rfcs/RFC-0187-Check-Review-Fix-GCDR-Sync-DevicesSearch.md.
- **O que falta:** Fase 4 do scan, relatório de contaminação e a causa raiz do caso descrito na RFC (match por externalId como fallback). A remediação automática ficou para RFC futura.
- **Divergência entre fontes:** A RFC chama a remediação de "RFC-0188", número depois usado para outro assunto (lastTelemetryTs).
- **Prioridade:** oficial sem registro; sugerida media — a contaminação já ocorreu uma vez e afeta alarmes indexados por gcdrDeviceId.
- **Próximo passo verificável:** Confirmar se a causa raiz foi corrigida no sync v2.0.0; se sim, rebaixar para ideia futura.
- **Evidências:**
  - rfc `RFC-0187-Deep-Scan-Cross-Customer-Contamination.md` — Status Proposed; 4 perguntas abertas
  - code `src/thingsboard/GCDR-Upsell-Setup/v.2.0.0/controller.js:2645` — mitigação parcial no sync

#### LIB-BKL-017 — Inventory Panel v2: decisões de calibração D1–D4 e backfill de lifecycleStatus

- **Estado:** Decisão pendente · **Natureza:** operacao · **Evidência:** alta
- **Camadas:** Componente da lib · Publicação e rollout
- **Responsável:** owner do RFC (Rodrigo Lago) para as decisões
- **Resultado esperado:** Indicadores de cadastro e atividade confiáveis: arquivados fora da conta, gate de integração sem falso 'Crítico', duplicados tratados.
- **O que já existe:** Widget v2.0.0 e lógica em src/utils/devices/inventory mergeados (PR #143); calibração ao vivo com 9.291 devices.
- **O que falta:** D1 (tratar dica legada como arquivado), D2 (overrides de integração por customer), D3 (severidade de C1), D4 (ticket de limpeza de duplicados em Campinas); quem faz o backfill de lifecycleStatus; onde hospedar o SheetJS.
- **Prioridade:** oficial sem registro; sugerida media — 1.674 devices aparecem como 'Crítico' em parte por regra ainda não calibrada.
- **Próximo passo verificável:** Decidir D1 e D2 e registrar no RFC.
- **Evidências:**
  - rfc `RFC-0237 §Delivery plan 'Live calibration', §Unresolved questions`
  - pr [#143](https://github.com/gh-myio/myio-js-library/pull/143)
  - jira [ED-1324](https://myio.atlassian.net/browse/ED-1324)

#### LIB-BKL-018 — Fluxo legado de device manual (RFC-0240): fechar perguntas operacionais

- **Estado:** A confirmar · **Natureza:** operacao · **Evidência:** media (Parte das perguntas pode ter sido respondida pelo RFC-0244 (central escolhida pelo operador, validação Modbus).)
- **Camadas:** Widget Shopping v-5.2.0 · Centrais / Node-RED · Contraparte GCDR · Contraparte Ingestion
- **Responsável:** a definir
- **Resultado esperado:** Regras claras para slave sem medidor, canais de água na Ingestion, perfis *_MANUAL no GCDR e proteção contra Run All apagar devices manuais.
- **O que já existe:** Fluxo em uso interno (validado no Taboão); permanece como legado em todas as colunas fora de energia/Lojas.
- **O que falta:** Respostas às 5 perguntas do §8; testes unitários do provisionador do MAIN_VIEW.
- **Prioridade:** oficial sem registro; sugerida media — o risco de Run All remover devices manuais é operacional e atual.
- **Próximo passo verificável:** Registrar no runbook do Pre-Setup a regra de reimportar do GCDR antes de qualquer Run All.
- **Evidências:**
  - rfc `RFC-0240 §6, §8`
  - rfc `RFC-0244 §Rollout matrix` — legado mantido com aviso

#### LIB-BKL-019 — Wizard de device — Slice B: UI, rascunhos, revisão com plano congelado e provisionador simulado

- **Estado:** Pronta para iniciar · **Natureza:** funcionalidade · **Evidência:** alta
- **Camadas:** Componente da lib · Widget Shopping v-5.2.0 · Showcase e docs
- **Responsável:** a definir
- **Resultado esperado:** Wizard em energia/Lojas para usuários MYIO, sem escrita real, com roteamento de rollout e aviso de legado nas demais colunas.
- **O que já existe:** Fluxo de uma tela (openManualDeviceModal) e helpers do RFC-0240.
- **O que falta:** Módulo add-device-wizard na lib, opções de createManualDevice, export e LIB_SYMBOLS, painel de rascunhos, testes; um ticket Jira por slice ainda a criar.
- **Dependências:** Parte de dados de B-033.
- **Prioridade:** oficial sem registro; sugerida media — pode andar em paralelo ao Slice A.
- **Próximo passo verificável:** Criar os tickets por slice e a branch feat do RFC.
- **Evidências:**
  - rfc `RFC-0244 cabeçalho (Tracking Issue: none yet), §Delivery slices B`
  - code `src/components/premium-modals/` — sem add-device-wizard

#### LIB-BKL-020 — Wizard de device — Slice C: escrita real em shopping interno piloto

- **Estado:** Bloqueada · **Natureza:** integracao · **Evidência:** alta
- **Camadas:** Widget Shopping v-5.2.0 · Contraparte GCDR · Contraparte Ingestion · Centrais / Node-RED
- **Responsável:** a definir
- **Resultado esperado:** Lote de devices criado em GCDR, Ingestion, TB e central com checagem de central online antes da primeira escrita e recuperação guiada.
- **O que já existe:** Helpers do provisionador RFC-0240 no MAIN_VIEW.
- **O que falta:** _wizardContext/_wizardPlan/_wizardEnsureAsset/_wizardApply/_wizardLookup*, guarda de MQTT, validação do piloto.
- **Dependências:** B-033 (Q-11, Q-14, piloto) e B-034.
- **Prioridade:** oficial sem registro; sugerida media — depende dos slices anteriores.
- **Próximo passo verificável:** Fechar Q-11 e Q-14.
- **Evidências:**
  - rfc `RFC-0244 §Delivery slices C, §Unresolved Q-11, Q-14` — gates

#### LIB-BKL-021 — RFC-0243 — Settings do device atualiza o dashboard na hora (fatias A, A2, B, C, O-11)

- **Estado:** Integrada, falta validar ou publicar · **Natureza:** funcionalidade · **Evidência:** alta (7 PRs mergeados e doc de status (rev. 5) em desenv; tickets seguem 'Itens Novos'.)
- **Camadas:** Contraparte GCDR · Componente da lib · Publicação e rollout · Widget Shopping v-5.2.0
- **Responsável:** Victor Hugo da Silva (assignee Jira); PRs de rplago
- **Resultado esperado:** Salvar na Settings reflete nos cards/colunas sem F5 (etiqueta, LUC dos irmãos, owner, status, domínio, anotações, dados comerciais), orquestrado pela MAIN_VIEW.
- **O que já existe:** PRs #182–#188 e #190 mergeados em desenv entre 02 e 08/12; incluído no release 0.1.606. Slices A, A2, B, C e ajustes mergeados (PR #182–#188).
- **O que falta:** Validação funcional/QA, sync dos widgets v-5.2.0 no ThingsBoard (não verificável) e a contraparte GCDR ED-1457 (anotação Sistema + batchId). O doc #190 lista 'o que falta' (ver agente B). Sync de MAIN_VIEW, TELEMETRY, TELEMETRY_INFO e ALARM no TB; validação no Mestre Álvaro (~700 devices); confirmar devices:write e leitura de anotações nas chaves (O-12); confirmar entrega do ED-1457; checagem de CISTERNA em um BAS; ticket do Slice C.
- **Dependências:** GCDR POST /devices/:id/changes (ED-1457); scopes das API keys (ED-1471). ED-1457 no GCDR.
- **Divergência entre fontes:** Jira 'Itens Novos' × código integrado e publicado. Seis worktrees de agente (.claude/worktrees/agent-*) ainda apontam para as branches já mergeadas.
- **Prioridade:** oficial Medium (Jira ED-1453/ED-1462); sugerida media — código integrado; falta fechar o ciclo administrativo e validar.
- **Próximo passo verificável:** Mover ED-1453/ED-1462 para revisão/QA e confirmar o sync dos widgets.
- **Evidências:**
  - jira [ED-1453](https://myio.atlassian.net/browse/ED-1453) — fatia A — Itens Novos apesar dos merges
  - jira [ED-1462](https://myio.atlassian.net/browse/ED-1462) — fatia B — Itens Novos
  - jira [ED-1457](https://myio.atlassian.net/browse/ED-1457) — contraparte GCDR — Itens Novos
  - pr [#182](https://github.com/gh-myio/myio-js-library/pull/182) — fatia A
  - pr [#184](https://github.com/gh-myio/myio-js-library/pull/184) — fatia A2
  - pr [#185](https://github.com/gh-myio/myio-js-library/pull/185) — fatia B
  - pr [#186](https://github.com/gh-myio/myio-js-library/pull/186) — fatia C
  - pr [#187](https://github.com/gh-myio/myio-js-library/pull/187) — O-11
  - pr [#188](https://github.com/gh-myio/myio-js-library/pull/188) — exclusão com falha + regra única de domínio
  - pr [#190](https://github.com/gh-myio/myio-js-library/pull/190) — docs rev. 5
  - rfc `RFC-0243 §Validation and rollout (rev. 5), §Open questions O-12`
  - pr [#182, #183, #184, #185, #186, #187, #188, #190](https://github.com/gh-myio/myio-js-library/pull/182)
  - jira [ED-1453, ED-1457, ED-1462, ED-1413](https://myio.atlassian.net/browse/ED-1453)

#### LIB-BKL-022 — Settings — campos alterados (de/para), registro de diff no GCDR e aba Linha do Tempo

- **Estado:** Decisão pendente · **Natureza:** funcionalidade · **Evidência:** media (Sete tickets abertos, nenhum com código; dois conjuntos se sobrepõem.)
- **Camadas:** Componente da lib · Contraparte GCDR
- **Responsável:** Victor Hugo da Silva
- **Resultado esperado:** Destacar campos alterados e confirmar com de/para; gravar o diff no GCDR; aba Timeline do device com filtros e export; aplicar alteração aos devices do mesmo LUC.
- **O que já existe:** Base reaproveitável: confirmação de etiqueta (ED-1413), spaceSiblings.ts e fila GCDR da RFC-0243.
- **O que falta:** Toda a implementação. Antes: consolidar ED-1414/1415/1417/1418 (25/11) com ED-1515/1516/1517 (11/12).
- **Dependências:** API de timeline/changes do GCDR.
- **Divergência entre fontes:** ED-1515 ≈ ED-1414 e ED-1516 ≈ ED-1417(+1418): mesmo resultado descrito duas vezes, mesmo responsável.
- **Prioridade:** oficial Medium (Jira, todos); sugerida media — definir o conjunto canônico de tickets evita trabalho duplicado.
- **Próximo passo verificável:** Decidir quais tickets valem (ver decisions).
- **Evidências:**
  - jira [ED-1414](https://myio.atlassian.net/browse/ED-1414) — L-3
  - jira [ED-1415](https://myio.atlassian.net/browse/ED-1415) — L-4
  - jira [ED-1417](https://myio.atlassian.net/browse/ED-1417) — L-5
  - jira [ED-1418](https://myio.atlassian.net/browse/ED-1418) — L-6
  - jira [ED-1515](https://myio.atlassian.net/browse/ED-1515) — criado hoje
  - jira [ED-1516](https://myio.atlassian.net/browse/ED-1516) — criado hoje
  - jira [ED-1517](https://myio.atlassian.net/browse/ED-1517) — criado hoje
  - code `src/components/premium-modals/settings (origin/desenv)` — sem aba timeline/linha do tempo

#### LIB-BKL-023 — Fase FIX do Check & Fix (gravar a correção no ThingsBoard)

- **Estado:** Ideia futura · **Natureza:** funcionalidade · **Evidência:** alta
- **Camadas:** Componente da lib
- **Responsável:** a definir
- **Resultado esperado:** Operador seleciona divergências do diagnóstico e aplica a correção no TB com confirmação.
- **O que já existe:** Fase CHECK implementada e integrada à grid do Step 2 (src/components/premium-modals/upsell/openUpsellModal.ts:7667 e blocos "RFC-0184").
- **O que falta:** applyFix / botão FIX SELECTED não existem. A própria RFC adia para "v2.0.0+" depois de validar o CHECK.
- **Divergência entre fontes:** A RFC prevê escrever deviceType; a regra atual do projeto trata deviceProfile como autoridade (conferir branch de remoção de deviceType com o agente C).
- **Prioridade:** oficial sem registro; sugerida baixa — sem compromisso; reavaliar junto com a retirada de deviceType.
- **Próximo passo verificável:** Decidir se a fase FIX ainda faz sentido e com quais atributos.
- **Evidências:**
  - rfc `RFC-0184 "Future possibilities — FIX phase"` — adiamento explícito
  - code `src/components/premium-modals/upsell/openUpsellModal.ts` — sem applyFix

#### LIB-BKL-024 — Limpeza dos atributos legados de limites de potência por device

- **Estado:** A confirmar · **Natureza:** descontinuacao-legado · **Evidência:** baixa (Checklist antigo nunca atualizado; não foi verificado se os atributos legados ainda existem no ThingsBoard.)
- **Camadas:** Componente da lib · Publicação e rollout
- **Responsável:** a definir
- **Resultado esperado:** Devices sem atributos antigos de limite; só o JSON mapInstantaneousPower (RFC-0078) é lido.
- **O que já existe:** Persistência via JSON implementada (src/components/premium-modals/settings/SettingsController.ts e power-limits/PowerLimitsPersister.ts).
- **O que falta:** Script de migração/limpeza prometido e teste com dados reais (RFC-0080:363-365).
- **Prioridade:** oficial sem registro; sugerida baixa — sem sinal de problema em uso.
- **Próximo passo verificável:** Consultar um device antigo no TB para ver se ainda há atributos legados.
- **Evidências:**
  - rfc `docs/rfcs/RFC-0080-Fix-Settings-Modal-JSON-Persistence.md:364` — [ ] Create migration script to cleanup legacy attributes

#### LIB-BKL-025 — Wizard de device — Slice D: desfazer lote, coordenação por central, credenciais no backend e liberação a clientes

- **Estado:** Proposta · **Natureza:** seguranca-permissoes · **Evidência:** media (Listado também em Future possibilities do RFC.)
- **Camadas:** Widget Shopping v-5.2.0 · Contraparte GCDR · Centrais / Node-RED
- **Responsável:** a definir
- **Resultado esperado:** Wizard utilizável por usuários de cliente, com undo verificado e sem credenciais no widget.
- **O que já existe:** Nada.
- **O que falta:** Tudo; depende do endpoint de backend de B-031.
- **Dependências:** B-031, B-035.
- **Prioridade:** oficial sem registro; sugerida baixa — depois do piloto.
- **Próximo passo verificável:** Reavaliar após o piloto do Slice C.
- **Evidências:**
  - rfc `RFC-0244 §Delivery slices D, §Future possibilities`

#### LIB-BKL-026 — Utilitários de código (RFC-0206): API mint*, endpoint /customers/exists e verificação de device no GCDR

- **Estado:** Parcial · **Natureza:** integracao · **Evidência:** media (Verificado por grep dos exports; não li o corpo de checkCustomerCodeAvailable.)
- **Camadas:** Componente da lib · Contraparte GCDR
- **Responsável:** a definir
- **Resultado esperado:** mintCustomerCode/mintAssetCode/mintDeviceCode com verificação opcional no GCDR e helpers de check de asset com customerId.
- **O que já existe:** generateCustomerCode, slugifyCustomerName, checkCustomerCodeAvailable, pickUniqueCustomerCode, generateAssetCode, ASSET_TYPE_CONFIG, deviceTypeToken, generateDeviceCode.
- **O que falta:** Itens 1–5 do feedback na lib; no GCDR, índice único parcial de código de device e GET /devices/exists.
- **Dependências:** PR no gcdr.git para devices/exists.
- **Prioridade:** oficial sem registro; sugerida baixa — RFC-0244 definiu nomes por namePrefix e não depende disto.
- **Próximo passo verificável:** Confirmar se o gcdr-frontend e o presetup ainda precisam da API mint*.
- **Evidências:**
  - rfc `RFC-0206-FEEDBACK-RESPONSE §4 Action items` — 'follow-up to PR #95'
  - pr [#95](https://github.com/gh-myio/myio-js-library/pull/95) — entrega original
  - code `src/utils/customer.ts; src/utils/asset.ts; src/index.ts` — mint* ausentes

#### LIB-BKL-027 — Tickets de Pre-Setup após a descontinuação do widget Pre-Setup-Constructor

- **Estado:** Decisão pendente · **Natureza:** descontinuacao-legado · **Evidência:** media (Widget removido em desenv em 08/12; 4 tickets abertos ainda apontam para ele.)
- **Camadas:** Componente da lib · Contraparte GCDR
- **Responsável:** Rodrigo Lago
- **Resultado esperado:** Decidir se os 4 pedidos migram para o sucessor (RFC-0244 Add Device Wizard / presetup GCDR) ou são encerrados.
- **O que já existe:** fa776285 removeu v.1.0.9 e v.2.0.0; RFC-0244 em docs (b3d67339) com edição local não commitada (+85 linhas).
- **O que falta:** Decisão e eventual reescrita dos tickets.
- **Dependências:** RFC-0244.
- **Divergência entre fontes:** Tickets abertos contra código removido.
- **Prioridade:** oficial High (ED-971); sugerida baixa
- **Próximo passo verificável:** Triagem dos 4 tickets.
- **Evidências:**
  - jira [ED-884](https://myio.atlassian.net/browse/ED-884) — Lowest
  - jira [ED-971](https://myio.atlassian.net/browse/ED-971) — High
  - jira [ED-980](https://myio.atlassian.net/browse/ED-980) — Low
  - jira [ED-1236](https://myio.atlassian.net/browse/ED-1236) — Medium
  - commit `fa776285` — remove widget descontinuado
  - worktree `repo principal: docs/rfcs/RFC-0244-Shopping-Add-Device-Wizard.md` — modificado sem commit (+85/-5)

### Anotações (6)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-028 | GCDR: colocar em produção o import de anotações e de usuários | Integrada, falta validar ou publicar | sem registro | alta — é o primeiro passo do caminho crítico da migração. | Confirmar com o agente/time do GCDR se a migration 0167 e o deploy já ocorreram. |
| LIB-BKL-029 | Saneamento de devices antes do backfill de anotações | Pronta para iniciar | sem registro | alta — sem isso 54+ anotações ficam fora da v1 e somem do painel. | Rodar o sync TB↔GCDR de Ilha Plaza e conferir a contagem de gcdrDeviceId. |
| LIB-BKL-030 | Lib: orquestrador de anotações com fonte GCDR e escrita pelo AnnotationsTab | Bloqueada | High (ED-1008, ED-1494) / Medium (demais) | alta — a fase A (só leitura) pode começar antes da decisão de escrita. | Implementar o ramo de leitura source 'gcdr' com fallback TB e testes. |
| LIB-BKL-031 | Rollout da migração de anotações no Shopping v-5.2.0 (ondas 0–4, fases A→B→C) e retirada do log_annotations | Proposta | sem registro | alta — objetivo declarado da frente; hoje nada foi cortado. | Aprovar o plano e executar a onda 0 no dashboard TABOÃO TESTE-HOMOLOG-DESENV. |
| LIB-BKL-032 | Anexar imagens às anotações de device | Proposta | sem registro | baixa — rascunho sem aprovação; reavaliar depois da migração para GCDR. | Decidir se entra no escopo da migração de anotações ou é arquivada. |
| LIB-BKL-033 | Anotações via GCDR no Shopping v-5.4.0 | Bloqueada | sem registro | baixa — v-5.4.0 ainda não está em produção. | Encaixar no plano v-5.4.0 depois de B-013. |

#### LIB-BKL-028 — GCDR: colocar em produção o import de anotações e de usuários

- **Estado:** Integrada, falta validar ou publicar · **Natureza:** migracao · **Evidência:** media (Estado do GCDR relatado no plano em 2026-12-08; não verificado no repo gcdr.)
- **Camadas:** Contraparte GCDR · Publicação e rollout
- **Responsável:** GCDR (fonte: plano §3)
- **Resultado esperado:** POST /annotations/import e POST /users/import disponíveis em produção, com isolamento por cliente para JWT e regra de autoria no servidor.
- **O que já existe:** Passos 1–5 mergeados na desenv do GCDR (gcdr#332, gcdr#333).
- **O que falta:** Migration 0167, redeploy, OK do owner do GCDR e ligar a flag ANNOTATIONS_IMPORT_ENABLED.
- **Dependências:** Owner do GCDR.
- **Prioridade:** oficial sem registro; sugerida alta — é o primeiro passo do caminho crítico da migração.
- **Próximo passo verificável:** Confirmar com o agente/time do GCDR se a migration 0167 e o deploy já ocorreram.
- **Evidências:**
  - doc `docs/PLANO-MIGRACAO-ANOTACOES-GCDR.md §3 P1, §4.1 'Situação em 2026-12-08'` — mergeado, fora de produção
  - pr `gcdr#332, gcdr#333` — PRs do repo gcdr

#### LIB-BKL-029 — Saneamento de devices antes do backfill de anotações

- **Estado:** Pronta para iniciar · **Natureza:** operacao · **Evidência:** alta
- **Camadas:** Publicação e rollout · Contraparte GCDR
- **Responsável:** MyIO ops (fonte: plano §3)
- **Resultado esperado:** Todo device com anotação casado a um device GCDR único e existente.
- **O que já existe:** Levantamento de 2026-12-08: 926 anotações em 20 dashboards, 55 sem gcdrDeviceId; lista em docs/PLANO-MIGRACAO-ANOTACOES-GCDR-pendencias-devices.csv (51 linhas).
- **O que falta:** Popular gcdrDeviceId em Ilha Plaza (0 de 172), Contagem (23 de 298) e Park Lagos (0 de 67); resolver 46 gcdrDeviceId compartilhados por 2 devices; corrigir o id inexistente do 'Hidr. ADM' de Campinas; escolher a original da anotação duplicada Pipa/LOBO.
- **Dependências:** Decisões do §7 itens 2 e 3.
- **Prioridade:** oficial sem registro; sugerida alta — sem isso 54+ anotações ficam fora da v1 e somem do painel.
- **Próximo passo verificável:** Rodar o sync TB↔GCDR de Ilha Plaza e conferir a contagem de gcdrDeviceId.
- **Evidências:**
  - doc `docs/PLANO-MIGRACAO-ANOTACOES-GCDR.md §5 e §3 P2` — 'MyIO ops — A fazer'

#### LIB-BKL-030 — Lib: orquestrador de anotações com fonte GCDR e escrita pelo AnnotationsTab

- **Estado:** Bloqueada · **Natureza:** migracao · **Evidência:** alta
- **Camadas:** Contraparte GCDR · Head Office · Componente da lib · Publicação e rollout · Widget Shopping v-5.2.0 · Widget Shopping v-5.4.0
- **Responsável:** lib (fonte: plano §3)
- **Resultado esperado:** buildAnnotationServiceOrchestrator com source 'tb'\|'gcdr'; AnnotationsTab lendo e gravando no GCDR com tratamento de 409; AnnotationIndicator alimentado pelo orquestrador; AlarmAnnotations sobre o cliente.
- **O que já existe:** GcdrAnnotationsClient (src/components/gcdr-annotations/v1.0.0), usado no AnnotationsTab apenas para ler anotações 'system' (linhas 3822-3832).
- **O que falta:** Estratégia de fonte no orquestrador, caminho de escrita, índices por gcdrDeviceId e testes; depende da definição de quem grava.
- **Dependências:** Identidade de quem grava (troca login TB → token GCDR, a mesma do PR #152); mapeamento de tipos pending↔issue e activity↔alert (RFC-0218 Q1).
- **Divergência entre fontes:** GcdrAnnotationsClient está em desenv desde 17/09 e é usado pela AnnotationsTab, mas ED-1008 segue como novo e o PR #105 original continua aberto com conflito. MAIN_VIEW e TELEMETRY v-5.2.0 ainda usam log_annotations.
- **Prioridade:** oficial High (ED-1008, ED-1494) / Medium (demais); sugerida alta — a fase A (só leitura) pode começar antes da decisão de escrita.
- **Próximo passo verificável:** Implementar o ramo de leitura source 'gcdr' com fallback TB e testes.
- **Evidências:**
  - rfc `RFC-0219 §Library changes 1–4` — contrato
  - doc `PLANO-MIGRACAO-ANOTACOES-GCDR.md §3 P3 'A fazer', P4 'Decisão pendente'`
  - code `src/services/annotations/AnnotationServiceOrchestrator.ts` — sem ramo gcdr
  - jira [ED-1008](https://myio.atlassian.net/browse/ED-1008) — Itens Novos (High) — mas o client já está em desenv
  - jira [ED-1009](https://myio.atlassian.net/browse/ED-1009) — PENDENTE
  - jira [ED-1010](https://myio.atlassian.net/browse/ED-1010) — Itens Novos
  - jira [ED-1011](https://myio.atlassian.net/browse/ED-1011) — Itens Novos
  - jira [ED-1494](https://myio.atlassian.net/browse/ED-1494) — validação pós-mudanças GCDR, High
  - jira [ED-1448](https://myio.atlassian.net/browse/ED-1448) — permissão de aprovar/arquivar
  - pr [#105](https://github.com/gh-myio/myio-js-library/pull/105) — PR original do client, CONFLICTING, superado
  - commit `3a654275` — feat(gcdr-annotations): add GcdrAnnotationsClient (RFC-0218)
  - code `v-5.2.0/WIDGET/MAIN_VIEW e TELEMETRY controller.js (origin/desenv)` — 6 e 11 ocorrências de log_annotations; nenhuma do client

#### LIB-BKL-031 — Rollout da migração de anotações no Shopping v-5.2.0 (ondas 0–4, fases A→B→C) e retirada do log_annotations

- **Estado:** Proposta · **Natureza:** migracao · **Evidência:** alta
- **Camadas:** Widget Shopping v-5.2.0 · Publicação e rollout · Contraparte GCDR
- **Responsável:** a definir
- **Resultado esperado:** GCDR como única fonte de anotações nos 20 dashboards; dataKey e leitura do TB removidos.
- **O que já existe:** Plano em rascunho com ondas (homolog Taboão, piloto Campinas, baixo volume, Sá Cavalcante, pendentes de saneamento).
- **O que falta:** Aprovação do plano; settings annotationsSource e gcdrAnnotationsBaseUrl no MAIN_VIEW; script de import com dryRun e conciliação; execução por cliente; prazos N e X da fase C.
- **Dependências:** B-011, B-012, B-013, B-017.
- **Prioridade:** oficial sem registro; sugerida alta — objetivo declarado da frente; hoje nada foi cortado.
- **Próximo passo verificável:** Aprovar o plano e executar a onda 0 no dashboard TABOÃO TESTE-HOMOLOG-DESENV.
- **Evidências:**
  - doc `PLANO-MIGRACAO-ANOTACOES-GCDR.md cabeçalho 'RASCUNHO, aguardando aprovação', §6, §9`
  - rfc `RFC-0219 §Rollout & validation` — fases A/B/C

#### LIB-BKL-032 — Anexar imagens às anotações de device

- **Estado:** Proposta · **Natureza:** funcionalidade · **Evidência:** alta
- **Camadas:** Componente da lib · Contraparte GCDR
- **Responsável:** a definir
- **Resultado esperado:** Até 6 mídias por anotação, com preview, contador no card e histórico.
- **O que já existe:** Apenas o rascunho (docs/rfcs/RFC-0151-Add-Imagem-At-Annotations.draft.md); o componente img-gallery existe para outro uso.
- **O que falta:** Campo de upload no AnnotationsTab e img_list no modelo: zero ocorrências em src/.
- **Dependências:** A migração de anotações do atributo TB log_annotations para a API GCDR (RFCs 0218–0221, agente B) muda onde a mídia seria gravada.
- **Prioridade:** oficial sem registro; sugerida baixa — rascunho sem aprovação; reavaliar depois da migração para GCDR.
- **Próximo passo verificável:** Decidir se entra no escopo da migração de anotações ou é arquivada.
- **Evidências:**
  - rfc `RFC-0151 (draft de 62 linhas, sem status)`
  - code `src/components/premium-modals/settings/annotations/AnnotationsTab.ts` — sem img_list

#### LIB-BKL-033 — Anotações via GCDR no Shopping v-5.4.0

- **Estado:** Bloqueada · **Natureza:** migracao · **Evidência:** media
- **Camadas:** Widget Shopping v-5.4.0
- **Responsável:** a definir
- **Resultado esperado:** v-5.4.0 construindo o orquestrador com a fonte GCDR e enriquecendo os itens do grid.
- **O que já existe:** v-5.4.0 consome anotações só pela lib (zero leitura direta de log_annotations).
- **O que falta:** Passar os parâmetros GCDR e os dois settings; depende das mudanças de lib.
- **Dependências:** B-013.
- **Prioridade:** oficial sem registro; sugerida baixa — v-5.4.0 ainda não está em produção.
- **Próximo passo verificável:** Encaixar no plano v-5.4.0 depois de B-013.
- **Evidências:**
  - rfc `RFC-0220 Summary e §Unresolved 1` — fatia fina, depende de RFC-0219 lib

### Auth/Permissões (8)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-034 | Aplicar o guard de permissões GCDR (MyIOAuthContext) nos widgets e modais | Parcial | sem registro | alta — hoje o controle de acesso é só por e-mail @myio/SuperAdmin; a camada de permissão existe mas não protege nada. | Decidir as Open Questions (formato do escopo devices:, conflito entre atribuições, como o SettingsModal recebe o contexto) e implementar o primeiro guard (ALARM ou MENU) atrás de flag. |
| LIB-BKL-035 | Pré-cadastro de usuários de cliente no GCDR e troca 'login TB → token GCDR' | Decisão pendente | sem registro | alta — uma única entrega do GCDR destrava anotações, bot e a retirada de credenciais do browser. | Decidir se a escrita de anotações espera a troca de token ou sai antes com API key. |
| LIB-BKL-036 | Recuperação da expiração do token da Ingestion (ingestionFetch) no Shopping v-5.2.0, Head Office e modais | Pronta para iniciar | sem registro | alta — hoje sessões longas falham em silêncio ou recarregam a página. | Primeira PR: primitiva + ingestionFetch + testes + integração no Shopping v-5.2.0. |
| LIB-BKL-037 | Retirar credenciais hard-coded do código de widgets e componentes | Decisão pendente | sem registro | alta — o código do widget é legível por qualquer usuário que abre o dashboard. | Decidir onde fica o endpoint de provisionamento (GCDR ou presetup) e rotacionar as credenciais. |
| LIB-BKL-038 | PresetupGateway — hosts corretos do Ingestion e remoção de credenciais embutidas na lib | Em revisão | sem prioridade oficial (PR sem ticket) | alta — é o único item aberto de natureza segurança; confirmar se há credencial em código publicado. | Confirmar o bloqueio e registrar em ticket. |
| LIB-BKL-039 | Papéis e Políticas: fechar pontos de robustez declarados na RFC | A confirmar | sem registro | media — a regra #2 é de escalonamento de privilégio. | Revisar UserDetailTab/RolesTab contra as 3 perguntas e registrar a resposta na RFC. |
| LIB-BKL-040 | Login View GCDR: adoção pelos hosts (Data-Ingestion, Alarms, GCDR frontend, dashboards) e precisões da rev. 6 | Parcial | sem registro | media — componente pronto sem consumidor. | Nomear o dono da fase 2 (Data-Ingestion). |
| LIB-BKL-041 | Gestão de Usuários V2: perguntas em aberto | Decisão pendente | sem registro | baixa — evolução; a pergunta de exclusão tem implicação de recuperação de conta. | Produto responde as 5 perguntas; o que for aprovado vira ticket. |

#### LIB-BKL-034 — Aplicar o guard de permissões GCDR (MyIOAuthContext) nos widgets e modais

- **Estado:** Parcial · **Natureza:** seguranca-permissoes · **Evidência:** alta
- **Camadas:** Componente da lib · Widget Shopping v-5.2.0 · Widget Shopping v-5.4.0
- **Responsável:** a definir
- **Resultado esperado:** Cards, KPIs, ações de alarme, botões de admin/relatório e exportações ficam bloqueados (visíveis, com cadeado) conforme as permissões GCDR do usuário, em todos os widgets do dashboard Shopping.
- **O que já existe:** Contexto criado e exposto: src/components/gcdr-auth/MyIOAuthContext.ts (can/canAny/canAll), export em src/index.ts, inicialização em src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/MAIN_VIEW/controller.js (_initAuthContext, com bypass allowAll para TENANT_ADMIN/SuperAdmin).
- **O que falta:** Nenhum widget consome .can(): TELEMETRY, TELEMETRY_INFO, ALARM, MENU, HEADER, FOOTER e SettingsModalView não têm referência a MyIOAuthContext. Faltam AuthGuard, componente de lock, props locked/readOnly no card v5 e a inicialização no v-5.4.0. Os 14 itens do checklist da RFC seguem desmarcados.
- **Dependências:** RFC-0197 (papéis/políticas, já na UI) e atribuições reais no GCDR; decisão das 3 Open Questions da RFC-0199.
- **Divergência entre fontes:** RFC declara "Draft" mas o contexto já roda no MAIN_VIEW; RFC-0201/0214 (agente B) tratam a ausência no v-5.4.0.
- **Prioridade:** oficial sem registro; sugerida alta — hoje o controle de acesso é só por e-mail @myio/SuperAdmin; a camada de permissão existe mas não protege nada.
- **Próximo passo verificável:** Decidir as Open Questions (formato do escopo devices:, conflito entre atribuições, como o SettingsModal recebe o contexto) e implementar o primeiro guard (ALARM ou MENU) atrás de flag.
- **Evidências:**
  - rfc `RFC-0199 checklist (docs/rfcs/RFC-0199-MyIOAuthContext-PermissionGuard.md:652-665)` — todos [ ]; status "Draft — Design In Progress"
  - code `src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/MAIN_VIEW/controller.js:6333-6394` — init do contexto; único consumidor em src/thingsboard
  - code `src/components/gcdr-auth/MyIOAuthContext.ts:51` — can() definido, sem chamadas fora do módulo

#### LIB-BKL-035 — Pré-cadastro de usuários de cliente no GCDR e troca 'login TB → token GCDR'

- **Estado:** Decisão pendente · **Natureza:** seguranca-permissoes · **Evidência:** media (Números e estado vêm do plano; não verificados no GCDR.)
- **Camadas:** Contraparte GCDR · Publicação e rollout
- **Responsável:** GCDR + lib (fonte: plano §3 P4)
- **Resultado esperado:** Os 128 usuários de cliente existentes no GCDR com papel customer-annotator, e um endpoint de troca de token para que consigam agir como pessoa.
- **O que já existe:** Desenho do POST /users/import; 4 dos 128 e-mails já existem no GCDR; a troca de token (passo 6) está adiada.
- **O que falta:** OK explícito para gravar usuários em produção; implementação da troca de token (também destrava RFC-0242 D-1c e o PR #152); confirmação de que a ativação não envia e-mail.
- **Dependências:** B-011.
- **Prioridade:** oficial sem registro; sugerida alta — uma única entrega do GCDR destrava anotações, bot e a retirada de credenciais do browser.
- **Próximo passo verificável:** Decidir se a escrita de anotações espera a troca de token ou sai antes com API key.
- **Evidências:**
  - doc `PLANO-MIGRACAO-ANOTACOES-GCDR.md §4.1, §7 item 1, §9`
  - rfc `RFC-0242 Action Plan §6 G-7` — mesma dependência (fase 2 do GCDR RFC-0092)
  - pr [#152](https://github.com/gh-myio/myio-js-library/pull/152) — citado como a mesma necessidade de tb-exchange

#### LIB-BKL-036 — Recuperação da expiração do token da Ingestion (ingestionFetch) no Shopping v-5.2.0, Head Office e modais

- **Estado:** Pronta para iniciar · **Natureza:** confiabilidade · **Evidência:** alta
- **Camadas:** Componente da lib · Widget Shopping v-5.2.0 · Head Office · Widget Shopping v-5.4.0
- **Responsável:** a definir
- **Resultado esperado:** Falha 401 tratada com um retry por operação, sem reload automático, com eventos versionados; adoção em 4 fases.
- **O que já existe:** buildMyioIngestionAuth (.ts e .js gêmeo); handleUnauthorizedError com reload; evento myio:token-expired sem consumidor.
- **O que falta:** Fase 1 (primitiva com geração, ingestionFetch, testes AC-01…AC-14) e fases 2–4 de adoção.
- **Prioridade:** oficial sem registro; sugerida alta — hoje sessões longas falham em silêncio ou recarregam a página.
- **Próximo passo verificável:** Primeira PR: primitiva + ingestionFetch + testes + integração no Shopping v-5.2.0.
- **Evidências:**
  - rfc `RFC-0224 §10 Plano de adoção, §17`
  - jira [ED-1028](https://myio.atlassian.net/browse/ED-1028) — story principal
  - code `src/services/ingestion/; MAIN_VIEW/controller.js:968` — sem ingestionFetch

#### LIB-BKL-037 — Retirar credenciais hard-coded do código de widgets e componentes

- **Estado:** Decisão pendente · **Natureza:** seguranca-permissoes · **Evidência:** alta (Valores não foram copiados; só verifiquei que as constantes estão preenchidas.)
- **Camadas:** Widget Shopping v-5.2.0 · Componente da lib · Contraparte GCDR · Contraparte Ingestion
- **Responsável:** a definir
- **Resultado esperado:** Nenhuma chave de API, token ou client secret no código-fonte servido ao browser; provisionamento via endpoint de backend.
- **O que já existe:** Constantes MANUAL_PROV_* (chave GCDR, token e client da Ingestion) em MAIN_VIEW/controller.js:2466-2473; o plano v-5.4.0 aponta também src/components/premium-modals/upsell/openUpsellModal.ts, settings/.../DeviceProfileTab.ts e o fallback de credencial do FOOTER v-5.2.0.
- **O que falta:** Endpoint de backend que execute o provisionamento com credenciais do servidor; rotação das credenciais expostas; limpeza dos 4 pontos.
- **Dependências:** Endpoint no GCDR ou no presetup; troca de token (B-017).
- **Prioridade:** oficial sem registro; sugerida alta — o código do widget é legível por qualquer usuário que abre o dashboard.
- **Próximo passo verificável:** Decidir onde fica o endpoint de provisionamento (GCDR ou presetup) e rotacionar as credenciais.
- **Evidências:**
  - rfc `RFC-0240 §7 Security` — 'must change before customers use it'
  - commit `46a1e9c9` — credenciais de teste do provisionador no MAIN_VIEW
  - worktree `v540-widget-migration-plan.md §7 'Hard-coded secrets elsewhere'`
  - pr [#152](https://github.com/gh-myio/myio-js-library/pull/152) — frente de retirada das credenciais admin da lib

#### LIB-BKL-038 — PresetupGateway — hosts corretos do Ingestion e remoção de credenciais embutidas na lib

- **Estado:** Em revisão · **Natureza:** seguranca-permissoes · **Evidência:** alta (PR aberto; metade do diff já entrou por outro commit.)
- **Camadas:** Widget Shopping v-5.2.0 · Componente da lib · Contraparte Ingestion · Contraparte GCDR
- **Responsável:** rplago (autor do PR)
- **Resultado esperado:** Modal PresetupGateway funcional sem credenciais do Ingestion no código da lib.
- **O que já existe:** PR #152; a remoção do Pre-Setup-Constructor já está em desenv (fa776285).
- **O que falta:** O commit 3c9421da (hosts + credenciais) — não está em desenv.
- **Dependências:** Segundo a memória de sessão do projeto (não é fonte persistente do repo), a frente foi adiada e depende de um proxy/token-exchange no GCDR.
- **Divergência entre fontes:** PR sem ticket; estado 'adiado' só existe em relato de sessão.
- **Prioridade:** oficial sem prioridade oficial (PR sem ticket); sugerida alta — é o único item aberto de natureza segurança; confirmar se há credencial em código publicado.
- **Próximo passo verificável:** Confirmar o bloqueio e registrar em ticket.
- **Evidências:**
  - pr [#152](https://github.com/gh-myio/myio-js-library/pull/152) — aberto desde 20/10, sem review
  - commit `fa776285` — remoção do widget descontinuado já em desenv

#### LIB-BKL-039 — Papéis e Políticas: fechar pontos de robustez declarados na RFC

- **Estado:** A confirmar · **Natureza:** confiabilidade · **Evidência:** baixa (As abas existem; não foi verificado no código como tratam paginação e falha parcial.)
- **Camadas:** Componente da lib · Contraparte GCDR
- **Responsável:** a definir
- **Resultado esperado:** Catálogos grandes de políticas/papéis carregam por completo, e falha na gravação do snapshot no TB depois de sucesso no GCDR é sinalizada.
- **O que já existe:** PoliciesTab.ts e RolesTab.ts em src/components/premium-modals/user-management/tabs/; atribuições no UserDetailTab.
- **O que falta:** Confirmar o tratamento das Unresolved #3 (GCDR ok, TB falhou) e #4 (paginação com limit=100), e a regra #2 (operador não concede mais do que tem).
- **Prioridade:** oficial sem registro; sugerida media — a regra #2 é de escalonamento de privilégio.
- **Próximo passo verificável:** Revisar UserDetailTab/RolesTab contra as 3 perguntas e registrar a resposta na RFC.
- **Evidências:**
  - rfc `RFC-0197 Unresolved Questions #2-#4` — Status "Proposed" embora implementada

#### LIB-BKL-040 — Login View GCDR: adoção pelos hosts (Data-Ingestion, Alarms, GCDR frontend, dashboards) e precisões da rev. 6

- **Estado:** Parcial · **Natureza:** integracao · **Evidência:** media (Hosts ficam em outros repositórios; não verificados.)
- **Camadas:** Componente da lib · Showcase e docs
- **Responsável:** a definir (D6 'left open')
- **Resultado esperado:** Um único login MYIO: cópias manuais do Data-Ingestion (~2.500 linhas) e do Alarms removidas.
- **O que já existe:** src/components/myio-gcdr-login exportado no bundle principal e showcase/myio-gcdr-login.
- **O que falta:** Fases 2–5 do rollout (donos e datas em aberto); Turnstile/captcha e overlay.secondaryAction não suportados; 14 perguntas abertas; correção de enumeração de contas no backend.
- **Dependências:** Donos por host (D6 aberto).
- **Divergência entre fontes:** O cabeçalho do RFC diz 'Nothing is built' e, na mesma revisão, registra a primeira implementação.
- **Prioridade:** oficial sem registro; sugerida media — componente pronto sem consumidor.
- **Próximo passo verificável:** Nomear o dono da fase 2 (Data-Ingestion).
- **Evidências:**
  - rfc `RFC-0236 §Rollout plan, §Unresolved questions, tabela Round 4 'Not yet'`
  - jira [ED-1305, ED-1318, ED-1300](https://myio.atlassian.net/browse/ED-1305)

#### LIB-BKL-041 — Gestão de Usuários V2: perguntas em aberto

- **Estado:** Decisão pendente · **Natureza:** funcionalidade · **Evidência:** alta
- **Camadas:** Componente da lib · Widget Shopping v-5.2.0
- **Responsável:** a definir
- **Resultado esperado:** Decisão sobre authority na criação, exclusão (hard delete ou desabilitar credenciais), trilha de auditoria por usuário e abertura para SuperAdmin Holding.
- **O que já existe:** Modal implementado com abas Usuários, Novo Usuário, Perfis, Grupos, Detalhe, Políticas e Papéis (src/components/premium-modals/user-management/).
- **O que falta:** As 5 "Perguntas em Aberto (V2)" do rev-001; a trilha de auditoria (/api/audit/logs) não tem ocorrência em src/.
- **Prioridade:** oficial sem registro; sugerida baixa — evolução; a pergunta de exclusão tem implicação de recuperação de conta.
- **Próximo passo verificável:** Produto responde as 5 perguntas; o que for aprovado vira ticket.
- **Evidências:**
  - rfc `RFC-0190-UserManagement.rev-001.md "Perguntas em Aberto (V2)"`

### Metas (6)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-042 | Metas: KPI Meta do Período, abas Água/Temperatura por capability e ajustes MET-3 a MET-8 | Pronta para iniciar | Medium (Jira) | media — design aprovado com tickets abertos. | Implementar MET-2 no GoalsModal com os testes de cobertura. |
| LIB-BKL-043 | Metas financeiras: rollout amplo do overlay de R$ e gestão de tariffCategory por device | Bloqueada | RFC-0228 marca B2 como 'Crítico' e B1 como gate do rollout amplo. | media — frontend pronto esperando decisão de backend. | Confirmar no GCDR se a medição B2 foi feita. |
| LIB-BKL-044 | Modo R$ e Metas/Tarifas no v-5.2.0: escopo tariffs:write nas chaves e tarifas por faixa horária | Integrada, falta validar ou publicar | sem registro | media — sem o escopo o editor de tarifa não salva. | Verificar os escopos da chave de um shopping piloto e registrar no RFC. |
| LIB-BKL-045 | Modo R$ no dashboard v-5.2.0: export em R$ e validações pendentes | Parcial | Medium (Jira) | media | Implementar ED-1408; executar as 4 validações; encerrar os 4 tickets já entregues. |
| LIB-BKL-046 | Guia de Metas: fases 2 (snapshot vivo, 'não mostrar novamente') e 3 (reuso no Shopping) | Decisão pendente | sem registro | baixa — fase 1 já atende o pedido original. | Levar as perguntas 2, 3 e 6 ao PO. |
| LIB-BKL-047 | ConsumptionTrendPanel: componente da lib e overlay de meta real | Proposta | sem registro | baixa — sem ticket nem compromisso. | Decidir se a frente segue ou é absorvida pelo RFC-0238 HO. |

#### LIB-BKL-042 — Metas: KPI Meta do Período, abas Água/Temperatura por capability e ajustes MET-3 a MET-8

- **Estado:** Pronta para iniciar · **Natureza:** funcionalidade · **Evidência:** alta
- **Camadas:** Contraparte GCDR · Head Office · Componente da lib · Widget Shopping v-5.2.0
- **Responsável:** a definir (QA: Letícia, citada no RFC)
- **Resultado esperado:** KPI com a soma da meta ajustada (só energia e água, com detecção por cobertura) e abas fora de enabledDomains inacessíveis para não-MyIO.
- **O que já existe:** GoalsModal sem as duas mudanças; formatação de 3 casas já entregue (4dc965d5). Metas/Tarifas no Settings (RFC-0241 #161) e RFC-0228 Track A (#113) já em desenv — podem ter coberto parte.
- **O que falta:** Implementação no GoalsModal, cálculo de capabilities no MENU, testes listados no RFC; verificação da superfície de Metas do Head Office (MET-8). Conferir ticket a ticket.
- **Dependências:** API de goals do GCDR.
- **Prioridade:** oficial Medium (Jira); sugerida media — design aprovado com tickets abertos.
- **Próximo passo verificável:** Implementar MET-2 no GoalsModal com os testes de cobertura.
- **Evidências:**
  - rfc `RFC-0225 §Contrato, §Test requirements, §Tracking`
  - jira [ED-1016, ED-1021, ED-1025](https://myio.atlassian.net/browse/ED-1016) — MET-2, MET-4, MET-8
  - code `src/components/goals-modal/GoalsModal.ts` — sem enabledDomains
  - jira [ED-1020](https://myio.atlassian.net/browse/ED-1020)
  - jira [ED-1021](https://myio.atlassian.net/browse/ED-1021)
  - jira [ED-1022](https://myio.atlassian.net/browse/ED-1022) — PENDENTE
  - jira [ED-1023](https://myio.atlassian.net/browse/ED-1023)
  - jira [ED-1024](https://myio.atlassian.net/browse/ED-1024)
  - jira [ED-1025](https://myio.atlassian.net/browse/ED-1025)
  - jira [ED-1031](https://myio.atlassian.net/browse/ED-1031) — QA
  - jira [ED-1033](https://myio.atlassian.net/browse/ED-1033) — bug

#### LIB-BKL-043 — Metas financeiras: rollout amplo do overlay de R$ e gestão de tariffCategory por device

- **Estado:** Bloqueada · **Natureza:** integracao · **Evidência:** media (Estado do GCDR (B1/B2/B6) não verificado.)
- **Camadas:** Componente da lib · Head Office · Contraparte GCDR · Publicação e rollout
- **Responsável:** a definir
- **Resultado esperado:** Overlay de R$ habilitado para a base de produção do Head Office e categoria de tarifa editável por device com contrato de escrita auditado.
- **O que já existe:** Track A em src/components/financial-goals (gate de rollout, cobertura, budget, painel de categoria, coluna R$ em relatório).
- **O que falta:** No GCDR: medição de metas device-granular (B2), decisão do fork customer-granular (B1) e API de tariffCategory (B6); depois habilitar A2b.
- **Dependências:** GCDR RFC-0054 e RFCs filhos de B1/B2/B4/B6.
- **Prioridade:** oficial RFC-0228 marca B2 como 'Crítico' e B1 como gate do rollout amplo.; sugerida media — frontend pronto esperando decisão de backend.
- **Próximo passo verificável:** Confirmar no GCDR se a medição B2 foi feita.
- **Evidências:**
  - rfc `RFC-0228 §Gap catalog, §Dependency order` — A2b espera B1/B2
  - code `src/components/financial-goals/moneyRolloutGate.ts, deviceCategoryPort.ts` — frontend gated

#### LIB-BKL-044 — Modo R$ e Metas/Tarifas no v-5.2.0: escopo tariffs:write nas chaves e tarifas por faixa horária

- **Estado:** Integrada, falta validar ou publicar · **Natureza:** integracao · **Evidência:** alta
- **Camadas:** Widget Shopping v-5.2.0 · Contraparte GCDR · Publicação e rollout
- **Responsável:** a definir
- **Resultado esperado:** Editores de tarifa funcionando para os clientes habilitados e valoração exata para devices com tarifa por faixa.
- **O que já existe:** Hub Metas e Tarifas, modo R$ em cards, TELEMETRY_INFO, All Report e Report Device (PR #161, #175; ED-1389/1390/1391/1405).
- **O que falta:** Conceder tariffs:write à chave usada pelo dashboard (produção respondeu 401) ou mover escrita para JWT; decisão sobre endpoint de valoração no servidor; confirmar se openGoalsPanel precisa de X-Tenant-ID.
- **Dependências:** Configuração de escopo no GCDR por customer.
- **Divergência entre fontes:** O status do RFC ainda diz 'Phase 5 implemented, uncommitted', mas o código do modo R$ está em desenv.
- **Prioridade:** oficial sem registro; sugerida media — sem o escopo o editor de tarifa não salva.
- **Próximo passo verificável:** Verificar os escopos da chave de um shopping piloto e registrar no RFC.
- **Evidências:**
  - rfc `RFC-0241 §Phase 0 findings Q1, §Unresolved 4, 13, 14`
  - pr [#161, #175](https://github.com/gh-myio/myio-js-library/pull/161)
  - jira [ED-1389, ED-1390, ED-1391, ED-1405](https://myio.atlassian.net/browse/ED-1389)

#### LIB-BKL-045 — Modo R$ no dashboard v-5.2.0: export em R$ e validações pendentes

- **Estado:** Parcial · **Natureza:** funcionalidade · **Evidência:** alta (5 correções mergeadas; 1 ticket sem código; 4 validações abertas.)
- **Camadas:** Componente da lib · Widget Shopping v-5.2.0 · Publicação e rollout
- **Responsável:** Victor Hugo da Silva (dev) / Letícia Camargo (QA)
- **Resultado esperado:** Todas as superfícies do dashboard em reais quando o modo R$ está ativo, inclusive exports.
- **O que já existe:** RFC-0241 Parte B (#162) + ED-1389 (#171), ED-1391 (#172), ED-1390 (#175), ED-1405 (#179), ED-1406 (#180) em desenv e no release 0.1.606.
- **O que falta:** ED-1408 (export PDF/XLS/CSV do header da coluna ainda em kWh) e QA ED-1476..1479.
- **Dependências:** Tarifas no GCDR (RFC-0241).
- **Divergência entre fontes:** Quatro tickets 'Itens Novos' com PR mergeado.
- **Prioridade:** oficial Medium (Jira); sugerida media
- **Próximo passo verificável:** Implementar ED-1408; executar as 4 validações; encerrar os 4 tickets já entregues.
- **Evidências:**
  - jira [ED-1408](https://myio.atlassian.net/browse/ED-1408) — Itens Novos, sem commit/PR
  - jira [ED-1390](https://myio.atlassian.net/browse/ED-1390) — Itens Novos × #175 merged
  - jira [ED-1391](https://myio.atlassian.net/browse/ED-1391) — Itens Novos × #172 merged
  - jira [ED-1405](https://myio.atlassian.net/browse/ED-1405) — Itens Novos × #179 merged
  - jira [ED-1406](https://myio.atlassian.net/browse/ED-1406) — Itens Novos × #180 merged
  - jira [ED-1476](https://myio.atlassian.net/browse/ED-1476) — QA
  - pr [#179](https://github.com/gh-myio/myio-js-library/pull/179) — merged 08/12
  - pr [#180](https://github.com/gh-myio/myio-js-library/pull/180) — merged 08/12

#### LIB-BKL-046 — Guia de Metas: fases 2 (snapshot vivo, 'não mostrar novamente') e 3 (reuso no Shopping)

- **Estado:** Decisão pendente · **Natureza:** funcionalidade · **Evidência:** media (Fases marcadas como opcionais no RFC.)
- **Camadas:** Componente da lib · Head Office · Widget Shopping v-5.2.0
- **Responsável:** a definir
- **Resultado esperado:** Tour com card real em dados mock, abertura automática na primeira vez e o mesmo guia no GoalsModal do Shopping.
- **O que já existe:** Fase 1: openMetasGuide com testes de 'sem rede', usado nos controllers UNIQUE.
- **O que falta:** Respostas do PO às 8 perguntas (overlay vs substituição, auto-open, persistência, reuso).
- **Prioridade:** oficial sem registro; sugerida baixa — fase 1 já atende o pedido original.
- **Próximo passo verificável:** Levar as perguntas 2, 3 e 6 ao PO.
- **Evidências:**
  - rfc `RFC-0227 §Open questions, §Adoption / rollout`
  - code `tests/metasGuide.test.ts; tests/metasGuide.nonetwork.test.ts` — fase 1

#### LIB-BKL-047 — ConsumptionTrendPanel: componente da lib e overlay de meta real

- **Estado:** Proposta · **Natureza:** funcionalidade · **Evidência:** media (RFC 'for discussion'; só a showcase mockada existe.)
- **Camadas:** Componente da lib · Showcase e docs · Head Office
- **Responsável:** a definir
- **Resultado esperado:** Fork do gráfico de 7 dias com eixo de unidade consistente, faixa ideal sem clipe e linha de meta do GCDR.
- **O que já existe:** showcase/consumption-trend-panel/ com dados mock.
- **O que falta:** Componente em src/components e export; decisão sobre os indicadores do rodapé em modo agrupado e sobre a fonte da meta (S3 vs API de Goals).
- **Prioridade:** oficial sem registro; sugerida baixa — sem ticket nem compromisso.
- **Próximo passo verificável:** Decidir se a frente segue ou é absorvida pelo RFC-0238 HO.
- **Evidências:**
  - rfc `RFC-0213 §Phased plan, §Unresolved 1 e 7`
  - doc `docs/rfcs/RFC-AUDIT-nao-implementados.md §2.3` — ausência confirmada em julho

### Relatórios/Export (7)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-048 | Bugs e melhorias avulsos de relatórios e UI do dashboard v-5.2.0 | Pronta para iniciar | Highest (ED-1343, ED-1344); demais Medium/Low | alta para ED-1343/1344 (prioridade oficial máxima, na sprint). | Retestar ED-1343/1344 após #129 e #191. |
| LIB-BKL-049 | AllReport: seletor Consolidado/Diário/Horário e seções por device (P1–P5) | Pronta para iniciar | Medium (Jira) | media — P1 resolve a queixa de falta de visão por dia. | Conferir o estado do ED-1013 e iniciar P1. |
| LIB-BKL-050 | Demand Panel v2: liberar escopo reports:write e fechar decisões M0–M3 para release | Bloqueada | sem registro | media — entrega pronta parada por uma configuração de escopo. | Conceder reports:write a um customer interno e rodar o fluxo completo. |
| LIB-BKL-051 | EnergyModal: remover stub de KPI, KPIs e (i) na comparação, novo PDF | Parcial | sem registro | baixa — o stub é um botão visível que só mostra um alert. | Primeira PR: remover o stub e o botão FECHAR, mover o gatilho do CSV para o footer com snapshot test. |
| LIB-BKL-052 | Reports Hub: confirmar release e tratar follow-ups (falha de domínio, tema escuro, relatórios de alarme, hub no v-5.4.0 e HO) | A confirmar | sem registro | baixa — follow-ups sem bloqueio de uso. | Confirmar no TB de produção se o MENU sincronizado já usa o hub. |
| LIB-BKL-053 | Widget Dashboard Geradores Report (QTAs de hospital) | Proposta | sem registro | baixa — parado desde 2026-05-04. | Confirmar com o owner se a frente continua. |
| LIB-BKL-054 | Validações de QA pendentes de entregas já integradas (Demand Panel v2, /summary, menu) | Integrada, falta validar ou publicar | High (ED-1336) | baixa | Executar ou encerrar como obsoletas. |

#### LIB-BKL-048 — Bugs e melhorias avulsos de relatórios e UI do dashboard v-5.2.0

- **Estado:** Pronta para iniciar · **Natureza:** confiabilidade · **Evidência:** baixa (Tickets sem código associado; dois são Highest.)
- **Camadas:** Componente da lib · Widget Shopping v-5.2.0
- **Responsável:** Rodrigo Lago
- **Resultado esperado:** Corrigir: pop-up atrás do modal (ED-1343), tema escuro ilegível no relatório (ED-1344), erros do Relatório Geral em Mogi (ED-1465), filtros avançados de anotações (ED-1353), paleta/UI (ED-1017/1018/1063/1397/1296).
- **O que já existe:** Correlatos já mergeados: #129 (escala de z-index), #134 (ED-1267).
- **O que falta:** Reteste em desenv atual e correção do que persistir.
- **Prioridade:** oficial Highest (ED-1343, ED-1344); demais Medium/Low; sugerida alta para ED-1343/1344 (prioridade oficial máxima, na sprint).
- **Próximo passo verificável:** Retestar ED-1343/1344 após #129 e #191.
- **Evidências:**
  - jira [ED-1343](https://myio.atlassian.net/browse/ED-1343) — Highest
  - jira [ED-1344](https://myio.atlassian.net/browse/ED-1344) — Highest
  - jira [ED-1465](https://myio.atlassian.net/browse/ED-1465)
  - jira [ED-1353](https://myio.atlassian.net/browse/ED-1353)
  - jira [ED-1017](https://myio.atlassian.net/browse/ED-1017)
  - jira [ED-1018](https://myio.atlassian.net/browse/ED-1018)
  - jira [ED-1063](https://myio.atlassian.net/browse/ED-1063)
  - jira [ED-1397](https://myio.atlassian.net/browse/ED-1397)
  - jira [ED-1296](https://myio.atlassian.net/browse/ED-1296)
  - jira [ED-1267](https://myio.atlassian.net/browse/ED-1267) — provável encerrável — #134 merged

#### LIB-BKL-049 — AllReport: seletor Consolidado/Diário/Horário e seções por device (P1–P5)

- **Estado:** Pronta para iniciar · **Natureza:** funcionalidade · **Evidência:** alta
- **Camadas:** Componente da lib · Publicação e rollout · Widget Shopping v-5.2.0
- **Responsável:** a definir (memória do projeto cita Victor; confirmar no Jira)
- **Resultado esperado:** Relatório geral com modo diário em seções colapsáveis por device, PDF/CSV por modo, drill-down horário e filtro de períodos.
- **O que já existe:** AllReportModal com granularidade binária 1d/1h; RFC refinado em roundtable com fases e ACs. Doc RFC-0223 (f9be51d5); AllReportModal.ts com 41 ocorrências de granularidade/Consolidado.
- **O que falta:** As 5 fases; limiares de virtualização e do aviso de tamanho de PDF dependem de profiling. Confirmar aderência aos ACs e encerrar ou completar.
- **Prioridade:** oficial Medium (Jira); sugerida media — P1 resolve a queixa de falta de visão por dia.
- **Próximo passo verificável:** Conferir o estado do ED-1013 e iniciar P1.
- **Evidências:**
  - rfc `RFC-0223 §Delivery phases, §Unresolved questions`
  - code `src/components/premium-modals/report-all/AllReportModal.ts` — sem reportMode
  - jira [ED-1013](https://myio.atlassian.net/browse/ED-1013) — citado na memória do projeto como ticket da frente (Sprint 18); conferir com o agente C
  - commit `f9be51d5` — docs(rfc-0223)

#### LIB-BKL-050 — Demand Panel v2: liberar escopo reports:write e fechar decisões M0–M3 para release

- **Estado:** Bloqueada · **Natureza:** integracao · **Evidência:** alta
- **Camadas:** Componente da lib · Widget Shopping v-5.2.0 · Contraparte GCDR · Publicação e rollout
- **Responsável:** Product (Rodrigo) e GCDR para as decisões (fonte: RFC §13)
- **Resultado esperado:** Card 'Demandas e Telemetrias' habilitado para clientes, enviando jobs ao GCDR e baixando XLSX/CSV/JSON.
- **O que já existe:** Componente, adaptadores e integração MAIN_VIEW/MENU atrás de enabledReportItems.energy_demand_telemetry (default off); API Report Jobs do GCDR em produção (RFC-0075).
- **O que falta:** Escopo reports:write na chave do customer (validate/submit respondem 401); verificar se CUSTOMER_USER lê/grava SERVER_SCOPE no TB (M0-1); modelo de autenticação (O-7); religar a showcase ao componente real; alfa interna.
- **Dependências:** Configuração de chaves no GCDR; decisões de produto O-1, O-2.
- **Divergência entre fontes:** A tabela §11 ainda diz que a API GCDR 'does not exist yet'; a nota rev. 5 do mesmo doc diz que está em produção.
- **Prioridade:** oficial sem registro; sugerida media — entrega pronta parada por uma configuração de escopo.
- **Próximo passo verificável:** Conceder reports:write a um customer interno e rodar o fluxo completo.
- **Evidências:**
  - rfc `RFC-0238 Demand, nota rev. 5 'Deployment blocker', §13, §14`
  - code `src/components/demand-panel-v2/; MAIN_VIEW openDemandPanelV2`

#### LIB-BKL-051 — EnergyModal: remover stub de KPI, KPIs e (i) na comparação, novo PDF

- **Estado:** Parcial · **Natureza:** funcionalidade · **Evidência:** alta
- **Camadas:** Componente da lib · Widget Shopping v-5.2.0 · Head Office
- **Responsável:** a definir
- **Resultado esperado:** Modal de energia com footer premium, CSV preservado byte a byte, KPIs por unidade, lista de devices comparados e PDF com KPIs.
- **O que já existe:** createModalFooter já usado em EnergyModalView.ts.
- **O que falta:** Remover #show-kpis-btn e o alert (linhas 573, 1469); dataset de comparação, KPIs, (i), PDF; snapshot test do CSV; respostas às 7 perguntas abertas.
- **Dependências:** Hook do Energy Chart SDK para imagem do gráfico (pergunta 6).
- **Prioridade:** oficial sem registro; sugerida baixa — o stub é um botão visível que só mostra um alert.
- **Próximo passo verificável:** Primeira PR: remover o stub e o botão FECHAR, mover o gatilho do CSV para o footer com snapshot test.
- **Evidências:**
  - rfc `RFC-0226 §Summary (c), §Open questions, §Recomendação`
  - code `src/components/premium-modals/energy/EnergyModalView.ts:573,1469` — stub vivo

#### LIB-BKL-052 — Reports Hub: confirmar release e tratar follow-ups (falha de domínio, tema escuro, relatórios de alarme, hub no v-5.4.0 e HO)

- **Estado:** A confirmar · **Natureza:** funcionalidade · **Evidência:** media (Fases 1–2 mergeadas; não há registro da sequência de release (fase 3) no doc.)
- **Camadas:** Componente da lib · Widget Shopping v-5.2.0 · Widget Shopping v-5.4.0 · Head Office · Publicação e rollout
- **Responsável:** a definir
- **Resultado esperado:** Hub publicado e sincronizado nos dashboards; aberturas que falham mostram erro com retry; destinos seguem o tema; aba de alarmes implementada ou removida de vez.
- **O que já existe:** openReportsHub na lib e uso em MENU/MAIN_VIEW v-5.2.0 (PR #149).
- **O que falta:** Evidência do smoke test pós-release; C-3 (parar abertura quando o domínio falha); tema escuro nos destinos; handler alarm-report; ED-1340 e ED-1341.
- **Prioridade:** oficial sem registro; sugerida baixa — follow-ups sem bloqueio de uso.
- **Próximo passo verificável:** Confirmar no TB de produção se o MENU sincronizado já usa o hub.
- **Evidências:**
  - rfc `RFC-0239 §9 Release sequence, §11 Follow-ups`
  - pr [#148, #149](https://github.com/gh-myio/myio-js-library/pull/148)
  - jira [ED-1335, ED-1340, ED-1341](https://myio.atlassian.net/browse/ED-1335)

#### LIB-BKL-053 — Widget Dashboard Geradores Report (QTAs de hospital)

- **Estado:** Proposta · **Natureza:** funcionalidade · **Evidência:** media (Ausência inferida por busca em src/thingsboard; o widget pode existir só no TB.)
- **Camadas:** Componente da lib · Centrais / Node-RED
- **Responsável:** a definir
- **Resultado esperado:** Widget TB com visão por QTA, export PDF/XLSX/CSV e edição/remoção de timeseries para admin MyIO.
- **O que já existe:** RFC em draft e investigação operacional em src/NODE-RED/SOUZA-AGUIAR/CENTRAL-GERADOR/.
- **O que falta:** Implementação; decisões sobre unidades, prefixo de asset, eventos startupTime brutos vs filtrados, branch e rollout.
- **Dependências:** Criação da hierarquia de assets no TB.
- **Divergência entre fontes:** A memória do projeto usa 'RFC-0202' para a consolidação deviceTypeConfig; o arquivo RFC-0202 é este widget.
- **Prioridade:** oficial sem registro; sugerida baixa — parado desde 2026-05-04.
- **Próximo passo verificável:** Confirmar com o owner se a frente continua.
- **Evidências:**
  - rfc `RFC-0202 §8 Unresolved Questions 1, 2, 4, 7`

#### LIB-BKL-054 — Validações de QA pendentes de entregas já integradas (Demand Panel v2, /summary, menu)

- **Estado:** Integrada, falta validar ou publicar · **Natureza:** operacao · **Evidência:** media (Tickets de QA em PENDENTE desde outubro com PRs mergeados.)
- **Camadas:** Publicação e rollout
- **Responsável:** Rodrigo Lago / Letícia Camargo
- **Resultado esperado:** Evidência de teste para Demand Panel v2, regressão do /summary por cliente e seta do menu.
- **O que já existe:** PRs #147, #145, #127/#128 mergeados.
- **O que falta:** Execução das validações.
- **Prioridade:** oficial High (ED-1336); sugerida baixa
- **Próximo passo verificável:** Executar ou encerrar como obsoletas.
- **Evidências:**
  - jira [ED-1336](https://myio.atlassian.net/browse/ED-1336) — PENDENTE, High
  - jira [ED-1337](https://myio.atlassian.net/browse/ED-1337) — PENDENTE
  - jira [ED-1268](https://myio.atlassian.net/browse/ED-1268) — Itens Novos
  - jira [ED-1283](https://myio.atlassian.net/browse/ED-1283) — EM REVISÃO

### Head Office (9)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-055 | Lista Geral operacional do Head Office ainda renderiza dados mock | Parcial | sem registro | media — recurso fica atrás de flag desligada por padrão, mas exibiria dados fictícios se ligado. | Confirmar com o backend de alarmes o contrato de stats por device e trocar o mock pelo mapper já usado no grid. |
| LIB-BKL-056 | Liberação dos painéis de Indicadores Operacionais (flag por customer) | Integrada, falta validar ou publicar | sem registro | media — depende de fechar o mock da Lista Geral antes de ligar para clientes. | Ligar a flag em um customer de homologação e registrar o resultado; corrigir o status das RFCs de fase. |
| LIB-BKL-057 | Remover dados fictícios de fábrica dos painéis Energia/Água da lib | A confirmar | sem registro | media — um consumidor que esqueça um parâmetro exibe número falso com aparência real. | Listar consumidores de createEnergyPanel/createWaterPanel e confirmar se algum depende do mock. |
| LIB-BKL-058 | Head Office UNIQUE: contadores de anotações do welcome e painel via GCDR | Bloqueada | sem registro | media — ganho de desempenho direto no welcome. | Obter do GCDR a resposta da Q2 do RFC-0218. |
| LIB-BKL-059 | Head Office — Portfolio Command Center (RFC-0238), seção Dashboard no menu | Em revisão | sem prioridade oficial (PR sem ticket) | media | Decidir se a primeira entrega da RFC-0238 ainda é desejada como está. |
| LIB-BKL-060 | Head Office Sá Cavalcante — divergências de temperatura, conectividade e filtros | A confirmar | High (877, 879, 882) | media | Reteste dirigido no HO atual. |
| LIB-BKL-061 | TemperaturePanel como componente da lib (ou remover a detecção morta) | A confirmar | sem registro | baixa — a funcionalidade existe inline; é consistência de arquitetura. | Decidir: extrair o painel inline para a lib ou fechar a RFC-0119 como substituída. |
| LIB-BKL-062 | Conferir se os feedbacks dos gráficos operacionais foram incorporados | A confirmar | sem registro | baixa — depende da liberação dos painéis operacionais. | Revisão visual no showcase com quem escreveu os feedbacks. |
| LIB-BKL-063 | MYIO Bot no Head Office v5.4.0_UNIQUE (Fase U) | Decisão pendente | sem registro | baixa — depois do piloto no Shopping. | Verificar o tipo da chave GCDR do Head Office sem expor o valor. |

#### LIB-BKL-055 — Lista Geral operacional do Head Office ainda renderiza dados mock

- **Estado:** Parcial · **Natureza:** integracao · **Evidência:** alta
- **Camadas:** Head Office · Componente da lib · Contraparte GCDR
- **Responsável:** a definir
- **Resultado esperado:** Painel "Lista Geral" (RFC-0152 Fase 3) mostra equipamentos reais com disponibilidade/MTBF/MTTR e contagem de alertas vindos da Alarms API.
- **O que já existe:** AlarmService com getAvailability (src/services/alarm/AlarmService.ts:153) e grid operacional alimentado por dados reais (src/thingsboard/MYIO-SIM/v5.2.0_UNIQUE/controller.js:8729). Painel de alarmes (Fase 4) usa AlarmService.
- **O que falta:** switchToOperationalGrid ainda chama generateMockOperationalEquipment() (src/thingsboard/MYIO-SIM/v5.2.0_UNIQUE/controller.js:8332; src/thingsboard/MYIO-SIM/v5.4.0_UNIQUE/controller.js:8497), com comentário "will be replaced with real API data later".
- **Dependências:** Estatística por device no alarms-backend (RFC-0175-AlarmsBackendRequirements e RFC-0175-AlarmsBackendAvailability).
- **Prioridade:** oficial sem registro; sugerida media — recurso fica atrás de flag desligada por padrão, mas exibiria dados fictícios se ligado.
- **Próximo passo verificável:** Confirmar com o backend de alarmes o contrato de stats por device e trocar o mock pelo mapper já usado no grid.
- **Evidências:**
  - code `src/thingsboard/MYIO-SIM/v5.2.0_UNIQUE/controller.js:8332` — mock na Lista Geral
  - rfc `RFC-0175-Implementation-RealData.md "Dependencies & Blockers"` — CORS, credenciais GCDR e GET /stats/by-device listados como Pending em 02/2026
  - rfc `RFC-0152 Open Questions #2` — "Mock data for now; real API integration TBD"

#### LIB-BKL-056 — Liberação dos painéis de Indicadores Operacionais (flag por customer)

- **Estado:** Integrada, falta validar ou publicar · **Natureza:** operacao · **Evidência:** media (Componentes existem e são montados; não há evidência no repo de customer com a flag ligada.)
- **Camadas:** Head Office · Publicação e rollout · Showcase e docs
- **Responsável:** a definir
- **Resultado esperado:** Customers elegíveis com show-indicators-operational-panels=true, painéis validados com dados reais e RFCs de fase atualizadas.
- **O que já existe:** Gate por atributo SERVER_SCOPE (default false) em src/thingsboard/MYIO-SIM/v5.2.0_UNIQUE/controller.js:462-529; componentes AlarmsNotificationsPanel, operational-general-list, operational-dashboard e device-operational-card-grid exportados em src/index.ts.
- **O que falta:** Validação com dados reais, decisão de quais customers recebem, e atualização dos docs: RFC-0152 principal e Phase4/Phase5 ainda dizem "PENDING" apesar de o código existir.
- **Dependências:** A-005
- **Prioridade:** oficial sem registro; sugerida media — depende de fechar o mock da Lista Geral antes de ligar para clientes.
- **Próximo passo verificável:** Ligar a flag em um customer de homologação e registrar o resultado; corrigir o status das RFCs de fase.
- **Evidências:**
  - rfc `RFC-0152-Phase4-AlarmsNotificationsPanel.md / RFC-0152-Phase5-ManagementDashboard.md` — Status PENDING
  - code `src/components/AlarmsNotificationsPanel/, src/components/operational-dashboard/` — implementados

#### LIB-BKL-057 — Remover dados fictícios de fábrica dos painéis Energia/Água da lib

- **Estado:** A confirmar · **Natureza:** confiabilidade · **Evidência:** alta (Os mocks e o aviso no controller foram vistos no código; não foi verificado em quais consumidores o fallback ainda pode aparecer.)
- **Camadas:** Componente da lib · Head Office
- **Responsável:** a definir
- **Resultado esperado:** Sem dados reais, o painel mostra estado vazio/indisponível em vez de shoppings e valores inventados.
- **O que já existe:** EnergyPanelView.ts (linhas 357-426) e WaterPanelView.ts trazem shoppings e consumos de exemplo; o controller UNIQUE passa dados reais e comenta o risco (src/thingsboard/MYIO-SIM/v5.2.0_UNIQUE/controller.js:3672, :8079, :8139).
- **O que falta:** Trocar o fallback mock por estado vazio explícito, ou restringir o mock ao showcase.
- **Prioridade:** oficial sem registro; sugerida media — um consumidor que esqueça um parâmetro exibe número falso com aparência real.
- **Próximo passo verificável:** Listar consumidores de createEnergyPanel/createWaterPanel e confirmar se algum depende do mock.
- **Evidências:**
  - code `src/components/energy-panel/EnergyPanelView.ts:357` — nomes de shoppings em dados de exemplo
  - rfc `RFC-0117 / RFC-0118 / RFC-0132 / RFC-0133` — criação e migração dos painéis

#### LIB-BKL-058 — Head Office UNIQUE: contadores de anotações do welcome e painel via GCDR

- **Estado:** Bloqueada · **Natureza:** migracao · **Evidência:** alta
- **Camadas:** Head Office · Contraparte GCDR
- **Responsável:** a definir
- **Resultado esperado:** Welcome carregando anotações em ~1–2 s por grupo (hoje 11–28 s por shopping, segundo o RFC), com uma chamada listByCustomer por shopping ou uma por subárvore.
- **O que já existe:** fetchAnnotationsMeta ainda monta um orquestrador TB por card; cliente GCDR disponível na lib.
- **O que falta:** Reescrita de fetchAnnotationsMeta, settings, e a resposta do GCDR sobre semântica de subárvore de GET /annotations?customerId.
- **Dependências:** Backfill dos 6 shoppings Sá Cavalcante (B-014); gcdrDeviceId nos devices Soul Malls para o drill-down.
- **Prioridade:** oficial sem registro; sugerida media — ganho de desempenho direto no welcome.
- **Próximo passo verificável:** Obter do GCDR a resposta da Q2 do RFC-0218.
- **Evidências:**
  - rfc `RFC-0221 §Guide-level, §Unresolved 1; RFC-0218 §Unresolved 2`
  - doc `PLANO-MIGRACAO-ANOTACOES-GCDR.md §6 onda 3` — Head Office no fim, depende dos 6 shoppings

#### LIB-BKL-059 — Head Office — Portfolio Command Center (RFC-0238), seção Dashboard no menu

- **Estado:** Em revisão · **Natureza:** funcionalidade · **Evidência:** alta (PR aberto, conteúdo ausente em desenv.)
- **Camadas:** Contraparte GCDR · Contraparte Ingestion · Head Office · Componente da lib
- **Responsável:** rplago (autor do PR)
- **Resultado esperado:** Seção 'Dashboard' no menu do HO v5.4.0_UNIQUE com visão de portfólio.
- **O que já existe:** PR #146 (+2122/-5): utils/portfolio, MenuView, controller v5.4.0_UNIQUE. RFC com plano de 7 fases, 22 critérios de aceite e prévia visual.
- **O que falta:** Review/merge (283 atrás); o controller do HO mudou depois (#189 Demandas, c6a48c12). Fase 0: contratos de produto e dados; 8 decisões (fronteira contábil, método de demanda, governança da taxonomia, armazenamento, serviço de ações, escopo do piloto).
- **Dependências:** Serviços companheiros no GCDR ainda não especificados.
- **Divergência entre fontes:** PR sem ticket; mesmo arquivo de controller alterado por PRs posteriores. Mesmo número do RFC-0238 Demand Panel v2.
- **Prioridade:** oficial sem prioridade oficial (PR sem ticket); sugerida media
- **Próximo passo verificável:** Decidir se a primeira entrega da RFC-0238 ainda é desejada como está.
- **Evidências:**
  - pr [#146](https://github.com/gh-myio/myio-js-library/pull/146) — aberto desde 11/10, sem review
  - pr [#147](https://github.com/gh-myio/myio-js-library/pull/147) — Demand Panel v2 da mesma RFC, merged
  - pr [#189](https://github.com/gh-myio/myio-js-library/pull/189) — painel Demandas no HO v5.4.0, merged 04/12
  - rfc `RFC-0238 HO §16, §18 'decisions to close'`

#### LIB-BKL-060 — Head Office Sá Cavalcante — divergências de temperatura, conectividade e filtros

- **Estado:** A confirmar · **Natureza:** confiabilidade · **Evidência:** baixa (Bugs de mai–jun/2026 sem código associado; o HO mudou muito desde então.)
- **Camadas:** Head Office
- **Responsável:** Rodrigo Lago
- **Resultado esperado:** Médias de temperatura, comparativos e contagens coerentes após filtros.
- **O que já existe:** Nada vinculado; c6a48c12 (10/12) e #189 mexeram no HO v5.4.0.
- **O que falta:** Reteste para saber quais ainda reproduzem.
- **Prioridade:** oficial High (877, 879, 882); sugerida media
- **Próximo passo verificável:** Reteste dirigido no HO atual.
- **Evidências:**
  - jira [ED-877](https://myio.atlassian.net/browse/ED-877) — High
  - jira [ED-879](https://myio.atlassian.net/browse/ED-879) — High
  - jira [ED-882](https://myio.atlassian.net/browse/ED-882) — High
  - jira [ED-880](https://myio.atlassian.net/browse/ED-880) — Low
  - jira [ED-881](https://myio.atlassian.net/browse/ED-881) — Low
  - jira [ED-883](https://myio.atlassian.net/browse/ED-883) — Lowest
  - jira [ED-878](https://myio.atlassian.net/browse/ED-878)
  - jira [ED-864](https://myio.atlassian.net/browse/ED-864) — mapa comparativo

#### LIB-BKL-061 — TemperaturePanel como componente da lib (ou remover a detecção morta)

- **Estado:** A confirmar · **Natureza:** divida-tecnica · **Evidência:** alta
- **Camadas:** Componente da lib · Head Office
- **Responsável:** a definir
- **Resultado esperado:** Painel de temperatura do HO vem da lib, como Energia e Água, ou o código deixa de procurar um símbolo que não existe.
- **O que já existe:** createEnergyPanel/createWaterPanel exportados; temperatura é renderizada inline em switchToTemperaturePanel (src/thingsboard/MYIO-SIM/v5.2.0_UNIQUE/controller.js:8204-8207).
- **O que falta:** createTemperaturePanel não existe em src/components nem em src/index.ts, mas ainda é testado em src/thingsboard/MYIO-SIM/v5.2.0_UNIQUE/controller.js:9205.
- **Prioridade:** oficial sem registro; sugerida baixa — a funcionalidade existe inline; é consistência de arquitetura.
- **Próximo passo verificável:** Decidir: extrair o painel inline para a lib ou fechar a RFC-0119 como substituída.
- **Evidências:**
  - rfc `RFC-0119-TemperaturePanelComponent.md` — Status Draft, 29 checkboxes abertos
  - code `src/thingsboard/MYIO-SIM/v5.2.0_UNIQUE/controller.js:9205` — feature-detect de símbolo inexistente

#### LIB-BKL-062 — Conferir se os feedbacks dos gráficos operacionais foram incorporados

- **Estado:** A confirmar · **Natureza:** funcionalidade · **Evidência:** baixa (Os documentos são avaliações de UX sem critério de aceite; não foram comparados item a item com os componentes.)
- **Camadas:** Componente da lib
- **Responsável:** a definir
- **Resultado esperado:** Timeline MTBF, Equipamentos por Status, Disponibilidade por Período e card de equipamento atendem aos pontos levantados, ou os pontos restantes viram tickets.
- **O que já existe:** Componentes em src/components/operational-dashboard/ (ChartComponents.ts), on-off-timeline-chart e device-operational-card-grid citam as RFCs 0154 a 0157.
- **O que falta:** Rastreamento dos pontos de cada feedback (RFC-0154-feedback, RFC-0155-new-feeback-001, RFC-0156-new-feedback-001, RFC-157).
- **Prioridade:** oficial sem registro; sugerida baixa — depende da liberação dos painéis operacionais.
- **Próximo passo verificável:** Revisão visual no showcase com quem escreveu os feedbacks.
- **Evidências:**
  - rfc `RFC-0154 / RFC-0155 / RFC-0156 / RFC-157 (feedbacks)` — sem status

#### LIB-BKL-063 — MYIO Bot no Head Office v5.4.0_UNIQUE (Fase U)

- **Estado:** Decisão pendente · **Natureza:** integracao · **Evidência:** alta
- **Camadas:** Head Office · Contraparte GCDR
- **Responsável:** a definir
- **Resultado esperado:** Bot no Head Office trocando de empresa ao filtrar um shopping, sem usar chave master.
- **O que já existe:** Lib pronta; nenhum código no controller UNIQUE.
- **O que falta:** Decisão D-2 (qual chave no Head Office); verificar se a chave do HO é de cliente ou master (U-6); alcance da chave da holding sobre os filhos (G-4); mount idempotente.
- **Dependências:** B-038 (mesmas decisões); resposta do GCDR ao G-4.
- **Prioridade:** oficial sem registro; sugerida baixa — depois do piloto no Shopping.
- **Próximo passo verificável:** Verificar o tipo da chave GCDR do Head Office sem expor o valor.
- **Evidências:**
  - rfc `RFC-0242 Action Plan §5, §6 G-4`

### Classificação de devices (4)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-064 | Perfil de Dispositivos — re-hidratar o dashboard após salvar (sem F5) | Em revisão | Medium (Jira) | media | Vincular o #133 ao ED-1395 e revisar. |
| LIB-BKL-065 | RFC-0209 fase 3 — v-5.2.0 e SIM adotarem as funções puras da lib e retirarem as cópias | Bloqueada | sem registro | baixa — risco em produção sem ganho funcional imediato. | Reavaliar depois do merge de B-001. |
| LIB-BKL-066 | Trocar o caminho de produção do classificador para o motor de árvore v2 | Decisão pendente | sem registro | baixa — sem bug aberto atribuído ao v1 depois de 14ad6257. | Gerar a migration snapshot em um customer real e decidir. |
| LIB-BKL-067 | RFC-0230 — reconciliar spec-drift do device product-code | A confirmar | Medium (Jira) | baixa | Conferir e encerrar se resolvido. |

#### LIB-BKL-064 — Perfil de Dispositivos — re-hidratar o dashboard após salvar (sem F5)

- **Estado:** Em revisão · **Natureza:** confiabilidade · **Evidência:** alta (PR aberto com testes; ticket original já concluído e melhoria equivalente aberta.)
- **Camadas:** Widget Shopping v-5.2.0 · Widget Shopping v-5.4.0 · Publicação e rollout
- **Responsável:** Rodrigo Lago
- **Resultado esperado:** Salvar o perfil reclassifica e redesenha colunas na hora; erro 403 do GCDR com mensagem clara.
- **O que já existe:** PR #133 (+348/-30, 2 testes novos).
- **O que falta:** Review/merge (368 commits atrás; mexe em MAIN_VIEW/MENU/TELEMETRY e v-5.4.0).
- **Divergência entre fontes:** ED-983 Concluído × correção nunca mergeada; ED-1395 reabre o mesmo pedido.
- **Prioridade:** oficial Medium (Jira); sugerida media
- **Próximo passo verificável:** Vincular o #133 ao ED-1395 e revisar.
- **Evidências:**
  - jira [ED-983](https://myio.atlassian.net/browse/ED-983) — Concluído em 24/11
  - jira [ED-1395](https://myio.atlassian.net/browse/ED-1395) — Itens Novos — mesma necessidade
  - pr [#133](https://github.com/gh-myio/myio-js-library/pull/133) — aberto desde 29/09, sem review
  - code `MAIN_VIEW v-5.2.0 (origin/desenv)` — emitProvide(..., { force }) ausente

#### LIB-BKL-065 — RFC-0209 fase 3 — v-5.2.0 e SIM adotarem as funções puras da lib e retirarem as cópias

- **Estado:** Bloqueada · **Natureza:** divida-tecnica · **Evidência:** media
- **Camadas:** Componente da lib · Widget Shopping v-5.2.0 · Head Office
- **Responsável:** a definir
- **Resultado esperado:** Uma única implementação testada de extração de metadados, classificação e agregação por status para todas as versões.
- **O que já existe:** Motor em src/components/shopping-dashboard só na worktree (S2).
- **O que falta:** Homologação das fases 1–2 e adoção no v-5.2.0 e nos controllers MYIO-SIM.
- **Dependências:** B-001 em homolog estável.
- **Prioridade:** oficial sem registro; sugerida baixa — risco em produção sem ganho funcional imediato.
- **Próximo passo verificável:** Reavaliar depois do merge de B-001.
- **Evidências:**
  - rfc `RFC-0209 §Phasing, fase 3` — 'separate, post-homolog'

#### LIB-BKL-066 — Trocar o caminho de produção do classificador para o motor de árvore v2

- **Estado:** Decisão pendente · **Natureza:** migracao · **Evidência:** alta
- **Camadas:** Componente da lib · Widget Shopping v-5.2.0
- **Responsável:** a definir
- **Resultado esperado:** Dashboard v-5.2.0 classificando pelo walker de árvore (classificationNodeTree.ts), com editor do modal na mesma estrutura.
- **O que já existe:** Árvore recursiva, walker, liftProfileToTree e validateTree com goldens; produção segue no modelo plano v1.
- **O que falta:** Migration snapshot revisada por humano (a fusão coluna+breakdown muda o resultado de casos como RELOGIO com identifier CAG) e a troca em si.
- **Dependências:** Decisão do mantenedor sobre aceitar a mudança de comportamento.
- **Divergência entre fontes:** O status do RFC-0207 diz v3.2 (store GCDR) 'design only', mas o MAIN_VIEW já usa GCDR como fonte única do perfil ('RFC-0234 v2', controller.js:3358-3619).
- **Prioridade:** oficial sem registro; sugerida baixa — sem bug aberto atribuído ao v1 depois de 14ad6257.
- **Próximo passo verificável:** Gerar a migration snapshot em um customer real e decidir.
- **Evidências:**
  - rfc `RFC-0207 § Implementação 2026-07-23, D-4` — 'motor pronto, produção não trocada'
  - code `src/utils/devices/classificationNodeTree.ts; tests/deviceClassificationProfile.treeWalker.test.ts` — motor e goldens

#### LIB-BKL-067 — RFC-0230 — reconciliar spec-drift do device product-code

- **Estado:** A confirmar · **Natureza:** divida-tecnica · **Evidência:** baixa (Ticket de 26/08; PRs de outubro mudaram o registry.)
- **Camadas:** Componente da lib
- **Responsável:** Rodrigo Lago
- **Resultado esperado:** Registry da lib coerente com a spec de product-code.
- **O que já existe:** #139/#140 (01–02/10): tipo 20 Central, BOX→50, remoção de 16/17.
- **O que falta:** Confirmar se o drift citado (BOX=18, byte 12) ainda existe.
- **Prioridade:** oficial Medium (Jira); sugerida baixa
- **Próximo passo verificável:** Conferir e encerrar se resolvido.
- **Evidências:**
  - jira [ED-1147](https://myio.atlassian.net/browse/ED-1147) — Itens Novos
  - pr [#140](https://github.com/gh-myio/myio-js-library/pull/140) — merged 02/10

### Alarmes (2)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-068 | Paginar o pré-carregamento de alarmes abertos (hoje truncado em 100) | Pronta para iniciar | sem registro | media — erro silencioso de contagem em shoppings com muitos alarmes. | Reusar o laço de páginas do fetch diário no prefetch e testar com customer com mais de 100 alarmes abertos. |
| LIB-BKL-069 | Decidir se o Log de Notificações (sino + log_notify) ainda será construído | Decisão pendente | sem registro | baixa — parte do valor já foi entregue pela RFC-0193 e pelo botão de alarmes. | Autor responde as perguntas da RFC ou a marca como substituída. |

#### LIB-BKL-068 — Paginar o pré-carregamento de alarmes abertos (hoje truncado em 100)

- **Estado:** Pronta para iniciar · **Natureza:** confiabilidade · **Evidência:** alta
- **Camadas:** Widget Shopping v-5.2.0
- **Responsável:** a definir
- **Resultado esperado:** AlarmServiceOrchestrator, badges e aba Alarmes consideram todos os alarmes abertos do customer, mesmo acima de 100.
- **O que já existe:** _prefetchCustomerAlarms faz uma única chamada com limit=100 (src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/MAIN_VIEW/controller.js:5766); o fetch de alarmes do dia (mesmo arquivo, :5721-5751) já percorre páginas.
- **O que falta:** Laço de paginação no prefetch de alarmes abertos; indicação na UI quando houver truncamento.
- **Divergência entre fontes:** O item #2 da mesma lista (bundle nunca invalidado) já foi resolvido pelo refresh periódico da RFC-0193.
- **Prioridade:** oficial sem registro; sugerida media — erro silencioso de contagem em shoppings com muitos alarmes.
- **Próximo passo verificável:** Reusar o laço de páginas do fetch diário no prefetch e testar com customer com mais de 100 alarmes abertos.
- **Evidências:**
  - rfc `RFC-0180 "Unresolved Questions / Deferred Items" #1` — "more than 100 open alarms are silently truncated. A follow-up RFC should add pagination"
  - code `src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/MAIN_VIEW/controller.js:5766` — limit=100, sem paginação

#### LIB-BKL-069 — Decidir se o Log de Notificações (sino + log_notify) ainda será construído

- **Estado:** Decisão pendente · **Natureza:** funcionalidade · **Evidência:** alta
- **Camadas:** Widget Shopping v-5.2.0 · Contraparte GCDR
- **Responsável:** a definir
- **Resultado esperado:** RFC-0192 aprovada com as perguntas respondidas, ou encerrada como coberta pelo que já existe.
- **O que já existe:** Somente o toast de alarme novo/encerrado (RFC-0192 inline + RFC-0193) em src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/MAIN_VIEW/controller.js:5437 e :6025; o HEADER já tem botão de alarmes que abre openAlarmBundleMapModal.
- **O que falta:** NotificationLogManager, atributo log_notify e modal de histórico: zero ocorrências em src/. As perguntas da RFC ("must be answered by the author before implementation") seguem sem resposta.
- **Prioridade:** oficial sem registro; sugerida baixa — parte do valor já foi entregue pela RFC-0193 e pelo botão de alarmes.
- **Próximo passo verificável:** Autor responde as perguntas da RFC ou a marca como substituída.
- **Evidências:**
  - rfc `RFC-0192-NotificationLog.draft.md` — Status "Draft — Pending author review"
  - code `src/ (busca por NotificationLogManager e log_notify)` — 0 ocorrências

### Chamados/OS (2)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-070 | Proxy server-side para o FreshDesk (tirar a API key do navegador) | Proposta | sem registro | alta — credencial de terceiro fica acessível a qualquer usuário do dashboard. | Decidir a hospedagem do proxy e abrir a RFC de follow-up; depois rotacionar a chave atual. |
| LIB-BKL-071 | Validar Chamados/FreshDesk em uso real (checklist da Fase 5 e campos custom) | Integrada, falta validar ou publicar | sem registro | media — funcionalidade já exposta ao usuário; falta fechar a validação. | Executar o checklist da Fase 5 em um customer com chamados habilitados e registrar o resultado na RFC. |

#### LIB-BKL-070 — Proxy server-side para o FreshDesk (tirar a API key do navegador)

- **Estado:** Proposta · **Natureza:** seguranca-permissoes · **Evidência:** alta
- **Camadas:** Widget Shopping v-5.2.0 · Widget Shopping v-5.4.0 · Centrais / Node-RED · Componente da lib
- **Responsável:** a definir
- **Resultado esperado:** Chamadas ao FreshDesk passam por um proxy que anexa a autenticação no servidor; o dashboard não recebe a API key.
- **O que já existe:** FreshdeskClient faz Basic auth direto do browser (src/services/freshdesk/FreshdeskClient.ts:27-29); a chave vem de ctx.settings.freshdeskApiKey e é publicada em window.MyIOUtils (src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/MAIN_VIEW/controller.js:6089-6097).
- **O que falta:** Nó/serviço freshdesk-proxy (RFC-0198 Fase 6) não existe em src/NODE-RED nem em src/; a "follow-up RFC" prometida não foi escrita. O cliente precisa aceitar uma URL de proxy.
- **Dependências:** Decisão de onde hospedar o proxy (Node-RED, microserviço, GCDR).
- **Divergência entre fontes:** RFC-0198 está "Implemented" com Fases 1–4 marcadas, mas Fases 5 e 6 seguem abertas no próprio documento.
- **Prioridade:** oficial sem registro; sugerida alta — credencial de terceiro fica acessível a qualquer usuário do dashboard.
- **Próximo passo verificável:** Decidir a hospedagem do proxy e abrir a RFC de follow-up; depois rotacionar a chave atual.
- **Evidências:**
  - rfc `RFC-0198 Phase 6 (docs/rfcs/RFC-0198-ChamadosTab-FreshDesk.md:514)` — [ ] Node-RED function node freshdesk-proxy
  - rfc `RFC-0198 Unresolved #1` — CORS proxy: Node-RED, microserviço ou rule-chain — sem decisão
  - code `src/services/freshdesk/FreshdeskClient.ts:27` — Basic auth montado no cliente

#### LIB-BKL-071 — Validar Chamados/FreshDesk em uso real (checklist da Fase 5 e campos custom)

- **Estado:** Integrada, falta validar ou publicar · **Natureza:** operacao · **Evidência:** media (Código integrado; não há registro da validação manual nem dos nomes reais dos campos cf_*.)
- **Camadas:** Widget Shopping v-5.2.0 · Showcase e docs · Publicação e rollout
- **Responsável:** a definir
- **Resultado esperado:** Badge de chamados, aba Chamados e criação de ticket (com e sem anexo) validados em dashboard real; nomes de campos custom conferidos na instância FreshDesk.
- **O que já existe:** TicketServiceOrchestrator, TicketsTab e badge integrados (src/components/premium-modals/settings/tickets/, MAIN_VIEW e TELEMETRY v-5.2.0; v-5.4.0 também constrói o orquestrador). Há 2 arquivos de teste que cobrem TicketServiceOrchestrator.
- **O que falta:** Checklist manual da Fase 5 (5 itens) e cenário no showcase main-view-shopping; teste unitário de FreshdeskClient; confirmação de cf_device_identifier/cf_ticket_type/cf_motivo; regra de quem pode abrir chamado.
- **Prioridade:** oficial sem registro; sugerida media — funcionalidade já exposta ao usuário; falta fechar a validação.
- **Próximo passo verificável:** Executar o checklist da Fase 5 em um customer com chamados habilitados e registrar o resultado na RFC.
- **Evidências:**
  - rfc `RFC-0198 Phase 5 (linhas 502-510) e Unresolved #2-#4`
  - code `src/services/freshdesk/FreshdeskClient.ts` — cf_device_identifier usado em 10 pontos

### Temperatura (4)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-072 | Corrigir limiar de offline no Head Office (delayMins 1440*60) | Pronta para iniciar | sem registro | alta — correção pequena que hoje pode mascarar devices parados. | Confirmar a unidade de delayMins em calculateDeviceStatusMasterRules e corrigir nos dois controllers UNIQUE. |
| LIB-BKL-073 | Ativar e validar a detecção de offline de temperatura via Data Apps API | Integrada, falta validar ou publicar | sem registro | media — uma chamada por sensor sem limitador pode pesar em shoppings grandes. | Medir em um customer com 60+ sensores e decidir default e limitador. |
| LIB-BKL-074 | Temperatura v-5.2.0 — fallback para dado do ThingsBoard quando a API falha em massa | Em revisão | sem prioridade oficial (PR sem ticket) | media | Criar/vincular ticket e revisar. |
| LIB-BKL-075 | Temperatura — Tabela Temp V5 / MAN4 (Souza Aguiar) e offsets | Integrada, falta validar ou publicar | High (ED-1238) / Medium | media | Validar e encerrar ED-1238/1351; triagem de ED-1323. |

#### LIB-BKL-072 — Corrigir limiar de offline no Head Office (delayMins 1440*60)

- **Estado:** Pronta para iniciar · **Natureza:** confiabilidade · **Evidência:** media (O valor e o comentário divergem no código; não foi reproduzido em runtime nem confirmada a unidade esperada pela função.)
- **Camadas:** Head Office
- **Responsável:** a definir
- **Resultado esperado:** Device sem telemetria há mais de 24 h aparece como offline.
- **O que já existe:** calculateDeviceStatusMasterRules é chamado com delayMins: 1440 * 60 e comentário "24 hours" (src/thingsboard/MYIO-SIM/v5.2.0_UNIQUE/controller.js:10379; src/thingsboard/MYIO-SIM/v5.4.0_UNIQUE/controller.js:10604).
- **O que falta:** Ajustar para 1440 (minutos) ou para o limiar por perfil, e cobrir com teste.
- **Prioridade:** oficial sem registro; sugerida alta — correção pequena que hoje pode mascarar devices parados.
- **Próximo passo verificável:** Confirmar a unidade de delayMins em calculateDeviceStatusMasterRules e corrigir nos dois controllers UNIQUE.
- **Evidências:**
  - code `src/thingsboard/MYIO-SIM/v5.2.0_UNIQUE/controller.js:10379` — 1440*60 minutos equivale a 60 dias
  - rfc `RFC-0110 / RFC-0189` — regra de status e detecção de offline
  - pr [#87](https://github.com/gh-myio/myio-js-library/pull/87) — port de temperatura no HO; vínculo vem de nota do projeto, conferir com agente C

#### LIB-BKL-073 — Ativar e validar a detecção de offline de temperatura via Data Apps API

- **Estado:** Integrada, falta validar ou publicar · **Natureza:** operacao · **Evidência:** media
- **Camadas:** Widget Shopping v-5.2.0 · Head Office · Contraparte Ingestion · Publicação e rollout
- **Responsável:** a definir
- **Resultado esperado:** Setting enableTemperatureApiDataFetch ligado onde fizer sentido, com volume de chamadas controlado.
- **O que já existe:** Setting (default false) e override de lastTelemetryTs implementados em src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/MAIN_VIEW/controller.js (:10225, :11170) e nos controllers UNIQUE.
- **O que falta:** Respostas às 3 Unresolved Questions (o token autoriza /devices/:id/temperature? limite de concorrência? deep=0/1) e registro de em quais dashboards o gate foi ligado.
- **Dependências:** Ingestion/Data Apps API (rate limit; endpoint bulk de temperatura é possibilidade futura).
- **Prioridade:** oficial sem registro; sugerida media — uma chamada por sensor sem limitador pode pesar em shoppings grandes.
- **Próximo passo verificável:** Medir em um customer com 60+ sensores e decidir default e limitador.
- **Evidências:**
  - rfc `RFC-0189 Unresolved Questions` — Status ainda "Proposed — awaiting approval"
  - code `src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/MAIN_VIEW/controller.js:10225` — RFC-0188/0189 implementadas

#### LIB-BKL-074 — Temperatura v-5.2.0 — fallback para dado do ThingsBoard quando a API falha em massa

- **Estado:** Em revisão · **Natureza:** confiabilidade · **Evidência:** alta (PR aberto, conteúdo ausente em desenv.)
- **Camadas:** Widget Shopping v-5.2.0 · Showcase e docs · Contraparte Ingestion
- **Responsável:** rplago (autor do PR)
- **Resultado esperado:** Setting temperatureApiFallbackThresholdPercent (default 90) e cenário de teste TS-001.
- **O que já existe:** PR #142 (+313/-8).
- **O que falta:** Review/merge; ticket.
- **Dependências:** enableTemperatureApiDataFetch (RFC-0189).
- **Divergência entre fontes:** PR sem ticket.
- **Prioridade:** oficial sem prioridade oficial (PR sem ticket); sugerida media
- **Próximo passo verificável:** Criar/vincular ticket e revisar.
- **Evidências:**
  - pr [#142](https://github.com/gh-myio/myio-js-library/pull/142) — aberto desde 06/10, sem review
  - branch `feat/temperature-api-fallback-ts001@eccc423d` — 332 commits atrás

#### LIB-BKL-075 — Temperatura — Tabela Temp V5 / MAN4 (Souza Aguiar) e offsets

- **Estado:** Integrada, falta validar ou publicar · **Natureza:** confiabilidade · **Evidência:** media (Correções mergeadas com tickets ainda PENDENTE; um bug sem código.)
- **Camadas:** Centrais / Node-RED · Widget Shopping v-5.2.0 · Publicação e rollout
- **Responsável:** Rodrigo Lago
- **Resultado esperado:** Interpolação respeitando o limite, filtros da MAN4 funcionando, offset de temperatura aplicado, QA pós-adjustmentSince.
- **O que já existe:** PR #135 (ED-1235/1238/1239) e #144 (offset) mergeados.
- **O que falta:** QA ED-1219; bug ED-1323 (filtros MAN4) sem evidência; deploy manual nas centrais não verificável.
- **Dependências:** Deploy nas centrais.
- **Prioridade:** oficial High (ED-1238) / Medium; sugerida media
- **Próximo passo verificável:** Validar e encerrar ED-1238/1351; triagem de ED-1323.
- **Evidências:**
  - jira [ED-1238](https://myio.atlassian.net/browse/ED-1238) — PENDENTE × #135 merged
  - jira [ED-1219](https://myio.atlassian.net/browse/ED-1219) — PENDENTE
  - jira [ED-1323](https://myio.atlassian.net/browse/ED-1323) — Itens Novos
  - jira [ED-1351](https://myio.atlassian.net/browse/ED-1351) — PENDENTE × #144 merged
  - pr [#135](https://github.com/gh-myio/myio-js-library/pull/135) — merged 30/09
  - pr [#144](https://github.com/gh-myio/myio-js-library/pull/144) — merged 09/10

### Água (1)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-076 | Taboão — pacote de 4 alterações (poços, retrolavagem, cards virtuais, tarifação) | Parcial | High (ED-1361..1365) | media — conferir fatia a fatia o que já pode ser encerrado. | Confrontar os critérios de ED-1362/1363/1364 com o que foi mergeado e isolar o que falta da fatia 4. |

#### LIB-BKL-076 — Taboão — pacote de 4 alterações (poços, retrolavagem, cards virtuais, tarifação)

- **Estado:** Parcial · **Natureza:** funcionalidade · **Evidência:** media (Vários PRs mergeados; nenhum ticket do pacote foi movido; a fatia 4 não tem evidência completa.)
- **Camadas:** Componente da lib · Widget Shopping v-5.2.0 · Publicação e rollout · Contraparte GCDR
- **Responsável:** Rodrigo Lago (assignee); QA Letícia Camargo
- **Resultado esperado:** Automação dos poços, card de retrolavagem, cards virtuais por CSV e tarifação dos lojistas com extrato por loja.
- **O que já existe:** PRs #155, #157, #158, #160, #165, #166, #167 em desenv (poços/cisternas, manuais, retrolavagem, onDestroy); tarifas e modo R$ via RFC-0241 (#161/#162).
- **O que falta:** Extrato por loja (PDF + planilha) da fatia 4 — sem evidência; bug ED-1374 (classificação CISTERNA); melhoria ED-1376; QA ED-1377/1480/1481.
- **Divergência entre fontes:** Seis tickets 'Itens Novos' com entregas mergeadas; ED-1366 (subtarefa de dev) já está Concluído.
- **Prioridade:** oficial High (ED-1361..1365); sugerida media — conferir fatia a fatia o que já pode ser encerrado.
- **Próximo passo verificável:** Confrontar os critérios de ED-1362/1363/1364 com o que foi mergeado e isolar o que falta da fatia 4.
- **Evidências:**
  - jira [ED-1361](https://myio.atlassian.net/browse/ED-1361) — pai, High
  - jira [ED-1362](https://myio.atlassian.net/browse/ED-1362) — fatia 1
  - jira [ED-1363](https://myio.atlassian.net/browse/ED-1363) — fatia 2
  - jira [ED-1364](https://myio.atlassian.net/browse/ED-1364) — fatia 3
  - jira [ED-1365](https://myio.atlassian.net/browse/ED-1365) — fatia 4
  - jira [ED-1374](https://myio.atlassian.net/browse/ED-1374) — bug
  - jira [ED-1377](https://myio.atlassian.net/browse/ED-1377) — QA em andamento
  - pr [#155](https://github.com/gh-myio/myio-js-library/pull/155) — merged 27/10
  - pr [#165](https://github.com/gh-myio/myio-js-library/pull/165) — merged 09/11
  - pr [#167](https://github.com/gh-myio/myio-js-library/pull/167) — merged 08/12

### BAS (4)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-077 | BAS Melicidade — status inconsistente e falha de acionamento/agendamento (Deck Iluminação) | A confirmar | Highest (ED-834, ED-838) | alta — prioridade máxima oficial sem movimento há ~3 meses. | Reproduzir o bug em desenv atual e decidir sobre o #103. |
| LIB-BKL-078 | OnOffDeviceModal (BAS): timeline cai em dados mock | A confirmar | sem registro | media — dado fictício em tela de controle de equipamento é arriscado. | Verificar no MAIN_BAS se o fallback é atingível e substituí-lo por estado vazio. |
| LIB-BKL-079 | BAS — entrada de Relatórios (Reports Hub RFC-0239) no MAIN_BAS | Em revisão | Medium (Jira) | media | Re-review do #151. |
| LIB-BKL-080 | BAS — backlog funcional (grupos, agendamento, logs, alarmes) e bugs de tanque/tema | Pronta para iniciar | Medium (maioria) / Low (ED-1041) | baixa | Reteste de ED-1040/1041 em desenv; deduplicar ED-930/931. |

#### LIB-BKL-077 — BAS Melicidade — status inconsistente e falha de acionamento/agendamento (Deck Iluminação)

- **Estado:** A confirmar · **Natureza:** confiabilidade · **Evidência:** media (Ticket Highest parado; PR de julho sem descrição nem review.)
- **Camadas:** Componente da lib · Centrais / Node-RED · Publicação e rollout
- **Responsável:** Rodrigo Lago (ED-834) / Victor Hugo da Silva (ED-838 e PR)
- **Resultado esperado:** Status correto e acionamento/agendamento funcionando no ambiente Deck Iluminação.
- **O que já existe:** PR #103 (feat/ED-834): centralId configurável no MAIN_BAS e ajustes no AmbienteGroupModal (+951/-8 efetivos).
- **O que falta:** Confirmar se o #103 ainda resolve o bug e se é mergeável de fato; ED-838 sem código.
- **Dependências:** Central/Node-RED da unidade.
- **Divergência entre fontes:** Prioridade Highest × nenhuma atividade desde setembro.
- **Prioridade:** oficial Highest (ED-834, ED-838); sugerida alta — prioridade máxima oficial sem movimento há ~3 meses.
- **Próximo passo verificável:** Reproduzir o bug em desenv atual e decidir sobre o #103.
- **Evidências:**
  - jira [ED-834](https://myio.atlassian.net/browse/ED-834) — PENDENTE, Highest, sem atualização desde 22/09
  - jira [ED-838](https://myio.atlassian.net/browse/ED-838) — Itens Novos, Highest
  - pr [#103](https://github.com/gh-myio/myio-js-library/pull/103) — aberto desde 03/07, 100 commits listados, corpo vazio

#### LIB-BKL-078 — OnOffDeviceModal (BAS): timeline cai em dados mock

- **Estado:** A confirmar · **Natureza:** integracao · **Evidência:** media (Há caminho de fetch real e fallback mock; não foi verificado quando o fallback ocorre em uso real.)
- **Camadas:** Componente da lib
- **Responsável:** a definir
- **Resultado esperado:** Timeline liga/desliga mostra telemetria real ou estado vazio.
- **O que já existe:** Modal implementado e usado por MAIN_BAS (src/components/premium-modals/on-off-device/).
- **O que falta:** OnOffDeviceModalView.ts:516-543 e :1012-1017 usam generateMockOnOffTimelineData como fallback ("will be replaced by real data"). A RFC-0167 deixa em aberto os métodos RPC e onde guardar agendas.
- **Prioridade:** oficial sem registro; sugerida media — dado fictício em tela de controle de equipamento é arriscado.
- **Próximo passo verificável:** Verificar no MAIN_BAS se o fallback é atingível e substituí-lo por estado vazio.
- **Evidências:**
  - code `src/components/premium-modals/on-off-device/OnOffDeviceModalView.ts:516` — fallback mock
  - rfc `RFC-0167 Unresolved Questions` — Status Draft, 20 checkboxes

#### LIB-BKL-079 — BAS — entrada de Relatórios (Reports Hub RFC-0239) no MAIN_BAS

- **Estado:** Em revisão · **Natureza:** funcionalidade · **Evidência:** alta (PR com changes requested e commit de resposta sem re-review.)
- **Camadas:** Componente da lib · Publicação e rollout
- **Responsável:** Victor Hugo da Silva
- **Resultado esperado:** Item 'Relatórios' no menu lateral do BAS abrindo o Reports Hub da lib, preservando relatórios por device.
- **O que já existe:** PR #151 (3 commits, +634/-6); Reports Hub da lib já em desenv (#149).
- **O que falta:** Re-review, rebase (268 atrás) e merge.
- **Prioridade:** oficial Medium (Jira); sugerida media
- **Próximo passo verificável:** Re-review do #151.
- **Evidências:**
  - jira [ED-1347](https://myio.atlassian.net/browse/ED-1347) — Em Andamento
  - pr [#151](https://github.com/gh-myio/myio-js-library/pull/151) — CHANGES_REQUESTED 20/10; commit 'address review feedback' 20/10
  - pr [#150](https://github.com/gh-myio/myio-js-library/pull/150) — antecessor, fechado sem merge

#### LIB-BKL-080 — BAS — backlog funcional (grupos, agendamento, logs, alarmes) e bugs de tanque/tema

- **Estado:** Pronta para iniciar · **Natureza:** funcionalidade · **Evidência:** baixa (Tickets sem atividade desde 22/09 e sem código associado.)
- **Camadas:** Componente da lib
- **Responsável:** Victor Hugo da Silva / Rodrigo Lago
- **Resultado esperado:** Tela de grupo Iluminação+Seletora, agendamento em grupo/feriado, logs de acionamento, alarmes; correções de card de tanque e tema.
- **O que já existe:** Nada localizado para ED-926..931. Bugs de tanque podem ter sido cobertos por #132/#160/#173.
- **O que falta:** Implementação; decisão do PRESENTATION MODE (ED-1218).
- **Divergência entre fontes:** ED-930 e ED-931 têm o mesmo título.
- **Prioridade:** oficial Medium (maioria) / Low (ED-1041); sugerida baixa
- **Próximo passo verificável:** Reteste de ED-1040/1041 em desenv; deduplicar ED-930/931.
- **Evidências:**
  - jira [ED-926](https://myio.atlassian.net/browse/ED-926)
  - jira [ED-927](https://myio.atlassian.net/browse/ED-927)
  - jira [ED-928](https://myio.atlassian.net/browse/ED-928)
  - jira [ED-929](https://myio.atlassian.net/browse/ED-929)
  - jira [ED-930](https://myio.atlassian.net/browse/ED-930) — título idêntico ao ED-931
  - jira [ED-1040](https://myio.atlassian.net/browse/ED-1040) — possível encerrável
  - jira [ED-1041](https://myio.atlassian.net/browse/ED-1041) — possível encerrável
  - jira [ED-1217](https://myio.atlassian.net/browse/ED-1217)
  - jira [ED-1218](https://myio.atlassian.net/browse/ED-1218) — decisão

### Centrais/Node-RED (5)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-081 | Campinas: concluir a migração para a central Subestação Principal (ED-1440) | Em implementação | High (Jira ED-1440) | alta — medidores de água sem dado no painel do cliente. | Fechar com o Ingestion a junção do histórico por par de ingestionId, usando os snapshots de 02/12 a 07/12. |
| LIB-BKL-082 | Mogi Shopping: pendências pós-provisionamento da central (clamp/TC, slaves de origem incerta, manual) | A confirmar | sem registro | media — o teto de 50 A distorce a agregação horária de cargas grandes. | Confirmar se o provisionamento foi executado e registrar data e resultado no manual. |
| LIB-BKL-083 | Obramax São Gonçalo: confirmar instalação do contrib Modbus e tornar permanente a permissão da porta serial | A confirmar | sem registro | media — chmod manual se perde no reboot. | Conferir o estado do ED-1299 e completar o registro do §11. |
| LIB-BKL-084 | Centrais / Node-RED — configurações e investigações em aberto | Em implementação | Highest (ED-1334, ED-1425) | media | Atualizar status de ED-1334 e ED-1425. |
| LIB-BKL-085 | Manual das centrais: pré-setup da central Capim Dourado 2.0 e lacunas de cadastro | A confirmar | sem registro | baixa — documentação operacional. | Conferir se o Capim Dourado 2.0 já recebeu o pré-setup e atualizar a linha. |

#### LIB-BKL-081 — Campinas: concluir a migração para a central Subestação Principal (ED-1440)

- **Estado:** Em implementação · **Natureza:** operacao · **Evidência:** alta (Estado lido no ED-1440 (20 comentários até 07/12); nada depois dessa data foi verificado.)
- **Camadas:** Centrais / Node-RED · Contraparte Ingestion · Contraparte GCDR
- **Responsável:** Rodrigo Lago (responsável do ED-1440)
- **Resultado esperado:** Todos os medidores do Campinas lendo pela central nova, com histórico contínuo no painel e sem devices sobrando das centrais antigas.
- **O que já existe:** 229 slaves provisionados na central nova; no ThingsBoard o device antigo assumiu o nome novo e recebeu os ids novos de Ingestion e GCDR (temperatura, água, caixas d'água e parte da energia); 158 sobras apagadas; histórico copiado no ThingsBoard para os 5 medidores com dois devices.
- **O que falta:** Juntar no Ingestion o histórico dos ingestionId antigos nos novos; 21 medidores sem comunicação e 11 hidrômetros sem pulso (campo); deploy do fix do nó de infravermelho no Node-RED e envio dos pulsos de água ao ThingsBoard; decidir o destino das centrais antigas no ThingsBoard e no GCDR; CENTRAL_UUID no environment.
- **Dependências:** Sessão do Ingestion para a junção do histórico; equipe de campo; ED-1437 (LUC de 26 devices) e ED-1463 (árvore GCDR).
- **Divergência entre fontes:** O runbook no repo ainda fala em 97 slaves sem device no ThingsBoard (02/12); o ED-1440 mostra que isso foi resolvido em 02/12 à noite. O doc de correção de ingestionId por SQL (maio/2026) não registra execução.
- **Prioridade:** oficial High (Jira ED-1440); sugerida alta — medidores de água sem dado no painel do cliente.
- **Próximo passo verificável:** Fechar com o Ingestion a junção do histórico por par de ingestionId, usando os snapshots de 02/12 a 07/12.
- **Evidências:**
  - jira [ED-1440](https://myio.atlassian.net/browse/ED-1440) — descrição e 20 comentários, último em 07/12/2026
  - jira [ED-1437](https://myio.atlassian.net/browse/ED-1437) — LUC de 26 devices e 8 divergências
  - jira [ED-1463](https://myio.atlassian.net/browse/ED-1463) — árvore GCDR reduzida à central nova
  - doc `src/NODE-RED/CAMPINAS/campinas_shopping_subestac_ao_principal/RUNBOOK-RECARREGAR-SLAVES.md` — runbook de 02/12, desatualizado em relação ao ticket
  - doc `docs/ESTRATEGIA-fix-ingestionId-sql.md` — estratégia de maio/2026 sem registro de execução

#### LIB-BKL-082 — Mogi Shopping: pendências pós-provisionamento da central (clamp/TC, slaves de origem incerta, manual)

- **Estado:** A confirmar · **Natureza:** operacao · **Evidência:** media (O runbook não tem registro de execução; o manual ainda pede atualização.)
- **Camadas:** Centrais / Node-RED
- **Responsável:** a definir
- **Resultado esperado:** Clamp correto por medidor (sem teto de 50 A cortando picos de entrada, trafo e motores) e cadastro conferido.
- **O que já existe:** Runbook de provisionamento com provision_central v5.7.
- **O que falta:** Levantar o TC de cada medidor e ajustar clamp_type; confirmar a origem dos slaves 174/175; atualizar a seção Mogi do manual; copiar o backup de /tmp.
- **Dependências:** Levantamento em campo dos TCs.
- **Prioridade:** oficial sem registro; sugerida media — o teto de 50 A distorce a agregação horária de cargas grandes.
- **Próximo passo verificável:** Confirmar se o provisionamento foi executado e registrar data e resultado no manual.
- **Evidências:**
  - doc `src/NODE-RED/MOGI_SHOPPING/CENTRAL-MOGI/RUNBOOK-PROVISION-DEVICES.md §5–§6`

#### LIB-BKL-083 — Obramax São Gonçalo: confirmar instalação do contrib Modbus e tornar permanente a permissão da porta serial

- **Estado:** A confirmar · **Natureza:** operacao · **Evidência:** media (O registro de execução de 30/09/2026 está truncado ('resultado da verificação não registrado').)
- **Camadas:** Centrais / Node-RED
- **Responsável:** a definir
- **Resultado esperado:** Modbus lendo de forma estável após reboot.
- **O que já existe:** Pacote instalado e package.json corrigido em 30/09/2026.
- **O que falta:** Resultado da verificação do §8; descobrir como Jacarepaguá mantém a porta em 0666 e replicar.
- **Prioridade:** oficial sem registro; sugerida media — chmod manual se perde no reboot.
- **Próximo passo verificável:** Conferir o estado do ED-1299 e completar o registro do §11.
- **Evidências:**
  - doc `src/NODE-RED/OBRAMAX/SAO-GONCALO/RUNBOOK-MODBUS-CONTRIB-INSTALL.md §1.2, §11`
  - jira [ED-1299](https://myio.atlassian.net/browse/ED-1299)

#### LIB-BKL-084 — Centrais / Node-RED — configurações e investigações em aberto

- **Estado:** Em implementação · **Natureza:** operacao · **Evidência:** baixa (Trabalho operacional; o repo só guarda docs/dumps, não inspecionados por segurança.)
- **Camadas:** Centrais / Node-RED
- **Responsável:** Victor Hugo da Silva (1328/1334/1119), Rodrigo Lago
- **Resultado esperado:** Central de ENTRADA da Ilha configurada; causa do triggered=true indevido (Campinas); validação da Telemetry Query API; migração Campinas e ajuste West Plaza.
- **O que já existe:** Docs/runbooks recentes: b3d67339 (Campinas, 07/12), 3a7b0016 (West Plaza, 09/12).
- **O que falta:** Conclusão das atividades; nada verificável por git.
- **Prioridade:** oficial Highest (ED-1334, ED-1425); sugerida media
- **Próximo passo verificável:** Atualizar status de ED-1334 e ED-1425.
- **Evidências:**
  - jira [ED-1328](https://myio.atlassian.net/browse/ED-1328) — Em Andamento
  - jira [ED-1334](https://myio.atlassian.net/browse/ED-1334) — Em Andamento, Highest
  - jira [ED-1119](https://myio.atlassian.net/browse/ED-1119)
  - jira [ED-1425](https://myio.atlassian.net/browse/ED-1425) — Highest — título indica fix já feito
  - jira [ED-1440](https://myio.atlassian.net/browse/ED-1440) — High
  - jira [ED-1506](https://myio.atlassian.net/browse/ED-1506)

#### LIB-BKL-085 — Manual das centrais: pré-setup da central Capim Dourado 2.0 e lacunas de cadastro

- **Estado:** A confirmar · **Natureza:** operacao · **Evidência:** baixa (Anotações no manual sem data de conclusão; podem já estar resolvidas.)
- **Camadas:** Centrais / Node-RED · Showcase e docs
- **Responsável:** a definir
- **Resultado esperado:** Manual sem marcações de pendência vencidas.
- **O que já existe:** Manual atualizado em 2026-12-09.
- **O que falta:** Pré-setup da central nova do Capim Dourado (substituída em 2026-07-30 sem restauração de banco); holding de Taboão e Mogi não informada; captura de schemas do §8.5.
- **Prioridade:** oficial sem registro; sugerida baixa — documentação operacional.
- **Próximo passo verificável:** Conferir se o Capim Dourado 2.0 já recebeu o pré-setup e atualizar a linha.
- **Evidências:**
  - doc `src/NODE-RED/GLOBAL_INFO/manual-centrais-linix-orangepi.md linhas 92, 170, 178, 307, 992`

### Build/Release/Qualidade (4)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-086 | Dashboard Watchdog: serviço Playwright que verifica se os dashboards de produção renderizam | Proposta | sem registro | media — o incidente de origem só foi achado por acaso. | Definir a conta de serviço do ThingsBoard e seu papel. |
| LIB-BKL-087 | Gate de tamanho de bundle fora da realidade e 5 arquivos de teste falhando na linha de base | Decisão pendente | Medium (Jira) | media — um check permanentemente vermelho deixa de sinalizar regressão. | Decidir o destino do size-check e abrir correção dos 5 arquivos de teste. |
| LIB-BKL-088 | Referência de release: branch main parada e sync de widgets sem rastro | Decisão pendente | sem prioridade oficial (sem ticket) | media — afeta a leitura de 'em produção' de todos os outros itens. | Decisão do responsável pelo repo. |
| LIB-BKL-089 | InfoTooltip — hover passivo, clique interativo | A confirmar | sem prioridade oficial (PR sem ticket) | baixa | Decidir a base correta. |

#### LIB-BKL-086 — Dashboard Watchdog: serviço Playwright que verifica se os dashboards de produção renderizam

- **Estado:** Proposta · **Natureza:** confiabilidade · **Evidência:** alta
- **Camadas:** Publicação e rollout
- **Responsável:** a definir
- **Resultado esperado:** Container que visita cada dashboard a cada N minutos e alerta no Slack quando o overlay de carregamento não sai ou há erro crítico de console.
- **O que já existe:** Design com 12 decisões de roundtable; motivado pelo incidente Melicidade de 2026-09-21.
- **O que falta:** tools/dashboard-watchdog/ inteiro; conta de serviço no TB e permissão mínima; contrato de login; origem da lista de dashboards; ferramenta de uptime externa; retenção de screenshots.
- **Dependências:** Input de ops/segurança.
- **Prioridade:** oficial sem registro; sugerida media — o incidente de origem só foi achado por acaso.
- **Próximo passo verificável:** Definir a conta de serviço do ThingsBoard e seu papel.
- **Evidências:**
  - rfc `RFC-0235 §Unresolved questions`

#### LIB-BKL-087 — Gate de tamanho de bundle fora da realidade e 5 arquivos de teste falhando na linha de base

- **Estado:** Decisão pendente · **Natureza:** divida-tecnica · **Evidência:** alta (Números vêm do log de verificação do plano v-5.4.0; não reexecutei build nem testes.)
- **Camadas:** Componente da lib · Publicação e rollout
- **Responsável:** Rodrigo Lago
- **Resultado esperado:** Verificação de tamanho que reflita o bundle real e suíte de testes verde em desenv.
- **O que já existe:** scripts/size-check.js com limites de 50/60/25 KB contra bundles de 6,5–7,9 MB; 25 testes falhando em deviceStatus, format, deviceStatusMyTest, myio-bot/widget.access e utils/deviceClassification. Arquivos existem em desenv sem a correção identificável.
- **O que falta:** Decidir entre re-basear ou remover o gate; corrigir ou remover os testes vermelhos; atualizar os limites citados no CLAUDE.md. As duas correções.
- **Divergência entre fontes:** CLAUDE.md declara limites 'enforced' que o script reprova há meses.
- **Prioridade:** oficial Medium (Jira); sugerida media — um check permanentemente vermelho deixa de sinalizar regressão.
- **Próximo passo verificável:** Decidir o destino do size-check e abrir correção dos 5 arquivos de teste.
- **Evidências:**
  - worktree `v540-widget-migration-plan.md §6 Verification log, §9 pergunta 4`
  - rfc `RFC-0236 §Unresolved Q-SIZE; RFC-0239 §11`
  - jira [ED-1341](https://myio.atlassian.net/browse/ED-1341) — bundle-size guard
  - doc `docs/rfcs/RFC-AUDIT-nao-implementados.md §2.1 D-2`
  - jira [ED-1340](https://myio.atlassian.net/browse/ED-1340)
  - code `scripts/check-bundle-size.mjs, scripts/size-check.js` — limites documentados no CLAUDE.md (≤50/60/25 KB) não refletem o bundle atual, segundo o ticket

#### LIB-BKL-088 — Referência de release: branch main parada e sync de widgets sem rastro

- **Estado:** Decisão pendente · **Natureza:** operacao · **Evidência:** alta (Fatos de git/npm diretos.)
- **Camadas:** Publicação e rollout
- **Responsável:** a definir
- **Resultado esperado:** Uma referência inequívoca do que está publicado e do que está em produção no ThingsBoard.
- **O que já existe:** Releases saem de desenv (tag v0.1.606 = npm latest). main está em 53583609 (27/02), 1239 commits atrás. dist-tag homolog parado em 0.1.563-homolog.0.
- **O que falta:** Definir o papel de main (atualizar, arquivar ou documentar) e algum registro do sync manual dos widgets (há runbook de sync no PR #131).
- **Divergência entre fontes:** CLAUDE.md do repo diz 'Main branch: main' e versão 0.1.413; a prática é release direto de desenv em 0.1.606.
- **Prioridade:** oficial sem prioridade oficial (sem ticket); sugerida media — afeta a leitura de 'em produção' de todos os outros itens.
- **Próximo passo verificável:** Decisão do responsável pelo repo.
- **Evidências:**
  - commit `fa0de6d5` — chore(release): 0.1.606
  - branch `origin/main@53583609` — sem merges desde 27/02/2026
  - pr [#136](https://github.com/gh-myio/myio-js-library/pull/136) — PR aberto contra main
  - pr [#131](https://github.com/gh-myio/myio-js-library/pull/131) — runbook de sync de widgets TB, merged 28/09

#### LIB-BKL-089 — InfoTooltip — hover passivo, clique interativo

- **Estado:** A confirmar · **Natureza:** confiabilidade · **Evidência:** media (PR contra main; arquivo mudou de pasta em desenv.)
- **Camadas:** Componente da lib
- **Responsável:** rplago (autor do PR)
- **Resultado esperado:** Tooltip de hover não captura o ponteiro sobre vizinhos.
- **O que já existe:** PR #136 e worktree dedicada (limpa).
- **O que falta:** Portar para src/utils/tooltips/InfoTooltip.ts em desenv ou descartar.
- **Divergência entre fontes:** Único PR com base em main, que não recebe merges desde 02/2026.
- **Prioridade:** oficial sem prioridade oficial (PR sem ticket); sugerida baixa
- **Próximo passo verificável:** Decidir a base correta.
- **Evidências:**
  - pr [#136](https://github.com/gh-myio/myio-js-library/pull/136) — base main, aberto desde 30/09
  - worktree `C:/Projetos/GitHub/myio/myio-js-lib-wt-infotooltip (fix/infotooltip-hover-passive@dc50a294)` — limpa, 1 commit, 1239 atrás de desenv

### Showcase/Docs (1)

| ID | Entrega | Estado | Prioridade oficial | Prioridade sugerida | Próximo passo |
| --- | --- | --- | --- | --- | --- |
| LIB-BKL-090 | Reconciliar a pauta estratégica de jan/2026 (RFC-0150) com o backlog atual | A confirmar | sem registro | baixa — higiene de planejamento. | Cruzar as 25 frentes com o Jira (agente C) e arquivar a RFC com o resultado. |

#### LIB-BKL-090 — Reconciliar a pauta estratégica de jan/2026 (RFC-0150) com o backlog atual

- **Estado:** A confirmar · **Natureza:** documentacao · **Evidência:** baixa (São 25 frentes, a maioria fora deste repositório (centrais, infra, backend, comercial).)
- **Camadas:** Showcase e docs
- **Responsável:** a definir
- **Resultado esperado:** Cada uma das 25 frentes marcada como concluída, em ticket ou descartada.
- **O que já existe:** docs/rfcs/RFC-0150-pauta-consolidada.md com status por frente (proposta, em-andamento, validação, estudo, alinhar).
- **O que falta:** Atualização desde 2026-01-12. Frentes "em-andamento" na época: Obramax (automação, Node-RED, rate limit), migração dos shoppings para 5.2 (regras de área comum, credenciais Argoplan) e ecossistema de alarmes.
- **Prioridade:** oficial sem registro; sugerida baixa — higiene de planejamento.
- **Próximo passo verificável:** Cruzar as 25 frentes com o Jira (agente C) e arquivar a RFC com o resultado.
- **Evidências:**
  - rfc `RFC-0150 seções 1-25 e "Questões em Aberto"`

## 5. Decisões que exigem resposta humana

Ordenadas pelo número de entregas afetadas. São perguntas em aberto; nenhuma é decisão aprovada.

1. **A escrita de anotações no GCDR espera a troca 'login TB → token GCDR' ou a v1 sai com a API key do cliente (pelo menos na fase A, só leitura)?**
   - Quem pode responder: Rodrigo + owner do GCDR
   - Afeta: LIB-BKL-030, LIB-BKL-031, LIB-BKL-035, LIB-BKL-037, LIB-BKL-008
   - Destrava: Define o caminho crítico da migração de anotações e, de quebra, a credencial do bot e a retirada de credenciais do browser.
2. **As chaves GCDR dos dashboards receberão os escopos devices:write, tariffs:write, reports:write e bot:use? Por customer ou em lote?**
   - Quem pode responder: ops GCDR
   - Afeta: LIB-BKL-021, LIB-BKL-044, LIB-BKL-050, LIB-BKL-008
   - Destrava: Quatro entregas já integradas que hoje falham com 401/403 em produção.
3. **As frentes sem ticket e paradas seguem ou são arquivadas: Geradores Report (RFC-0202), ConsumptionTrendPanel (RFC-0213), Customer Insight Modal (RFC-0212), Dashboard Watchdog (RFC-0235), Command Center do Head Office (RFC-0238)?**
   - Quem pode responder: a definir
   - Afeta: LIB-BKL-053, LIB-BKL-047, LIB-BKL-086, LIB-BKL-059
   - Destrava: Limpa o backlog de propostas sem dono.
4. **PRs sem ticket (#142, #146, #136, #152): criar tickets ou fechar?**
   - Quem pode responder: Rodrigo Lago
   - Afeta: LIB-BKL-074, LIB-BKL-059, LIB-BKL-089, LIB-BKL-038
   - Destrava: Rastreabilidade Jira↔PR.
5. **Onde fica o endpoint de backend que provisiona devices com credenciais do servidor (GCDR ou presetup), e quando as credenciais hoje no MAIN_VIEW serão rotacionadas?**
   - Quem pode responder: a definir
   - Afeta: LIB-BKL-037, LIB-BKL-025, LIB-BKL-018
   - Destrava: Liberação do cadastro de devices para usuários de cliente.
6. **Um operador pode atribuir papéis com mais permissão do que ele próprio tem?**
   - Quem pode responder: a definir
   - Afeta: LIB-BKL-039, LIB-BKL-034
   - Destrava: Regra de segurança da atribuição de papéis (RFC-0197 #2).
7. **Quais customers recebem os painéis de Indicadores Operacionais e com que critério de validação?**
   - Quem pode responder: a definir
   - Afeta: LIB-BKL-056, LIB-BKL-055
   - Destrava: Rollout da RFC-0152.
8. **Aprovar o plano de migração de anotações (rascunho de 2026-12-08) e responder ao §7: anotação duplicada Pipa/LOBO, gcdrDeviceId de Ilha Plaza e Contagem, prazos N e X da fase C, exibir no dashboard as ~3.600 anotações já existentes no GCDR?**
   - Quem pode responder: Rodrigo
   - Afeta: LIB-BKL-029, LIB-BKL-031
   - Destrava: Onda 0 (homolog) e piloto em Campinas.
9. **Action plan do MYIO Bot: credencial (D-1), chave no Head Office (D-2), audiência do piloto (D-3), visibilidade (D-4) e banner de cota (D-5).**
   - Quem pode responder: Rodrigo
   - Afeta: LIB-BKL-008, LIB-BKL-063
   - Destrava: Fases S e U.
10. **O RFC-0207 será congelado e cindido (registro de entrega vs especificação futura), e o store GCDR implementado como 'RFC-0234 v2' será documentado onde?**
   - Quem pode responder: mantenedor (PO-I em aberto no RFC)
   - Afeta: LIB-BKL-066, LIB-BKL-005
   - Destrava: Elimina a divergência recorrente entre status do RFC e código.
11. **Qual é o papel da branch main (parada desde 27/02, 1239 commits atrás) e como registrar o sync manual dos widgets no ThingsBoard?**
   - Quem pode responder: Rodrigo Lago
   - Afeta: LIB-BKL-088, LIB-BKL-089
   - Destrava: Leitura confiável de 'publicado' vs 'em produção' para todos os itens de widget.
12. **Wizard de device: qual o papel das centrais mistas (Mestre Álvaro L2 e Praia da Costa L1), qual shopping interno será o piloto, qual o tipo de asset da LUC (Q-11) e quais as faixas de endereço Modbus (Q-14)?**
   - Quem pode responder: Rodrigo
   - Afeta: LIB-BKL-013, LIB-BKL-020
   - Destrava: Fecha o Slice A e os gates do Slice C da RFC-0244.
13. **O proxy do FreshDesk fica em Node-RED, em microserviço próprio ou no GCDR?**
   - Quem pode responder: a definir
   - Afeta: LIB-BKL-070
   - Destrava: Tirar a API key do FreshDesk do navegador e fechar a Fase 6 da RFC-0198.
14. **RFC-0199: qual o formato do escopo por device, quem vence em conflito de atribuições de mesmo nível e como o SettingsModal recebe o contexto?**
   - Quem pode responder: a definir
   - Afeta: LIB-BKL-034
   - Destrava: Implementação dos guards por widget.
15. **Migrar para WebSocket (telemetria e alarmes) ou encerrar os estudos e manter polling?**
   - Quem pode responder: a definir
   - Afeta: LIB-BKL-010
   - Destrava: Fechar a RFC-0093 (estudo), a Fase E da RFC-0175 e perguntas das RFCs 0152 e 0177.
16. **O Log de Notificações (RFC-0192) ainda é desejado, dado que toast e botão de alarmes já existem? Se sim, responder as perguntas da RFC.**
   - Quem pode responder: autor da RFC-0192
   - Afeta: LIB-BKL-069
   - Destrava: Aprovar ou arquivar a RFC.
17. **Gestão de Usuários: excluir é hard delete ou desabilitar credenciais? O operador escolhe a authority? Abre para SuperAdmin Holding?**
   - Quem pode responder: a definir
   - Afeta: LIB-BKL-041
   - Destrava: Escopo da V2.
18. **O limiar de offline do HO deve ser 24 h fixo ou o limiar por perfil?**
   - Quem pode responder: a definir
   - Afeta: LIB-BKL-072
   - Destrava: Correção do delayMins.
19. **Qual é o formato do catálogo de relatórios dirigido pela árvore no v-5.4.0 (não pode copiar as 13 chaves fixas de enabledReportItems)?**
   - Quem pode responder: a definir
   - Afeta: LIB-BKL-002
   - Destrava: Slice S6.
20. **O gate de tamanho de bundle deve ser re-baseado para o tamanho real, virar orçamento incremental ou ser removido?**
   - Quem pode responder: a definir
   - Afeta: LIB-BKL-087
   - Destrava: Volta a ter sinal de regressão de bundle; fecha Q-SIZE do RFC-0236 e ED-1341.
21. **Inventory v2: tratar a dica legada (customer DESATIVAR, perfil ARQUIVADO) como arquivado até o backfill (D1) e criar overrides de integração por customer (D2)?**
   - Quem pode responder: Rodrigo
   - Afeta: LIB-BKL-017
   - Destrava: Indicadores do painel confiáveis para uso operacional.
22. **ED-1515/1516/1517 (criados em 11/12) substituem ED-1414/1415/1417/1418 (25/11) ou são complementares? Qual conjunto fica?**
   - Quem pode responder: Rodrigo Lago (autor dos tickets) e Victor Hugo da Silva (assignee de todos)
   - Afeta: LIB-BKL-022
   - Destrava: Início do trabalho de Settings sem duplicar escopo.
23. **PR #122 (RFC-0229, 3.498 linhas, 351 commits atrás): revisar como está após rebase, ou fatiar por atributo? ED-1144 é duplicata de ED-1149?**
   - Quem pode responder: Rodrigo Lago (reviewer) / Victor Hugo da Silva (autor)
   - Afeta: LIB-BKL-015
   - Destrava: Migração TB→GCDR do customer-config e as 26 subtarefas do Grupo B.
24. **As branches antigas da RFC-0201/0211 (rfc-201, feature-0201 com 1 commit não enviado, fix/rfc-0211-grid) têm algo a aproveitar na migração ED-1524 ou podem ser arquivadas?**
   - Quem pode responder: Rodrigo Lago
   - Afeta: LIB-BKL-001
   - Destrava: Limpeza de 7 branches e uma única linha de trabalho para o v-5.4.0.
25. **Os 4 tickets de Pre-Setup (ED-884, 971, 980, 1236) migram para a RFC-0244/presetup GCDR ou são encerrados, já que o widget foi removido?**
   - Quem pode responder: Rodrigo Lago
   - Afeta: LIB-BKL-027
   - Destrava: Backlog coerente com o código.
26. **PR #152 (credenciais do Ingestion fora da lib): a frente continua adiada? Qual a dependência exata no GCDR?**
   - Quem pode responder: Rodrigo Lago
   - Afeta: LIB-BKL-038
   - Destrava: Fechamento do único item de segurança aberto em PR.

## 6. Migrações e descontinuações em andamento

| De | Para | Consumidores | Etapa que falta | Critério para retirar o legado | Itens |
| --- | --- | --- | --- | --- | --- |
| Dados mock nos painéis operacionais (RFC-0152) | Alarms API via AlarmService (RFC-0175) | Head Office v5.2.0_UNIQUE e v5.4.0_UNIQUE | Migração do último consumidor (Lista Geral) e remoção de generateMockOperationalEquipment; ativação por flag. | Nenhuma chamada a geradores de mock nos controllers UNIQUE e painel validado com a flag ligada. | LIB-BKL-055, LIB-BKL-056 |
| FreshDesk chamado direto do navegador com API key em settings do widget | Proxy server-side | MAIN_VIEW/TELEMETRY v-5.2.0, v-5.4.0, TicketsTab | Introdução do caminho novo (o proxy não existe). | FreshdeskClient sem Authorization no cliente; chave removida dos settings e rotacionada. | LIB-BKL-070 |
| Controle de acesso por e-mail @myio / flag SuperAdmin | Permissões GCDR (MyIOAuthContext) | Todos os widgets do dashboard Shopping e modais premium | Migração dos consumidores: o contexto existe, nenhum widget consulta. | Ações sensíveis decididas por can(); checagens por e-mail restritas ao bypass de admin. | LIB-BKL-034 |
| Atributos de limite de potência por device (formato antigo) | JSON mapInstantaneousPower (RFC-0078/0080) | SettingsModal, TELEMETRY, MAIN_VIEW | Limpeza/backfill dos atributos antigos. | Nenhum device com atributos legados; código sem leitura do formato antigo. | LIB-BKL-024 |
| Widgets Head Office separados (src/thingsboard/MYIO-SIM/v5.2.0: MAIN, EQUIPMENTS, STORES, WATER_*, TEMPERATURE_*) | MAIN único com datasource único (RFC-0111, v5.2.0_UNIQUE) | Dashboards HO publicados (não verificável no repo) | Retirada do legado: os diretórios antigos continuam no repositório, sem evidência de quais dashboards ainda os usam. | Inventário de dashboards HO mostrando zero uso dos widgets separados. |  |
| Painel de temperatura inline no controller HO | Componente da lib (RFC-0119) | v5.2.0_UNIQUE, v5.4.0_UNIQUE | O caminho novo nunca foi criado; o controller ainda procura o símbolo. | Decisão registrada: componente criado, ou RFC encerrada e feature-detect removido. | LIB-BKL-061 |
| Anotações no atributo log_annotations do ThingsBoard | API de anotações do GCDR | MAIN_VIEW/TELEMETRY v-5.2.0 (20 dashboards), AnnotationsTab, AnnotationIndicator, AlarmAnnotations, controller v-5.4.0, welcome e painel do Head Office UNIQUE, Inventory v2 | Caminho novo só parcial (cliente GCDR existe; orquestrador e escrita não). Faltam migração de consumidores, backfill (endpoint mergeado no GCDR, fora de produção), ativação por dashboard e retirada do dataKey. | Fase C do RFC-0219: N dias estáveis por cliente, leitura TB e dataKey removidos, atributo congelado por X dias (N e X a definir). | LIB-BKL-028, LIB-BKL-029, LIB-BKL-030, LIB-BKL-031, LIB-BKL-033, LIB-BKL-058, LIB-BKL-035 |
| Shopping v-5.2.0 (7 widgets, MAIN_VIEW de 13,6k linhas) | Shopping v-5.4.0 (controller único + componentes da lib, dirigido pela árvore GCDR) | Todos os dashboards de shopping em produção | Caminho novo em construção (S0–S5 feitos sem commit; S6–S11 não iniciados). Migração de clientes, compatibilidade de settings e retirada do v-5.2.0 não planejadas. | Não definido (RFC-0201 pergunta 1: data de entrada do v-5.2.0 em manutenção). | LIB-BKL-001, LIB-BKL-002, LIB-BKL-003, LIB-BKL-004, LIB-BKL-006, LIB-BKL-005, LIB-BKL-007, LIB-BKL-011 |
| Classificação hard-coded / perfil em TB SERVER_SCOPE (modelo plano v1) | Árvore de classificação no GCDR (RFC-0047) com motor v2 | MAIN_VIEW, MENU, TELEMETRY, TELEMETRY_INFO v-5.2.0; controller v-5.4.0; SIM | Store GCDR já ativo no v-5.2.0 (load e save); falta trocar o motor de produção para a árvore v2, o save no v-5.4.0 e a adoção das funções únicas pelo v-5.2.0/SIM. | Migration snapshot aprovada e cópias por versão removidas (RFC-0209 fase 3). | LIB-BKL-005, LIB-BKL-065, LIB-BKL-066 |
| Atributos SERVER_SCOPE do customer no ThingsBoard (inclui canShowDemandButtons e integration_setup) | Documento de config do customer no GCDR (RFC-0057) | MAIN_VIEW, MENU, TELEMETRY v-5.2.0; modais Client Config e iSetup; Pre-Setup | Nenhuma etapa iniciada neste repo (sem dual-read). | Fase 3 do RFC-0229: fallbacks TB removidos, TB só com o bootstrap do GCDR. | LIB-BKL-015 |
| Credenciais e chamadas aos 4 sistemas dentro do widget (provisionador RFC-0240, fluxo de uma tela) | Wizard RFC-0244 com endpoint de backend e credenciais no servidor | TELEMETRY '+' em todas as colunas; MAIN_VIEW manualDeviceProvisioner | Caminho novo não iniciado (Slice B); o legado permanece em todas as colunas fora de energia/Lojas mesmo após o piloto. | Slice D concluído e demais grupos/água cobertos pelo wizard. | LIB-BKL-037, LIB-BKL-018, LIB-BKL-013, LIB-BKL-019, LIB-BKL-020, LIB-BKL-025 |
| Tratamento de 401 da Ingestion por reload da página e evento sem consumidor | ingestionFetch com recuperação por escopo (RFC-0224) | MAIN_VIEW v-5.2.0, MYIO-SIM, Head Office, v-5.4.0, AuthClient dos premium modals | Caminho novo não existe. | Fases 2–4: reload automático removido de todos os call sites. | LIB-BKL-036 |
| Telas de login portadas à mão (Data-Ingestion, Alarms) | createMyioGcdrLoginView / openMyioGcdrLoginModal da lib | Data-Ingestion, alarms-frontend, gcdr-frontend, dashboards | Caminho novo pronto; nenhum consumidor migrado. | Cópias manuais apagadas (métricas 1 e 2 do RFC-0236). | LIB-BKL-040 |

## 7. Divergências e possíveis ações de saneamento

Apenas relato; cada linha pede confirmação antes de qualquer ação.

| Tipo | O quê | Evidência | Confirmação necessária |
| --- | --- | --- | --- |
| RFC desatualizada | RFCs com código presente que ainda declaram Draft/Proposed/aguardando aprovação: 0175, 0176, 0177, 0178, 0181, 0184 (fase CHECK), 0186, 0188, 0189, 0191, 0194, 0195, 0196, 0197, 0199 (parcial). | Símbolos e comentários "RFC-01xx" presentes em MAIN_VIEW, TELEMETRY, TELEMETRY_INFO, MENU, ALARM, HEADER e GCDR-Upsell-Setup (ver notas do rfcIndex). | Autor confirma e atualiza o cabeçalho para Implemented, com as pendências restantes no topo. |
| RFC desatualizada | RFC-0152: o documento principal diz "Phases 3-5 pending" e Phase4/Phase5 dizem PENDING, mas os componentes existem e são montados no HO. | src/components/AlarmsNotificationsPanel/, operational-dashboard/, operational-general-list/; src/thingsboard/MYIO-SIM/v5.2.0_UNIQUE/controller.js:8301+ | Atualizar o status por fase. |
| RFC desatualizada | Dezenas de RFCs de 0001–0149 com status Draft/Proposed cujo símbolo principal está exportado e em uso (ex.: 0001, 0010, 0021, 0023–0026, 0058, 0070, 0071, 0077–0079, 0085, 0098–0103, 0108, 0113–0115, 0117, 0118, 0122, 0127, 0145–0148). | Busca de símbolos em src/index.ts e consumidores. | Marcação em lote como histórico/implementado; não exige revisão individual. |
| RFC desatualizada | docs/rfcs/RFC-AUDIT-nao-implementados.md (24/07/2026) lista como não implementadas RFCs que têm código (0175–0179, 0184, 0191, 0194, 0197), por tê-las aceito pelo status declarado. | Seção 3.1 do documento comparada ao rfcIndex desta auditoria. | Substituir ou anotar o documento com a data desta auditoria. |
| Duplicação | Arquivos vazios ou quase vazios: RFC-0097 (1 linha), RFC-0124 (1 linha), RFC-0113/0114/0115 rev-001 (0 linhas), RFC-0092 draft (4 linhas), RFC-0158 draft (6 linhas), RFC-0187 draft (8 linhas). | Contagem de linhas em docs/rfcs. | Remover ou mover para arquivo morto. |
| Duplicação | Documentos sobrepostos do mesmo número: RFC-0021 (+formatted), RFC-0105 (dois textos), RFC-0056 (4 planos), RFC-0042 (RFC, plan e status), RFC-0111 (6 arquivos), RFC-0096 (6), RFC-0057 (5), RFC-0190 (original Proposed e rev-001 Implemented). | Listagem de docs/rfcs. | Eleger o canônico por número. |
| Duplicação | Código aparentemente órfão: src/components/filterable-grid (RFC-0022) sem export nem consumidor; src/components/AlarmsNotificationsPanel/AlarmDetailsModal_old.ts; pasta src/thingsboard/main-dashboard-shopping/v-5.2.0/bkp com cópias de controllers. | Busca de imports em src/. | Confirmar que nada publicado depende deles antes de remover. |
| RFC desatualizada | RFC-0187 cita "RFC-0188" como futura remediação de contaminação; o número 0188 foi usado para lastTelemetryTs. | RFC-0187, seções Unresolved Questions e Future Possibilities. | Corrigir a referência cruzada. |
| RFC desatualizada | RFC-0180 lista como pendente a invalidação do bundle de alarmes, já resolvida pelo refresh periódico (RFC-0193). | src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/MAIN_VIEW/controller.js:6025 | Atualizar a lista de itens adiados, deixando só a paginação. |
| RFC desatualizada | Campo Status declara 'Draft/Proposed/Approved — Ready for Implementation' em RFCs já implementadas: RFC-0200, 0203, 0214, 0217, 0218, 0231, 0233, 0234; RFC-0205 e 0222 não têm campo Status. | Símbolos exportados em src/index.ts e consumidos (ver rfcIndex); mesma constatação em docs/rfcs/RFC-AUDIT-nao-implementados.md §2.2. | Owner autorizar a atualização dos cabeçalhos. |
| RFC desatualizada | RFC-0207 declara v3.2 (store GCDR) como 'design only' e flag desligada, mas o MAIN_VIEW v-5.2.0 usa GCDR como fonte única e persiste via bulk-replace, rotulado 'RFC-0234 v2' — decisão que não está escrita nem no RFC-0207 nem no RFC-0234. | v-5.2.0/WIDGET/MAIN_VIEW/controller.js:3358-3619; tests/deviceClassificationProfile.gcdrEntitiesAdapter.test.ts. | Onde documentar a decisão e se o RFC-0207 será cindido (D-5). |
| RFC desatualizada | RFC-0201 (e a memória do projeto) descrevem o v-5.4.0 como controller de 1,1k linhas sem orquestradores; o plano da worktree mostra 3.512 linhas com alarmes, anotações e chamados. | v540-widget-migration-plan.md §1; wc -l do controller em desenv. | Marcar o RFC-0201 como substituído pelo plano ou atualizá-lo. |
| RFC desatualizada | Status com referência a trabalho 'uncommitted' ou a branch antiga quando o código já está em desenv: RFC-0241 (Phase 5), RFC-0242 (fases 0+1), RFC-0215 (feat/rfc-0207-consolidated), RFC-0236 ('Nothing is built'), RFC-0238 Demand §11 (API GCDR 'does not exist yet'). | PRs #161/#175, #176/#181, commits em desenv; nota rev. 5 do próprio RFC-0238. | Nenhuma além de autorização para editar. |
| Duplicação | Dois RFCs com o número 0238 (Demand Panel v2 e Head Office Portfolio Command Center). | docs/rfcs/RFC-0238-Demand-Panel-v2-Report-Jobs.md e docs/rfcs/RFC-0238-Head-Office-Portfolio-Command-Center.md. | Qual dos dois será renumerado. |
| Duplicação | Números reutilizados sem documento: 'RFC-0232' existe só em comentários e 2 commits (aba Incidentes); 'RFC-0202' na memória do projeto designa a consolidação deviceTypeConfig, enquanto o arquivo RFC-0202 é o Geradores Report; RFC-0228 chama de 'RFC-0229' um RFC financeiro que não existe (o RFC-0229 real é config do customer). | RFC-0233 'Numbering note'; RFC-0228 §What each child RFC should own; cabeçalho do RFC-0229. | Se vale registrar um índice de numeração. |
| RFC desatualizada | docs/BACKLOG-FRENTES-PENDENTES.md está datado de 2026-04-13 e lista como pendentes frentes que a memória do projeto dá como mergeadas (RFC-0189, PR #87); cobre só RFCs abaixo de 0200. | Cabeçalho 'Atualizado em: 2026-04-13'. | Agente A confirma item a item; decidir se o arquivo é arquivado em favor desta auditoria. |
| RFC desatualizada | docs/rfcs/RFC-AUDIT-nao-implementados.md (2026-07-24) afirma ausência total de GcdrAnnotationsClient e de saveDeviceClassificationProfile; o primeiro hoje existe, o segundo existe no v-5.2.0. | src/components/gcdr-annotations/v1.0.0/; MAIN_VIEW controller.js:3520+. | Marcar o audit como histórico. |
| RFC desatualizada | CLAUDE.md declara limites de bundle 'enforced' (50/60/25 KB) e versão 0.1.413 / branch fix/rfc-0152-real-data; a versão atual é 0.1.606 e o size-check está vermelho. | package.json version 0.1.606; log de verificação do plano v-5.4.0. | Owner autorizar edição do CLAUDE.md. |
| RFC desatualizada | RFC-0204 (diagnóstico do modal de carregamento) e RFC-0208 (seed + gap-fetch) seguem abertos sem registro de desfecho: o primeiro tem correção de busy no código, o segundo perde o sentido com a migração de anotações para o GCDR. | MAIN_VIEW controller.js:8998 (__myioBusyCtl); RFC-0219 (uma chamada listByCustomer). | Owner confirmar que podem ser fechados como resolvido e substituído. |
| Duplicação | Planos de 2025 já executados ainda com checklists em aberto: docs/IMPLEMENTATION-PLAN-RFC-0085-0086.md, docs/TELEMETRY_INFO_WIDGET_PLAN.md, docs/rfcs/RFC-sdk-auth-and-tb-customer-credentials.md. | Os componentes correspondentes existem (TELEMETRY_INFO, modal de temperatura, buildMyioIngestionAuth); checkboxes nunca foram marcados. | Agente A cobre os RFCs de origem; confirmar arquivamento. |
| Ticket que parece encerrável | ED-1305, ED-1324, ED-1375 (Highest), ED-1386, ED-1267, ED-1390, ED-1391, ED-1405, ED-1406, ED-1400, ED-1453, ED-1462, ED-1412, ED-1008 — abertos com PR mergeado em desenv. | PRs #141, #143, #173, #168, #134, #175, #172, #179, #180, #174, #182–#188, #177; commit 3a654275 (ED-1008). | Validação funcional/QA e confirmação do sync do widget no ThingsBoard antes de transicionar. |
| Ticket que parece encerrável | ED-1238 e ED-1351 (PENDENTE) e ED-1354/1362/1363/1364 (Itens Novos) — correções/entregas mergeadas. | PRs #135, #144, #155, #158, #160, #165. | Conferir critérios de aceite de cada ticket (não lidos nesta coleta). |
| PR parado | PR #117 (ED-1123) e PR #104 (ED-996): tickets Concluídos, correção equivalente já em desenv, PRs ainda abertos (#104 com conflito). | dataFetcher no TemperatureComparisonModal e no FOOTER v-5.2.0; summaryType 'average' no DeviceReportModal (origin/desenv). | Autor confirmar que nada do diff restante (ex.: trecho do MENU no #104) ainda é necessário; então fechar. |
| PR parado | PR #105 (GcdrAnnotationsClient): superado pelo commit 3a654275; CONFLICTING e com changes requested desde 10/07. | src/components/gcdr-annotations/v1.0.0 presente em desenv. | Fechar o PR e apagar origin/feature/ED-1009. |
| PR parado | PR #123 (docs RFC-0231): RFC e implementação já em desenv; o PR ainda removeria .claude/CLAUDE.md. | docs/rfcs/RFC-0231-Central-Status-Card.md em desenv (0c2622be, 5ae633f7); PRs #125 e #169 mergeados. | Conferir se as 'duas decisões de derivação' (c92d023a) estão refletidas no doc de desenv; então fechar. |
| PR parado | PR #103 (ED-834): aberto desde 03/07, sem descrição nem review, 511 commits atrás. | gh pr view 103. | Ver item C-012. |
| Branch aparentemente superada | Locais já mergeadas ou equivalentes: feat/ED-1453-rfc-0243-settings-live-update, fix/ED-1453-rfc-0243-fatia-a-ajustes, feat/rfc-0243-a2-luc-irmaos-espaco, feat/rfc-0243-fatia-b, feat/rfc-0243-fatia-c, feat/rfc-0243-o11-comercial-uniao, docs/rfc-0243-status, feat/rfc-0242-bot-gcdr-access, fix/ED-1391-modo-rs-all-report, fix/ED-1389-modo-rs-telemetry-info, feat/rfc-0241-part-b-money-mode, feat/ED-1350-temperature-modal-current-granularity, pr166, pr163, feat/ED-981. | git branch --merged origin/desenv; git cherry; upstream 'gone'; PR #163 fechado com sucessor #165. | Seis delas estão presas a worktrees em .claude/worktrees/agent-* (limpas) — remover as worktrees antes. |
| Branch aparentemente superada | 9 branches worktree-agent-* apontando para main (53583609) e 3 pastas .claude/worktrees/agent-a87b…, agent-af3e…, agent-af6f… que não são worktrees registradas. | git worktree list (9 entradas) × listagem do diretório. | Confirmar que nenhum agente em execução usa essas pastas. |
| Branch aparentemente superada | rfc-201, feature-0201 (1 commit local não enviado), fix/rfc-0211-info/menu/footer/grid e origin/fix/ED-328 (ticket Concluído em 03/2026, branch nunca mergeada). | Datas abr–jun/2026 (ED-328: mar/2026); símbolos-chave de info/menu/footer presentes em desenv; grid e parte da RFC-0201 ausentes. | Decisão registrada em decisions (aproveitar na ED-1524 ou arquivar). Para ED-328: confirmar se o comportamento foi entregue por outro caminho. |
| Duplicação | ED-1515 ≈ ED-1414; ED-1516 ≈ ED-1417/1418; ED-1144 ≈ ED-1149; ED-930 ≡ ED-931 (título idêntico); ED-1395 reabre o escopo do ED-983 (Concluído). | Títulos e assignees no Jira (coleta de 11/12). | Dono dos tickets escolher o canônico. |
| Trabalho local sem PR | feat/v540-widget-migration (2 commits, +4883 linhas, ED-1524) existe só em disco local, sem upstream. | git for-each-ref: sem upstream; worktree C:/Projetos/GitHub/myio/myio-js-library-wt-v540-migration. | Trabalho em andamento por outro agente — só publicar com OK do dono do repo. |
| Trabalho local sem PR | Repo principal: docs/rfcs/RFC-0244-Shopping-Add-Device-Wizard.md modificado sem commit (+85/-5) e 4 stashes antigos (snapshots docs/jira de setembro, ajuste de pill do menu, .gitignore). | git status --short; git stash list. | Dono decidir commit/descarte; stashes de setembro provavelmente obsoletos. |
| PR parado | 10 dos 13 PRs abertos tiveram updatedAt em 2026-12-08 sem commit, review ou comentário novo — a data não indica atividade real. | gh pr view: reviews e comentários vazios; últimos commits de jul–out/2026. | Nenhuma; apenas não usar updatedAt como sinal de atividade. |

## 8. Apêndice de rastreabilidade

### 8.1 RFCs examinadas (188)

Disposição: Implementada, sem pendência localizada: 115 · Gerou itens: 58 · Inconclusiva: 7 · Substituída: 6 · Ideia futura: 2

| RFC | Título | Status declarado | Disposição | Nota | Itens |
| --- | --- | --- | --- | --- | --- |
| RFC-0001 | Template Card v5 | Draft | Implementada, sem pendência localizada | renderCardComponentV5 exportado em src/index.ts e usado em TELEMETRY v-5.2.0; status nunca atualizado. |  |
| RFC-0002 | TELEMETRY_INFO domínio água / extração de libs do widget de água | Draft | Implementada, sem pendência localizada | TELEMETRY_INFO v-5.2.0 trata água (controller.js:2674); utilitários extraídos vivem em src/utils. |  |
| RFC-0003 | Extrair funções core | sem status | Implementada, sem pendência localizada | Utilitários em src/utils (format, date, csv); conferência só por amostragem. |  |
| RFC-0007 | renderCardComponentHeadOffice | sem status | Implementada, sem pendência localizada | renderCardComponentHeadOffice exportado e usado por telemetry-grid e widgets HO. |  |
| RFC-0010 | DateTimeRangePicker | Proposed | Implementada, sem pendência localizada | createDateRangePicker exportado; 23 arquivos consumidores em src/. |  |
| RFC-0014 | Refactor DateRangePicker no widget de energia | Implemented | Implementada, sem pendência localizada | HEADER v-5.2.0 usa createDateRangePicker. |  |
| RFC-0015 | DemandModal | sem status | Implementada, sem pendência localizada | openDemandModal em src/components/DemandModal.ts, exportado. |  |
| RFC-0021 | Filter/Ordering Modal | Draft | Implementada, sem pendência localizada | Modal de filtro/ordenação em src/components/filter-modal e telemetry-grid; o arquivo "-formatted" é duplicata. |  |
| RFC-0022 | FilterableCardGrid | sem status | Inconclusiva | src/components/filterable-grid tem só css/types/utils, sem export nem consumidor; aparenta ter sido abandonado em favor do telemetry-grid (RFC-0121). |  |
| RFC-0023 | createInputDateRangePickerInsideDIV | Draft | Implementada, sem pendência localizada | Símbolo homônimo exportado em src/index.ts e consumido por widgets v-5.2.0 e BAS. |  |
| RFC-0024 | openDashboardPopupReport — API | Draft | Implementada, sem pendência localizada | Símbolo homônimo exportado em src/index.ts e consumido por widgets v-5.2.0 e BAS. |  |
| RFC-0025 | openDashboardPopupSettings | Draft | Implementada, sem pendência localizada | Símbolo homônimo exportado em src/index.ts e consumido por widgets v-5.2.0 e BAS. |  |
| RFC-0026 | openDashboardPopupEnergy | Draft | Implementada, sem pendência localizada | Símbolo homônimo exportado em src/index.ts e consumido por widgets v-5.2.0 e BAS. |  |
| RFC-0042 | MAIN_VIEW Orchestrator (shopping shell) | Draft / "Core Implementation Complete" / "Production-Ready" | Implementada, sem pendência localizada | MyIOOrchestrator vive em MAIN_VIEW v-5.2.0; os 3 arquivos (RFC, plan, status) divergem no status. |  |
| RFC-0043 | Navegação por estados sem iframes | Draft | Substituída | Consolidada pela RFC-0053 (navegação por estados do ThingsBoard, sem iframes). |  |
| RFC-0044 | Fix busy intermitente | Implemented / fix histórico | Implementada, sem pendência localizada | Fixes de busy/cache/race de 2025 no MAIN_VIEW v-5.2.0; 37 arquivos de src/ ainda citam estas RFCs e o busy foi refeito depois (__myioBusyCtl). Checklists de teste nunca marcados. |  |
| RFC-0045 | EnergyModal modo comparação | Draft / "IMPLEMENTADO" | Implementada, sem pendência localizada | RFC-0045-FINAL-DELIVERY declara entrega; modo comparação usado pelo FOOTER via openDashboardPopupEnergy. |  |
| RFC-0046 | Fix race condition TELEMETRY | Implemented / fix histórico | Implementada, sem pendência localizada | Fixes de busy/cache/race de 2025 no MAIN_VIEW v-5.2.0; 37 arquivos de src/ ainda citam estas RFCs e o busy foi refeito depois (__myioBusyCtl). Checklists de teste nunca marcados. |  |
| RFC-0047 | Cache por TB ID + TTL | Implemented / fix histórico | Implementada, sem pendência localizada | Fixes de busy/cache/race de 2025 no MAIN_VIEW v-5.2.0; 37 arquivos de src/ ainda citam estas RFCs e o busy foi refeito depois (__myioBusyCtl). Checklists de teste nunca marcados. |  |
| RFC-0048 | Widget busy monitor | Implemented / fix histórico | Implementada, sem pendência localizada | Fixes de busy/cache/race de 2025 no MAIN_VIEW v-5.2.0; 37 arquivos de src/ ainda citam estas RFCs e o busy foi refeito depois (__myioBusyCtl). Checklists de teste nunca marcados. |  |
| RFC-0051 | Fix race de contexto do orquestrador | Implemented / fix histórico | Implementada, sem pendência localizada | Fixes de busy/cache/race de 2025 no MAIN_VIEW v-5.2.0; 37 arquivos de src/ ainda citam estas RFCs e o busy foi refeito depois (__myioBusyCtl). Checklists de teste nunca marcados. |  |
| RFC-0052 | Toggle global de cache | Implemented / fix histórico | Implementada, sem pendência localizada | Fixes de busy/cache/race de 2025 no MAIN_VIEW v-5.2.0; 37 arquivos de src/ ainda citam estas RFCs e o busy foi refeito depois (__myioBusyCtl). Checklists de teste nunca marcados. |  |
| RFC-0053 | Eliminar iframes | Aceito — interino implementado | Implementada, sem pendência localizada | Apêndices históricos; solução por estados em uso. |  |
| RFC-0054 | Fix busy modal e dual key | Implemented / fix histórico | Implementada, sem pendência localizada | Fixes de busy/cache/race de 2025 no MAIN_VIEW v-5.2.0; 37 arquivos de src/ ainda citam estas RFCs e o busy foi refeito depois (__myioBusyCtl). Checklists de teste nunca marcados. |  |
| RFC-0055 | Shopping selector | Implemented | Implementada, sem pendência localizada | Seletor de shopping no MENU v-5.2.0 e em menu-shopping. |  |
| RFC-0056 | Comunicação entre widgets / layout TELEMETRY_INFO | Planning / Approved / Proposal | Implementada, sem pendência localizada | Eventos myio:telemetry:provide-data/update em MAIN_VIEW, TELEMETRY e TELEMETRY_INFO; 4 planos sobrepostos. |  |
| RFC-0057 | MYIO-SIM Welcome | Approved | Substituída | Widget WELCOME do MYIO-SIM v5.2.0 existe; substituído pelo WelcomeModal da lib (RFC-0112). |  |
| RFC-0058 | Public Store Widget | Draft | Implementada, sem pendência localizada | src/thingsboard/main-dashboard-shopping/PUBLIC-TELEMETRY/WIDGET/PUBLIC_STORE/controller.js existe. |  |
| RFC-0059 | Fallback de identifier | Draft | Inconclusiva | Sem referência a RFC-0059 no código; não foi possível confirmar o fallback por símbolo. |  |
| RFC-0061 | Troca de chaves do DemandModal | Proposed | Implementada, sem pendência localizada | telemetryQuery presente em 3 arquivos de src/; conferência só por símbolo. |  |
| RFC-0063 | Classificação por identifier | Implemented | Implementada, sem pendência localizada | Referenciada em controllers; checklist marcado. |  |
| RFC-0070 | Card e ação TANK | Draft / Implementation Guide | Implementada, sem pendência localizada | TANK/CAIXA_DAGUA tratado em TELEMETRY v-5.2.0 e nos cards v5/v6; modal water-tank existe. |  |
| RFC-0071 | Sync do atributo deviceProfile | Draft | Implementada, sem pendência localizada | Sync de deviceProfile implementado em TELEMETRY v-5.2.0 (5 ocorrências). |  |
| RFC-0072 | EQUIPMENTS UI (HO legado) | Proposed | Implementada, sem pendência localizada | Melhorias dos widgets HO legados (MYIO-SIM v5.2.0), depois absorvidos pelo MAIN único (RFC-0111). |  |
| RFC-0073 | ENERGY dashboard (HO legado) | Proposed | Implementada, sem pendência localizada | Melhorias dos widgets HO legados (MYIO-SIM v5.2.0), depois absorvidos pelo MAIN único (RFC-0111). |  |
| RFC-0074 | FOOTER layout (HO legado) | Proposed | Implementada, sem pendência localizada | Melhorias dos widgets HO legados (MYIO-SIM v5.2.0), depois absorvidos pelo MAIN único (RFC-0111). |  |
| RFC-0075 | GoalsPanel | sem status | Substituída | GoalsPanel reescrito sobre a API GCDR (openGoalsPanel em src/components/GoalsPanel.js); o modelo original em atributo TB foi abandonado. |  |
| RFC-0076 | Inconsistência do gráfico de distribuição | Draft | Implementada, sem pendência localizada | Correção no ENERGY do HO legado. |  |
| RFC-0077 | Limites de consumo por atributo do customer | Draft | Implementada, sem pendência localizada | mapInstantaneousPower lido por MAIN_VIEW/TELEMETRY e SettingsController; a 0078 substitui o formato da 0077. |  |
| RFC-0078 | JSON unificado de limites de potência | Draft | Implementada, sem pendência localizada | mapInstantaneousPower lido por MAIN_VIEW/TELEMETRY e SettingsController; a 0078 substitui o formato da 0077. |  |
| RFC-0079 | Reestruturação do menu | Draft | Implementada, sem pendência localizada | Referenciada em 4 controllers; menu reestruturado. |  |
| RFC-0080 | Fix persistência JSON do Settings | Draft | Gerou itens | Persistência corrigida (8 itens marcados); resta o script de limpeza de atributos legados. | LIB-BKL-024 |
| RFC-0082 | DemandModal tempo real | Draft | Implementada, sem pendência localizada | Modo real-time presente em DemandModal.ts. |  |
| RFC-0083 | Formato de hora e interpolação de temperatura | Implementing | Implementada, sem pendência localizada | Interpolação presente em src/ (28 arquivos). |  |
| RFC-0084 | RealTimeTelemetryModal | Implemented | Implementada, sem pendência localizada | RealTimeTelemetryModal exportado. |  |
| RFC-0085 | Temperature Modal | Proposed | Implementada, sem pendência localizada | openTemperatureModal e picker com hora exportados e usados em TELEMETRY. |  |
| RFC-0086 | DateTime picker para temperatura | Proposed | Implementada, sem pendência localizada | openTemperatureModal e picker com hora exportados e usados em TELEMETRY. |  |
| RFC-0087 | Água no Head Office | Implemented | Implementada, sem pendência localizada | Widgets de água do HO existem; depois absorvidos pelo MAIN único. |  |
| RFC-0092 | TemperatureView Head Office | Draft | Implementada, sem pendência localizada | Referenciada em 16 arquivos; visão de temperatura no HO. |  |
| RFC-0093 | Grid de equipamentos em tempo real / estudo WebSocket | Implemented (grid) / Draft Study → Ready (WebSocket) | Gerou itens | Modo real-time só no simulador HO legado; estudo WebSocket sem implementação em produção. | LIB-BKL-010 |
| RFC-0096 | Alarm Profiles Panel Widget | Draft | Implementada, sem pendência localizada | src/thingsboard/alarm-panel-setup/v1.0.0 existe, com geração de PDF. |  |
| RFC-0097 | Fixes MYIO-SIM 5.2.0 (rascunho vazio) | arquivo de 1 linha | Inconclusiva | Rascunho vazio. |  |
| RFC-0098 | Consumo em 7 dias | Draft | Implementada, sem pendência localizada | Componentes Consumption7DaysChart, ExportData, DistributionChart e power-limits exportados. |  |
| RFC-0099 | Novo cálculo de temperatura no header | Draft | Implementada, sem pendência localizada | Referenciadas nos controllers de temperatura; temperatura está no orquestrador. |  |
| RFC-0100 | Temperatura no orquestrador principal | Draft | Implementada, sem pendência localizada | Referenciadas nos controllers de temperatura; temperatura está no orquestrador. |  |
| RFC-0101 | ExportData | Draft | Implementada, sem pendência localizada | Componentes Consumption7DaysChart, ExportData, DistributionChart e power-limits exportados. |  |
| RFC-0102 | Widget de distribuição de consumo | Draft | Implementada, sem pendência localizada | Componentes Consumption7DaysChart, ExportData, DistributionChart e power-limits exportados. |  |
| RFC-0103 | Modal de limites de potência | Draft | Implementada, sem pendência localizada | Componentes Consumption7DaysChart, ExportData, DistributionChart e power-limits exportados. |  |
| RFC-0104 | Sistema de anotações de device | sem status | Implementada, sem pendência localizada | AnnotationsTab e indicadores em uso; checklist nunca marcado. A evolução (migração para GCDR) está nas RFCs 0218–0221 (agente B). |  |
| RFC-0105 | Tooltip de resumo de energia | sem status | Implementada, sem pendência localizada | EnergySummaryTooltip exportado; há duas versões do mesmo documento. |  |
| RFC-0106 | Migração do fetch para MAIN_VIEW | Implemented | Implementada, sem pendência localizada | Fetch centralizado no MAIN_VIEW. |  |
| RFC-0107 | Welcome/Loading modal Shopping | sem status | Implementada, sem pendência localizada | openWelcomeModal exportado. |  |
| RFC-0108 | Measurement Setup Modal | Draft | Implementada, sem pendência localizada | openMeasurementSetupModal exportado e usado no MENU. |  |
| RFC-0109 | Upsell pós-setup | Implemented | Implementada, sem pendência localizada | openUpsellModal em uso no GCDR-Upsell-Setup v2.0.0; 5 itens antigos de teste desmarcados. |  |
| RFC-0110 | Regra mestre de status de device | Implementing (v3) | Gerou itens | calculateDeviceStatusMasterRules exportado e em uso; achado de limiar incorreto no HO. | LIB-BKL-072 |
| RFC-0111 | MAIN único com datasource único (Head Office) | Draft / Ready for Implementation | Implementada, sem pendência localizada | MAIN único em src/thingsboard/MYIO-SIM/v5.2.0_UNIQUE; 6 arquivos com status divergente. |  |
| RFC-0112 | Welcome Modal Head Office | Implemented | Implementada, sem pendência localizada | WelcomeModal em src/components/premium-modals/welcome. |  |
| RFC-0113 | Header Component | Draft | Implementada, sem pendência localizada | createHeaderComponent, createMenuComponent e createFooterComponent exportados; os arquivos rev-001 estão vazios. |  |
| RFC-0114 | Menu Component | Draft | Implementada, sem pendência localizada | createHeaderComponent, createMenuComponent e createFooterComponent exportados; os arquivos rev-001 estão vazios. |  |
| RFC-0115 | Footer Component | Draft | Implementada, sem pendência localizada | createHeaderComponent, createMenuComponent e createFooterComponent exportados; os arquivos rev-001 estão vazios. |  |
| RFC-0116 | AlarmsSummaryTooltip | Draft - Não Liberada | Inconclusiva | AlarmsSummaryTooltip existe, é exportado e consumido por MenuView; a RFC diz "não liberada" e lista a integração com API como pendente. |  |
| RFC-0117 | EnergyPanel Component | Draft | Gerou itens | createEnergyPanel/createWaterPanel exportados e usados no HO; ainda carregam dados de exemplo de fábrica. | LIB-BKL-057 |
| RFC-0118 | WaterPanel Component | Draft | Gerou itens | createEnergyPanel/createWaterPanel exportados e usados no HO; ainda carregam dados de exemplo de fábrica. | LIB-BKL-057 |
| RFC-0119 | TemperaturePanel Component | Draft | Gerou itens | createTemperaturePanel não existe na lib; o HO renderiza inline. | LIB-BKL-061 |
| RFC-0120 | Theme System | Implemented | Implementada, sem pendência localizada | Sistema de tema em uso (createMyIOTheme é evolução posterior). |  |
| RFC-0121 | TelemetryGrid Component | Implemented | Implementada, sem pendência localizada | Componente/padrão presente e consumido. |  |
| RFC-0122 | Migração LogHelper | Draft | Implementada, sem pendência localizada | createLogHelper exportado (src/utils/logHelper.js) e usado; o item "atualizar outros widgets" não tem critério verificável. |  |
| RFC-0123 | ModalHeader | Implemented | Implementada, sem pendência localizada | Componente/padrão presente e consumido. |  |
| RFC-0124 | Card união de devices (rascunho vazio) | arquivo de 1 linha | Inconclusiva | Rascunho vazio. |  |
| RFC-0126 | MenuShoppingFilterSync | Implemented | Implementada, sem pendência localizada | Componente/padrão presente e consumido. |  |
| RFC-0127 | CustomerCard Component | Draft | Implementada, sem pendência localizada | createCustomerCard (v1/v2) exportado. |  |
| RFC-0128 | Subcategorização de equipamentos | sem status | Implementada, sem pendência localizada | src/utils/devices/equipmentCategory.js exportado; classificação depois generalizada pela RFC-0207 (agente B). |  |
| RFC-0129 | UserInfo | Draft | Implementada, sem pendência localizada | UsersSummaryTooltip e fetch de usuários presentes. |  |
| RFC-0130 | Refatoração Energy/Water view HO | sem status | Implementada, sem pendência localizada | Mapa de extração aplicado (9 arquivos citam a RFC). |  |
| RFC-0132 | EnergyPanel — migração | Draft | Gerou itens | Painéis migrados para componente; o fallback mock permanece. | LIB-BKL-057 |
| RFC-0133 | WaterPanel — migração | Draft | Gerou itens | Painéis migrados para componente; o fallback mock permanece. | LIB-BKL-057 |
| RFC-0134 | Showcase de simulação MAIN_UNIQUE | IMPLEMENTED | Implementada, sem pendência localizada | showcase/main-unique-datasource existe. |  |
| RFC-0135 | Fila de notificação Telegram | Draft | Inconclusiva | Fila Telegram em rule chain do ThingsBoard: fora deste repositório, sem evidência local. |  |
| RFC-0138 | Sync de data do header na troca de domínio | sem status | Implementada, sem pendência localizada | Fix referenciado no código dos widgets. |  |
| RFC-0140 | Fix consumo widget de água | sem status | Implementada, sem pendência localizada | Fix referenciado no código dos widgets. |  |
| RFC-0141 | Export PDF premium | sem status | Ideia futura | buildDeviceIdentifier e o PDF por categoria não existem; o PDF de relatório veio pelo AllReport (RFC-0223, agente B). |  |
| RFC-0142 | Classificação de ocultos | sem status | Implementada, sem pendência localizada | Fix referenciado no código dos widgets. |  |
| RFC-0143 | DeviceGridWidgetFactory | Phase 1-5 Complete | Implementada, sem pendência localizada | DeviceGridWidgetFactory exportado. |  |
| RFC-0144 | Biblioteca de onboarding | sem status | Implementada, sem pendência localizada | Entregue em escopo reduzido: tour de onboarding em AnnotationsTab e openOnboardModal; a biblioteca genérica de tours não foi construída. |  |
| RFC-0145 | TelemetryGridShopping | Draft | Implementada, sem pendência localizada | Componentes *-shopping exportados e usados pelo v-5.4.0. |  |
| RFC-0146 | HeaderShopping | Draft | Implementada, sem pendência localizada | Componentes *-shopping exportados e usados pelo v-5.4.0. |  |
| RFC-0147 | MenuShopping | Draft | Implementada, sem pendência localizada | Componentes *-shopping exportados e usados pelo v-5.4.0. |  |
| RFC-0148 | TelemetryInfoShopping | Draft | Implementada, sem pendência localizada | Componentes *-shopping exportados e usados pelo v-5.4.0. |  |
| RFC-0149 | FooterShopping | Draft | Substituída | createFooterShoppingComponent não existe; o v-5.4.0 usa createFooterComponent (paridade tratada na RFC-0211, agente B). |  |
| RFC-0150 | Pauta consolidada (roadmap jan/2026) | Proposta | Gerou itens | Pauta de reunião com 25 frentes, sem atualização desde jan/2026. | LIB-BKL-090 |
| RFC-0151 | Imagens em anotações | rascunho sem status | Gerou itens | Não implementado. | LIB-BKL-032 |
| RFC-0152 | Painéis de Indicadores Operacionais | In Progress (doc principal); Fases 4/5 PENDING | Gerou itens | As 5 fases têm código; a Lista Geral segue em mock e a liberação é por flag. | LIB-BKL-055, LIB-BKL-056 |
| RFC-0153 | Cards operacionais arrastáveis/selecionáveis | sem status | Implementada, sem pendência localizada | device-operational-card-grid e operational-comparison-modal exportados. |  |
| RFC-0154 | Timeline MTBF | feedback sem status | Gerou itens | Feedbacks de UX sem rastreio de incorporação. | LIB-BKL-062 |
| RFC-0155 | Equipamentos por status (feedback) | feedback sem status | Gerou itens | Feedbacks de UX sem rastreio de incorporação. | LIB-BKL-062 |
| RFC-0156 | Disponibilidade por período (feedback) | feedback sem status | Gerou itens | Feedbacks de UX sem rastreio de incorporação. | LIB-BKL-062 |
| RFC-0157 | Feedback do card de equipamento | feedback sem status | Gerou itens | Feedbacks de UX sem rastreio de incorporação. | LIB-BKL-062 |
| RFC-0158 | Componentes BAS | Draft | Implementada, sem pendência localizada | Componentes BAS em src/thingsboard/bas-components e src/components/bas-dashboard; o backlog BAS atual está no Jira (agente C). |  |
| RFC-0159 | Migração das funções de classificação | DRAFT | Substituída | A classificação migrou para a lib e depois para o perfil da RFC-0207 (agente B). |  |
| RFC-0160 | Bugfixes do dashboard BAS | Implemented | Implementada, sem pendência localizada | 20 itens marcados. |  |
| RFC-0165 | BAS Device Modal | Draft | Implementada, sem pendência localizada | BASControlPanel.ts existe em premium-modals/energy. |  |
| RFC-0167 | On/Off Device Modal | Draft | Gerou itens | Modal em uso no MAIN_BAS; timeline com fallback mock. | LIB-BKL-078 |
| RFC-0168 | Cards de ambiente por ASSET_AMBIENT | Draft | Implementada, sem pendência localizada | ASSET_AMBIENT tratado em MAIN_BAS (41 ocorrências). |  |
| RFC-0169 | Ambiente Detail Modal | Implemented | Implementada, sem pendência localizada | Modal exportado e usado por MAIN_BAS. |  |
| RFC-0170 | Ambiente Group Modal | Implemented | Implementada, sem pendência localizada | Modal exportado e usado por MAIN_BAS. |  |
| RFC-0171 | getDeviceProfileByDevice (rascunho) | rascunho | Implementada, sem pendência localizada | Helpers de tipo de device existem nos cards v5/v6. |  |
| RFC-0173 | Sidebar Menu premium | Draft | Implementada, sem pendência localizada | sidebar-menu exportado e usado por MAIN_BAS. |  |
| RFC-0174 | Integrations Modal | Implemented | Implementada, sem pendência localizada | Modal exportado e usado por MAIN_BAS. |  |
| RFC-0175 | Alarmes com dados reais (AlarmService) | Draft | Gerou itens | AlarmService/AlarmApiClient implementados (src/services/alarm); a Lista Geral segue em mock e o WebSocket não foi iniciado. | LIB-BKL-055, LIB-BKL-010 |
| RFC-0176 | GCDR Sync Modal | Draft | Implementada, sem pendência localizada | openGCDRSyncModal exportado; o fluxo efetivo é o sync inline da RFC-0186. |  |
| RFC-0177 | Widget ALARM single-shopping | Draft | Implementada, sem pendência localizada | Widget ALARM v-5.2.0 implementado (controller de 741 linhas). |  |
| RFC-0178 | Integração filtro do header × alarmes | Proposed | Implementada, sem pendência localizada | myio:alarm-filter-change emitido pelo HEADER e ouvido pelo ALARM; o relatório de alarmes foi para o hub de relatórios (RFC-0238/0239, agente B). |  |
| RFC-0179 | Enriquecimento de nome de device em alarmes | Draft / Discussion | Implementada, sem pendência localizada | _enrichAlarms no widget ALARM e deviceNameMap no AlarmService; as perguntas de desenho ficaram sem registro de resposta. |  |
| RFC-0180 | Aba Alarmes no Settings + prefetch | Implemented | Gerou itens | Aba e prefetch em uso; a paginação do prefetch segue pendente. | LIB-BKL-068 |
| RFC-0181 | Item Relatórios no MENU | Draft | Implementada, sem pendência localizada | Implementado; os sub-relatórios "Deferred" foram retomados pelo hub de relatórios (RFC-0238/0239, agente B). |  |
| RFC-0182 | Classificação por grupo no orquestrador | Implemented | Implementada, sem pendência localizada | Presente no MAIN_VIEW v-5.2.0. |  |
| RFC-0183 | AlarmServiceOrchestrator + badge | Implemented | Implementada, sem pendência localizada | Presente no MAIN_VIEW v-5.2.0. |  |
| RFC-0184 | Rotina Check & Fix | Proposed | Gerou itens | Fase CHECK implementada no openUpsellModal; a fase FIX foi adiada pela própria RFC. | LIB-BKL-023 |
| RFC-0185 | PresetupGateway | sem status | Implementada, sem pendência localizada | createPresetupGateway exportado e usado no TELEMETRY; as perguntas abertas são refinamentos. |  |
| RFC-0186 | GCDR Sync com TB como fonte da verdade | Aguardando aprovação | Implementada, sem pendência localizada | Implementado em src/thingsboard/GCDR-Upsell-Setup/v.2.0.0/controller.js:1677+. |  |
| RFC-0187 | Deep scan de contaminação entre customers | Proposed | Gerou itens | Deep scan não implementado. | LIB-BKL-016 |
| RFC-0188 | lastTelemetryTs da Data Apps API para offline | Proposed — awaiting approval | Implementada, sem pendência localizada | Implementado em MAIN_VIEW/controller.js:10225. |  |
| RFC-0189 | Offline de temperatura via Data Apps API | Proposed — awaiting approval | Gerou itens | Implementado atrás de setting desligado; validação e limiar do HO pendentes. | LIB-BKL-073, LIB-BKL-072 |
| RFC-0190 | Gestão de Usuários | Proposed (original) / Implemented (rev-001) | Gerou itens | Modal implementado; perguntas da V2 abertas. | LIB-BKL-041 |
| RFC-0191 | Enqueue-close de alarmes ao desatribuir regra | Proposed | Implementada, sem pendência localizada | gcdrEnqueueCloseAlarms em MAIN_VIEW e AlarmsTab. |  |
| RFC-0192 | Log de Notificações | Draft — Pending author review | Gerou itens | Só o toast foi feito; o log de notificações não existe. | LIB-BKL-069 |
| RFC-0193 | Toast de alarme encerrado | Implemented | Implementada, sem pendência localizada | Toast de alarme encerrado no MAIN_VIEW; limitações documentadas. |  |
| RFC-0194 | Dashboard padrão do customer | Proposed | Implementada, sem pendência localizada | Implementado no MENU v-5.2.0 (controller.js:1388) e no v-5.4.0. |  |
| RFC-0195 | Botão de sync job de devices (TELEMETRY) | Draft | Implementada, sem pendência localizada | btnSyncGCDR e modal de job presentes em TELEMETRY (controller e template); testes manuais sem registro. |  |
| RFC-0196 | TELEMETRY_INFO: filtro por grupo e erro de cálculo | Proposed | Implementada, sem pendência localizada | Implementado em TELEMETRY_INFO/controller.js:4137+ e em TELEMETRY. |  |
| RFC-0197 | Gestão de Papéis e Políticas | Proposed | Gerou itens | Abas de Políticas e Papéis implementadas; pontos de robustez a confirmar. | LIB-BKL-039 |
| RFC-0198 | Chamados / FreshDesk | Implemented | Gerou itens | Fases 1–4 entregues; validação (Fase 5) e proxy (Fase 6) abertos. | LIB-BKL-070, LIB-BKL-071 |
| RFC-0199 | MyIOAuthContext — guard de permissões | Draft — Design In Progress | Gerou itens | Contexto implementado; nenhum guard aplicado. | LIB-BKL-034 |
| RFC-0200 | deviceIcons: mapa compartilhado de imagens por tipo de device | Draft — Design In Progress | Implementada, sem pendência localizada | src/utils/devices/deviceIcons.ts existe e deviceIcons/getDeviceIcon estão em src/index.ts; status do doc está desatualizado; migração para slugs GCDR é possibilidade futura. |  |
| RFC-0201 | Sync MainDashboardShopping v-5.4.0 a partir do v-5.2.0 (guarda-chuva) | Draft — Design In Progress | Gerou itens | O plano da worktree (2026-12-10) declara o RFC desatualizado: o controller v-5.4.0 já tem 3.512 linhas e orquestradores; o trabalho restante está nos slices S0–S11. | LIB-BKL-001, LIB-BKL-002, LIB-BKL-003, LIB-BKL-004, LIB-BKL-006, LIB-BKL-005, LIB-BKL-007, LIB-BKL-011 |
| RFC-0202 | Dashboard Geradores Report (v5.2.0) | Draft — Design In Progress | Gerou itens | Nenhum widget 'Geradores Report' localizado em src/thingsboard; 7 perguntas abertas (unidades, prefixo de asset, branch/rollout). | LIB-BKL-053 |
| RFC-0203 | Botão de Anotações no HEADER (painel cross-domain) | Approved — Ready for Implementation | Implementada, sem pendência localizada | buildAnnotationServiceOrchestrator e getHeaderAnnotationsPanel exportados e consumidos; status do doc desatualizado; itens fora de escopo são futuros sem compromisso. |  |
| RFC-0204 | Modal 'Carregando dados' esconde antes dos dados (diagnóstico) | Diagnóstico (sem implementação — aguardando decisão) | Inconclusiva | MAIN_VIEW já tem o singleton window.__myioBusyCtl (controller.js:8998), mas o doc não registra qual opção (A/B/C) foi adotada nem se o sintoma foi encerrado. |  |
| RFC-0205 | Premium Dialog (openConfirmDialog / openMessageDialog) | (sem campo Status) | Implementada, sem pendência localizada | Exportado em src/index.ts, teste em tests/premiumDialog.test.ts, usado por RFC-0237/0238/0243; perguntas abertas são de evolução futura. |  |
| RFC-0206 | Utilitários de nomes e códigos (Customer / Asset / Device) | Draft (design only) / feedback: accepted with changes | Gerou itens | Geradores das 3 fases existem (customer.ts, asset.ts, device.ts), mas os action items do feedback (mint*, endpoint /customers/exists, check de asset) não estão no código. | LIB-BKL-026 |
| RFC-0207 | Perfil de classificação de devices por customer | v1 e Phase B implementadas; v2 parcial; v3.1 implementada; v3.2 design only (revisão 2026-07-23) | Gerou itens | O MAIN_VIEW v-5.2.0 hoje lê e grava o perfil no GCDR (/entities/resolve e bulk-replace, rotulado 'RFC-0234 v2'), o que contradiz o status v3.2 do doc; seguem abertos a troca do motor v2 em produção e o save no v-5.4.0. | LIB-BKL-005, LIB-BKL-066 |
| RFC-0208 | AnnotationServiceOrchestrator: seed do datasource + gap-fetch | Draft | Substituída | Nada implementado em src/services/annotations; a migração para GCDR (RFC-0218/0219, uma chamada listByCustomer) elimina o N+1 que este RFC otimizava — substituição inferida, não declarada. |  |
| RFC-0209 | Controller enxuto: classificação/agregação em fonte única na lib | Proposed (2026-06-24) | Gerou itens | As fases 1–2 estão sendo entregues pelo slice S2 da worktree (src/components/shopping-dashboard, não commitado); a fase 3 (adoção no v-5.2.0/SIM) não começou. | LIB-BKL-001, LIB-BKL-065 |
| RFC-0210 | Paridade de settings do v-5.4.0 | Proposed (2026-06-24) | Gerou itens | Fase D (catálogo de relatórios dirigido pela árvore) depende de decisão registrada como pergunta 5 do plano v-5.4.0; demais fases não têm registro de conclusão. | LIB-BKL-002 |
| RFC-0211 | Paridade v-5.4.0: menu, footer, grid, info | Implemented (2026-06-24) — 22612fb4 | Gerou itens | Implementado, mas o próprio doc lista pendências (chrome das colunas do grid, shapes dos popups não validados em browser) que o plano v-5.4.0 absorve em S8–S10. | LIB-BKL-004, LIB-BKL-006 |
| RFC-0212 | Customer Insight Modal (domain-agnostic) | Proposed — design only, for discussion | Ideia futura | Sem código (openCustomerInsightModal ausente); pré-requisito classifyGcdrDevices só existe na worktree v-5.4.0; sem ticket nem compromisso de entrega. |  |
| RFC-0213 | ConsumptionTrendPanel (fork do Consumption7DaysChart com meta) | Proposed — design only | Gerou itens | Existe só a showcase (showcase/consumption-trend-panel/); o componente não existe em src/components nem em src/index.ts. | LIB-BKL-047 |
| RFC-0214 | Paridade do header v-5.4.0: Alarmes, Chamados, Anotações | Proposed — design only, not implemented | Gerou itens | Status desatualizado: os 3 botões e badges já existem no v-5.4.0 (plano da worktree §1); o restante (painéis na lib, filtro, wizard de chamado) está em S4 e S7. | LIB-BKL-001, LIB-BKL-003 |
| RFC-0215 | Hub de Configurações no v-5.4.0 | Phases 1+2+3 implemented (2026-07-02) on feat/rfc-0207-consolidated | Gerou itens | openSettingsHubModal exportado e usado; restam os 3 modais SuperAdmin inline (~1.150 linhas) no controller v-5.4.0 (S11) e o save de perfil ausente no v-5.4.0. | LIB-BKL-005 |
| RFC-0216 | Extração SQL de log_annotations (ThingsBoard) | PROPOSTO — aguardando aprovação | Implementada, sem pendência localizada | RFC só de consulta SQL; o levantamento de 2026-12-08 do plano de migração cumpre o papel de dump/oráculo; a pendência real está no plano de migração. |  |
| RFC-0217 | CustomerGoalsCard (small multiples) | PROPOSED — awaiting approval | Implementada, sem pendência localizada | createCustomerGoalsCard exportado (src/components/cards/customer-goals); status do doc desatualizado; perguntas abertas são refinamentos sem compromisso. |  |
| RFC-0218 | GcdrAnnotationsClient | PROPOSED — awaiting approval | Gerou itens | Cliente existe (src/components/gcdr-annotations/v1.0.0) e é exportado; consumido só pelo AnnotationsTab para ler anotações 'system'; Q2 (subárvore por customerId) segue aberta. | LIB-BKL-030, LIB-BKL-058 |
| RFC-0219 | Migração de anotações TB → GCDR no Shopping v-5.2.0 | PROPOSED — awaiting approval | Gerou itens | Nenhuma ocorrência de annotationsSource / source 'gcdr' em src; plano de execução detalhado em docs/PLANO-MIGRACAO-ANOTACOES-GCDR.md (rascunho de 2026-12-08). | LIB-BKL-028, LIB-BKL-029, LIB-BKL-030, LIB-BKL-031, LIB-BKL-035 |
| RFC-0220 | Migração de anotações para GCDR no Shopping v-5.4.0 | PROPOSED — awaiting approval | Gerou itens | Depende das mudanças de lib do RFC-0219, ainda não feitas. | LIB-BKL-033 |
| RFC-0221 | Migração de anotações para GCDR no Head Office UNIQUE | PROPOSED — awaiting approval | Gerou itens | createGcdrAnnotationsClient não é referenciado em src/thingsboard/MYIO-SIM; o plano coloca o Head Office por último (onda 3). | LIB-BKL-058 |
| RFC-0222 | Painel de preços de energia e água por customer | (sem campo Status) | Implementada, sem pendência localizada | openPricingPanel exportado; a persistência real foi tratada depois pelo RFC-0228 A1 e RFC-0241 (tariffApiClient contra a API de tarifas do GCDR). |  |
| RFC-0223 | AllReport: granularidade por device e seções colapsáveis | (sem campo Status; refinado em roundtable 2026-07-16) | Gerou itens | AllReportModal.ts não tem reportMode nem seções colapsáveis por device; fases P1–P5 não iniciadas. | LIB-BKL-049 |
| RFC-0224 | Recuperação graciosa da expiração do token da Ingestion | Approved with mandatory changes — consolidated | Gerou itens | src/services/ingestion não tem ingestionFetch; handleUnauthorizedError segue no MAIN_VIEW e não há consumidor de myio:token-expired. | LIB-BKL-036 |
| RFC-0225 | Modal de Metas: KPI 'Meta do Período' e abas Água/Temperatura travadas | Accept with changes — consolidated | Gerou itens | GoalsModal.ts não tem enabledDomains nem o KPI; MENU v-5.2.0 não computa capabilities. | LIB-BKL-042 |
| RFC-0226 | EnergyModal: KPIs, (i) de device, footer premium e novo PDF | Accept with changes — consolidated | Gerou itens | EnergyModalView.ts já usa createModalFooter, mas o stub #show-kpis-btn com alert('to be implemented') continua (linhas 573 e 1469). | LIB-BKL-051 |
| RFC-0227 | Metas × Consumo: botão de ajuda e guia em dados mock | Accept with changes — consolidated (design only) | Gerou itens | Fase 1 entregue (openMetasGuide exportado, testes metasGuide*.test.ts, usado em v5.2.0_UNIQUE e v5.4.0_UNIQUE); fases 2 e 3 dependem de respostas do PO. | LIB-BKL-046 |
| RFC-0228 | Metas financeiras: análise de gaps e índice de rollout | Proposed — index/gap RFC | Gerou itens | Track A tem código em src/components/financial-goals (budgetView, coverageView, deviceCategoryPanel, moneyRolloutGate, reportMoneyColumn); o rollout amplo depende dos itens B1/B2/B6 no GCDR. | LIB-BKL-043 |
| RFC-0229 | Config do customer no GCDR e botões de demanda granulares | (sem campo Status; companion do GCDR RFC-0057) | Gerou itens | featureButtons não existe em src; canShowDemandButtons segue em MAIN_VIEW/MENU/TELEMETRY; nenhuma leitura de /customers/:id/config. | LIB-BKL-015 |
| RFC-0230 | Código de produto de device v2 | (documentation-only RFC, revisado 2026-10-01) | Implementada, sem pendência localizada | src/utils/devices/device-product-code/ existe, é exportado em src/index.ts e tem showcase; resta atualizar as specs no gcdr.git (fora deste repo). |  |
| RFC-0231 | Central Status Card | Draft (for approval) | Implementada, sem pendência localizada | createCentralStatusCard exportado (src/components/cards/central-status/v1.0.0), com o adendo health de 2026-11-19 (5ae633f7); consumidor é o gcdr-frontend; status do doc desatualizado. |  |
| RFC-0233 | Mapa de visibilidade de features por usuário (restrict_view) | Draft (for validation) | Implementada, sem pendência localizada | Fase 1 presente em MAIN_VIEW, MENU, HEADER e FOOTER do v-5.2.0; fases 2–5 são possibilidades futuras; no v-5.4.0 entra via S5/S6 da worktree. |  |
| RFC-0234 | Transformadores sem dupla contagem (exclusão por device) | Revised draft (post BMAD roundtable) — for validation | Implementada, sem pendência localizada | excludedFromEntrada e buildExcludedFromEntradaNotice existem em MAIN_VIEW e TELEMETRY_INFO; o rótulo 'RFC-0234 v2' também nomeia, no código, o store GCDR do perfil de classificação, que o doc não descreve. |  |
| RFC-0235 | Dashboard Watchdog Container | Draft (for discussion) | Gerou itens | tools/dashboard-watchdog/ não existe; 8 perguntas abertas de ops/segurança bloqueiam a camada de autenticação. | LIB-BKL-086 |
| RFC-0236 | MYIO GCDR Shell e Login View | Draft rev. 5 — primeira implementação entregue; precisões de contrato pendentes para rev. 6 | Gerou itens | src/components/myio-gcdr-login exportado e com showcase; nenhum host consumidor neste repo; fases 2–5 do rollout estão com dono 'open'. | LIB-BKL-040 |
| RFC-0237 | Inventory Panel v2.0.0 | Implemented rev. 3 (2026-10-06); decisões D1–D4 abertas | Gerou itens | Mergeado em desenv (PR #143, 196ec5fd); calibração ao vivo deixou 4 decisões e o backfill de lifecycleStatus em aberto. | LIB-BKL-017 |
| RFC-0238 (Demand Panel v2) | Demand Panel v2: relatório multi-device com jobs no GCDR | Final rev. 4 + alinhamento rev. 5 (2026-10-11); frontend implementado | Gerou itens | openDemandPanelV2 exportado e integrado a MAIN_VIEW/MENU atrás de flag default off; bloqueio registrado: a chave GCDR do dashboard não tem reports:write. | LIB-BKL-050 |
| RFC-0238 (HO Command Center) | Head Office Portfolio Command Center | Proposed — product vision; no production behavior implied | Gerou itens | Visão de produto com plano de 7 fases e 8 decisões a fechar; nada construído; número colide com o RFC-0238 do Demand Panel. | LIB-BKL-059 |
| RFC-0239 | Reports Hub como componente da lib | Final rev. 5 — approved; phase 1 implemented | Gerou itens | Fases 1 e 2 mergeadas (PR #149, 559de0d5: MENU/MAIN_VIEW usam openReportsHub); a fase 3 (sequência de release) não tem registro no doc; follow-ups listados no §11. | LIB-BKL-052 |
| RFC-0240 | Devices manuais criados nos quatro sistemas | Draft rev. 1 — implemented for testing; credenciais admin ainda no widget | Gerou itens | Constantes MANUAL_PROV_* preenchidas em MAIN_VIEW/controller.js:2466-2473 (commit 46a1e9c9); o próprio RFC proíbe uso por clientes antes do endpoint de backend. | LIB-BKL-037, LIB-BKL-018 |
| RFC-0241 | Metas e Tarifas no menu de Configurações v-5.2.0 e modo R$ | rev. 2 + revisões 3–5 (ED-1389/1391/1390); fases 1–4 mergeadas (PR #161) | Gerou itens | openGoalsTariffsHub e moneyCategoryRule presentes no MAIN_VIEW; abertos: escopo tariffs:write nas chaves, tarifas por faixa horária e port para v-5.4.0. | LIB-BKL-044 |
| RFC-0242 | MYIO Bot como SDK embutível | Phase 0+1 implemented (uncommitted, segundo o doc); action plan aguardando aprovação | Gerou itens | Fases 0+1 (PR #176) e acesso via GCDR/fase 1b (PR #181, e394da00) estão em desenv; nenhum painel monta o bot (enableMyIOBot/_mountMyIOBot ausentes em src/thingsboard). | LIB-BKL-008, LIB-BKL-063 |
| RFC-0243 | Settings Modal → atualização ao vivo do device | rev. 5 — implemented in desenv; pending library publish, widget sync and real-dashboard validation | Gerou itens | PRs #182–#188 mergeados; o doc lista 6 passos de validação/rollout ainda abertos em 2026-12-03. | LIB-BKL-021 |
| RFC-0244 | Wizard de cadastro de device no Shopping (energia / Lojas) | Draft rev. 3 (2026-12-10), aprovado para planejamento; sem código do wizard | Gerou itens | Não há src/components/premium-modals/add-device-wizard; Slice A parcialmente gravado no GCDR de produção (namePrefix de 11 customers). | LIB-BKL-013, LIB-BKL-019, LIB-BKL-020, LIB-BKL-025 |

### 8.2 Branches e worktrees relevantes (31)

| Branch | Onde | Último commit | À frente / atrás | PR | Jira | Conteúdo em desenv | Propósito | Leitura |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `desenv` | local\|remote\|worktree:C:/Projetos/GitHub/myio/myio-js-library-PROD.git | 2026-12-10 | 0 / 0 |  |  | sim | Branch de integracao. (sem commit: M docs/rfcs/RFC-0244-Shopping-Add-Device-Wizard.md (+85/-5, sem commit); 4 stashes antigos (docs/jira, ajuste de pill do menu, .gitignore)) | ativa |
| `feat/v540-widget-migration` | local (sem upstream)\|worktree:C:/Projetos/GitHub/myio/myio-js-library-wt-v540-migration | 2026-12-11 | 2 / 0 |  | ED-1524 | nao | Migracao dos widgets Shopping v-5.2.0 para o controller v-5.4.0 (S0-S5: wiring, AlarmOrchestrator, data engine, auth context, header/notificacoes, tela de alarmes como componente). 30 arquivos, +4883/-393. Outro agente trabalhando agora. | ativa |
| `fix/ED-1413-dialogo-topo-anotacao-sistema` | remote | 2026-12-09 | 2 / 2 | #191 | ED-1413 | nao | Follow-up do ED-1413: dialogo 'Trocar etiqueta' acima do overlay da Settings e aviso quando o GCDR nega a anotacao Sistema. | aguardando-review |
| `fix/infotooltip-hover-passive` | local\|remote\|worktree:C:/Projetos/GitHub/myio/myio-js-lib-wt-infotooltip | 2026-09-29 | 1 / 1239 | #136 |  | nao | InfoTooltip: hover passivo (nao captura ponteiro), clique abre o interativo. Branch nasceu de main; em desenv o arquivo esta em src/utils/tooltips/InfoTooltip.ts (o PR toca src/utils/InfoTooltip.ts). | a-confirmar |
| `feat/ED-1453-rfc-0243-settings-live-update` | local (upstream gone)\|worktree:.claude/worktrees/agent-ac2de05e2dc196dd4 | 2026-12-02 | 0 / 73 | #182 (merged) | ED-1453 | sim | RFC-0243 fatia A. | superada-provavel |
| `feat/rfc-0243-a2-luc-irmaos-espaco` | local (upstream gone)\|worktree:.claude/worktrees/agent-a6bc6d67b43321ef5 | 2026-12-02 | 0 / 65 | #184 (merged) | ED-1453 | sim | RFC-0243 fatia A2. | superada-provavel |
| `feat/rfc-0243-fatia-b` | local (upstream gone)\|worktree:.claude/worktrees/agent-abd14d6481ee6813a | 2026-12-02 | 0 / 57 | #185 (merged) | ED-1462 | sim | RFC-0243 fatia B. | superada-provavel |
| `feat/rfc-0243-fatia-c` | local (upstream gone)\|worktree:.claude/worktrees/agent-a29308827842c5c91 | 2026-12-02 | 0 / 54 | #186 (merged) |  | sim | RFC-0243 fatia C. | superada-provavel |
| `feat/rfc-0243-o11-comercial-uniao` | local (upstream gone)\|worktree:.claude/worktrees/agent-a9d0aaa6c6850bb33 | 2026-12-02 | 0 / 49 | #187 (merged) |  | sim | RFC-0243 O-11. | superada-provavel |
| `docs/rfc-0243-status` | local (upstream gone)\|worktree:.claude/worktrees/agent-adc82b810c0abe608 | 2026-12-03 | 0 / 41 | #190 (merged) |  | sim | RFC-0243 rev. 5 (status). | superada-provavel |
| `fix/ED-1453-rfc-0243-fatia-a-ajustes \| feat/rfc-0242-bot-gcdr-access \| fix/ED-1391-modo-rs-all-report \| fix/ED-1389-modo-rs-telemetry-info \| feat/rfc-0241-part-b-money-mode \| pr166` | local (upstream gone / sem upstream) | 2026-11-03..2026-12-07 | 0 / 0 | #183 #181 #172 #171 #162 #166 (merged) | ED-1453 ED-1391 ED-1389 ED-1361 | sim | Branches locais ja mergeadas em desenv (ancestrais). | superada-provavel |
| `worktree-agent-* (9 branches)` | local | 2026-02-27 | 0 / 1239 |  |  | sim | Branches residuais de worktrees de agentes, todas apontando para main. | abandonada-provavel |
| `feat/ED-1350-temperature-modal-current-granularity` | local (upstream gone) | 2026-11-09 | 1 / 186 | #164 (merged) | ED-1350 | sim | Unico commit exclusivo e chore(release) 0.1.579 equivalente (git cherry '-'). | superada-provavel |
| `pr163` | local (sem upstream) | 2026-11-06 | 1 / 200 | #163 (fechado sem merge) | ED-1361 | sim | Checkout do PR #163 (rotulo das bombas / manuais em Lojas); sucessor #165 mergeado (SHORT_TAG_MAX presente em desenv). | superada-provavel |
| `feature/ED-1347` | remote | 2026-10-20 | 3 / 268 | #151 | ED-1347 | nao | MAIN_BAS: entrada 'Relatorios' no menu lateral usando o Reports Hub da lib (9 arquivos, +634/-6). | aguardando-review |
| `fix/presetup-gateway-ingestion` | local\|remote | 2026-10-20 | 2 / 263 | #152 |  | parcial | PresetupGateway (TELEMETRY v-5.2.0): hosts corretos do Ingestion e remocao de credenciais embutidas. O 2o commit (remocao do Pre-Setup-Constructor) ja esta em desenv (fa776285); o 1o nao. | aguardando-review |
| `feature/ED-1149` | remote | 2026-10-13 | 8 / 351 | #122 | ED-1149 | nao | Dual-read TB Customer Server Scope -> GCDR customer-config (customerConfigApiClient.ts, featureButtons nos widgets v-5.2.0). 34 arquivos, +3498/-429. | aguardando-review |
| `feat/rfc-0238-ho-portfolio-command-center` | local\|remote | 2026-10-11 | 1 / 283 | #146 |  | nao | Head Office v5.4.0_UNIQUE: secao 'Dashboard' no menu + utils/portfolio/buildPortfolioSnapshot (14 arquivos, +2122). | aguardando-review |
| `feat/temperature-api-fallback-ts001` | local\|remote | 2026-10-05 | 2 / 332 | #142 |  | nao | MAIN_VIEW v-5.2.0: setting temperatureApiFallbackThresholdPercent (volta ao dado do TB quando a API de temperatura falha em massa) + cenario de teste TS-001. | aguardando-review |
| `fix/ED-983-device-profile-save-refresh` | local\|remote | 2026-09-28 | 2 / 368 | #133 | ED-983 (Concluido) / ED-1395 | nao | Re-hidratar o dashboard apos salvar o Perfil de Dispositivos (flag force ate o TELEMETRY) + mensagem clara de 403 do GCDR. | aguardando-review |
| `docs/rfc-0231-central-status-card` | local\|remote | 2026-09-03 | 3 / 1239 | #123 |  | sim | RFC-0231 (docs). desenv ja tem docs/rfcs/RFC-0231-Central-Status-Card.md (versao 301 linhas maior) e a implementacao (#125, #169). O PR ainda apagaria .claude/CLAUDE.md. | superada-provavel |
| `fix/ED-1123-temperature-comparison-ingestion-api` | local\|remote | 2026-08-13 | 1 / 482 | #117 | ED-1123 (Concluido) | sim | Comparacao de temperatura via Ingestion (dataFetcher). desenv ja tem dataFetcher no TemperatureComparisonModal e no FOOTER v-5.2.0. | superada-provavel |
| `feat/ED-834` | remote | 2026-07-28 | 117 / 511 | #103 | ED-834 | parcial | BAS Melicidade: 'ajuste automacao e status' (centralId no MAIN_BAS, AmbienteGroupModal). 110 dos 117 commits sao historico antigo de desenv; diff efetivo +951/-8 em 12 arquivos. | a-confirmar |
| `feature/ED-1009` | remote | 2026-07-13 | 3 / 604 | #105 | ED-1008 (o PR cita ED-1009) | sim | GcdrAnnotationsClient. desenv recebeu o client por outro caminho (3a654275, 2026-09-17). | superada-provavel |
| `feature/ED-996` | remote | 2026-07-13 | 2 / 625 | #104 | ED-996 (Concluido) | parcial | Relatorio de temperatura zerado (media em vez de soma). desenv ja trata summaryType 'average' no DeviceReportModal; trecho do MENU nao comparado. | superada-provavel |
| `feat/ED-981` | local (upstream gone) | 2026-06-30 | 37 / 627 | #99 (merged em feat/rfc-0207-consolidated -> #98) | ED-981 (Concluido) | nao-verificado | Modal de Metas + RFC-0207; chegou a desenv via #98 (squash). | superada-provavel |
| `fix/rfc-0211-info \| fix/rfc-0211-menu \| fix/rfc-0211-footer` | local (sem upstream) | 2026-06-24 | 1 / 1239 |  |  | sim | Fixes de paridade v-5.4.0 (tooltips, menu, token de ingestao). Simbolos-chave (tooltipSpan, updateShoppingSelectorVisibility, buildIngestionToken) existem em desenv. | superada-provavel |
| `fix/rfc-0211-grid` | local (sem upstream) | 2026-06-24 | 1 / 1239 |  |  | nao | Grid v-5.4.0: acoes do card, drag-to-footer e icone info (buildInfoTriggerHTML ausente em desenv). Mesmo escopo da migracao ED-1524. | a-confirmar |
| `rfc-201` | local\|remote | 2026-05-18 | 17 / 778 | #70 (merged em integration/phase-2) |  | parcial | RFC-0201 fases 1-2 (pods A-J) para v-5.4.0; 7 commits sem equivalente em desenv. | superada-provavel |
| `feature-0201` | local (ahead 1 do remote)\|remote | 2026-04-30 | 21 / 817 |  |  | parcial | RFC-0201 fases 2-3 (sync button, toast de alarme fechado, default dashboard, MyIOAuthContext). 1 commit local nao enviado (pod M). tests/v-5.4.0/syncDevice.test.ts e customerDefaultDashboard.test.ts nao existem em desenv. | superada-provavel |
| `fix/ED-328` | remote | 2026-03-20 | 1 / 1106 |  | ED-328 (Concluido) | nao | ExclusionGroupsTab salvando no CUSTOMER SERVER_SCOPE (customerId). Trecho ausente em desenv; ticket concluido em 2026-03-27. | abandonada-provavel |

### 8.3 PRs consultados (13)

| PR | Título | Base ← head | Atualizado | Review | CI | Jira | Nota |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [#191](https://github.com/gh-myio/myio-js-library/pull/191) | fix(ED-1413): dialogos da Settings acima do overlay e aviso quando o GCDR nega as anotacoes Sistema | `desenv` ← `fix/ED-1413-dialogo-topo-anotacao-sistema` | 2026-12-09 | REVIEW_REQUIRED (sem reviews) | sem checks configurados | ED-1413 | Autor victorhjoe. MERGEABLE/BLOCKED. +275/-23, 9 arquivos. Follow-up do #178. |
| [#152](https://github.com/gh-myio/myio-js-library/pull/152) | fix(presetup): working Ingestion hosts + remove hardcoded Ingestion credentials | `desenv` ← `fix/presetup-gateway-ingestion` | 2026-12-08 | REVIEW_REQUIRED (sem reviews) | sem checks configurados |  | Autor rplago. Sem ticket. 263 commits atras. Metade do diff (remocao do Pre-Setup-Constructor) ja esta em desenv. |
| [#151](https://github.com/gh-myio/myio-js-library/pull/151) | feat(main-bas): integrate RFC-0239 reports hub | `desenv` ← `feature/ED-1347` | 2026-12-08 | CHANGES_REQUESTED (rplago, 2026-10-20) | sem checks configurados | ED-1347 | Autor victorhjoe. Commit 'address Reports Hub review feedback' no mesmo dia do review; sem re-review desde entao. Sucede o #150 (fechado). |
| [#146](https://github.com/gh-myio/myio-js-library/pull/146) | feat(ho): RFC-0238 Portfolio Command Center — secao Dashboard no menu | `desenv` ← `feat/rfc-0238-ho-portfolio-command-center` | 2026-12-08 | REVIEW_REQUIRED (sem reviews) | sem checks configurados |  | Autor rplago. Sem ticket. +2122/-5, 14 arquivos. |
| [#142](https://github.com/gh-myio/myio-js-library/pull/142) | feat(shopping-v520): temperature API fallback + TS-001 test scenario | `desenv` ← `feat/temperature-api-fallback-ts001` | 2026-12-08 | REVIEW_REQUIRED (sem reviews) | sem checks configurados |  | Autor rplago. Sem ticket. +313/-8. |
| [#136](https://github.com/gh-myio/myio-js-library/pull/136) | fix(InfoTooltip): hover = passive (never blocks the pointer), click = interactive | `main` ← `fix/infotooltip-hover-passive` | 2026-09-30 | REVIEW_REQUIRED (sem reviews) | sem checks configurados |  | Autor rplago. Unico PR com base em main (parada desde 02/2026). Sem ticket. Em desenv o arquivo mudou de pasta. |
| [#133](https://github.com/gh-myio/myio-js-library/pull/133) | fix(device-profile): re-hydrate dashboard after profile save + clearer GCDR 403 error (ED-983) | `desenv` ← `fix/ED-983-device-profile-save-refresh` | 2026-12-08 | REVIEW_REQUIRED (sem reviews) | sem checks configurados | ED-983 (Concluido); mesmo escopo de ED-1395 (aberto) | Autor rplago. +348/-30, 6 arquivos (MAIN_VIEW/MENU/TELEMETRY v-5.2.0 + v-5.4.0). |
| [#123](https://github.com/gh-myio/myio-js-library/pull/123) | docs(rfc-0231): add Central Status Card RFC | `desenv` ← `docs/rfc-0231-central-status-card` | 2026-12-08 | REVIEW_REQUIRED (sem reviews) | sem checks configurados |  | Autor rplago. Docs-only; RFC e implementacao ja em desenv via #125/#169. Remove .claude/CLAUDE.md. |
| [#122](https://github.com/gh-myio/myio-js-library/pull/122) | Feature/ed 1149 - Migrar Customer Server Scope (TB) -> GCDR customer-config + settings do widget MAIN_VIEW | `desenv` ← `feature/ED-1149` | 2026-12-08 | REVIEW_REQUIRED (sem reviews) | sem checks configurados | ED-1149 (EM REVISAO) + subtarefas ED-1171..1198; ED-1144 | Autor victorhjoe. +3498/-429, 34 arquivos, 351 commits atras. O snapshot docs/jira (08/09) diz 'PR #122 ja aprovado/mergeado' — o GitHub mostra aberto e sem review. |
| [#117](https://github.com/gh-myio/myio-js-library/pull/117) | fix(temperature): comparison modal uses ingestion API instead of stale TB telemetry (ED-1123) | `desenv` ← `fix/ED-1123-temperature-comparison-ingestion-api` | 2026-12-08 | REVIEW_REQUIRED (sem reviews) | sem checks configurados | ED-1123 (Concluido) | Autor rplago. Conteudo ja presente em desenv (dataFetcher). |
| [#105](https://github.com/gh-myio/myio-js-library/pull/105) | Feature/ed 1009 | `desenv` ← `feature/ED-1009` | 2026-12-08 | CHANGES_REQUESTED (rplago, 2026-07-10) | sem checks configurados | ED-1008 / ED-1009 | Autor victorhjoe. CONFLICTING. GcdrAnnotationsClient ja esta em desenv por outro commit. |
| [#104](https://github.com/gh-myio/myio-js-library/pull/104) | ED-996 - ajuste relatorio de temperatura | `desenv` ← `feature/ED-996` | 2026-12-08 | CHANGES_REQUESTED (rplago, 2026-07-10) | sem checks configurados | ED-996 (Concluido) | Autor victorhjoe. CONFLICTING. Correcao equivalente ja em desenv. |
| [#103](https://github.com/gh-myio/myio-js-library/pull/103) | ajuste automacao e status | `desenv` ← `feat/ED-834` | 2026-12-08 | REVIEW_REQUIRED (sem reviews) | sem checks configurados | ED-834 (PENDENTE, Highest) | Autor victorhjoe. 100 commits listados, corpo vazio, 511 commits atras; MERGEABLE/BLOCKED. |

### 8.4 Jira: filtros usados e tickets alcançados (154)

Coleta: 2026-12-11T13:55:00-03:00. Universo: 154. Coleta ao vivo em 2026-12-11 ~13:40-13:55 (-03:00) via MCP Atlassian. Projeto ED tem 802 abertos; o snapshot local de 09/12 (docs/jira/data.json, 710 Tarefa/Subtarefa/Bug) classifica 392 como Central/Firmware/HW (360 com titulo SW*/HW*, firmware Yocto — fora deste repo) e 186 como GCDR/Plataforma. O universo da lib foi montado assim: grupos do snapshot que nao sao Central/GCDR + tickets desses dois grupos que citam lib/dashboard/widget/Node-RED/RFC-02xx + chaves ED citadas em commits/branches/PRs + tickets criados desde 08/12. Padroes de titulo reais: '[Lib]', '[LIB]', '[Shopping v5.2.0]', '[Dashboard 5.2.0]', '[Dashboard 5.4.0]', '[HEAD OFFICE UNIQUE]', '[HEADOFFICE]', '[Dashboard BAS]', '[BAS]', '[BUG] [THINGSBOARD]', '[MELHORIA] [THINGSBOARD]', '[TABOAO]', '[MET-n]', '[UI-n]', '[PRE SETUP]', 'Validacao QA —', 'RFC-0xxx'. Nao ha componente/label Jira que isole a lib. Status ao vivo confirmado para todos os tickets do jiraIndex, exceto 23 subtarefas '[Grupo B]' da RFC-0229 (ED-1173..1176, 1178..1185, 1187..1197), cujo status vem do snapshot de 09/12 (amostra ao vivo: ED-1177, ED-1186, ED-1198). Sprint: o campo vem do snapshot; a Sprint 20 esta como 'future' no Jira.

- `project = ED AND statusCategory != Done  (count = 802, inclui Epicos/Historias)`
- `project = ED AND created >= "2026-12-08" ORDER BY key ASC  (54 tickets ED-1472..ED-1525)`
- `project = ED AND key in (<98 chaves lib/dashboards extraidas do snapshot docs/jira/data.json de 09/12>) ORDER BY key ASC`
- `project = ED AND key in (ED-328, ED-981, ED-983, ED-996, ED-1008..1011, ED-1013, ED-1119, ED-1123, ED-1141, ED-1144, ED-1147, ED-1149, ED-1171, ED-1172, ED-1177, ED-1186, ED-1198, ED-1226, ED-1250..1252, ED-1321, ED-1347, ED-1350, ED-1366, ED-1403, ED-1457, ED-1471, ED-1494)`
- `project = ED AND statusCategory != Done AND (text ~ "myio-js-library" OR summary ~ "Lib" OR summary ~ "widget" OR summary ~ "Dashboard 5.4.0" OR summary ~ "HEADOFFICE" OR summary ~ "Head Office" OR summary ~ "v5.4.0" OR summary ~ "v-5.4.0" OR summary ~ "Node-RED") AND key not in (<ja coletadas>)`
- `project = ED AND statusCategory != Done AND sprint in openSprints() AND key in (<49 chaves>)  (retornou 0: nao ha sprint ativa no board)`

| Chave | Resumo | Status | Responsável | Prioridade | Sprint | Evidência no código | Item |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [ED-1524](https://myio.atlassian.net/browse/ED-1524) | [Lib] Migração dos widgets Shopping v-5.2.0 → controller v-5.4.0 (componentização) + showcase | Itens Novos | Rodrigo Lago | Medium | nao-verificado (criado apos o snapshot) | branch local feat/v540-widget-migration@d6559632 (2 commits, sem push, sem PR) | LIB-BKL-001 |
| [ED-1010](https://myio.atlassian.net/browse/ED-1010) | [Dashboard 5.4.0] RFC-0220 — Annotations GCDR-first no controller v-5.4.0 | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | sem consumidor do GcdrAnnotationsClient em v-5.4.0/controller.js (desenv) | LIB-BKL-030 |
| [ED-1453](https://myio.atlassian.net/browse/ED-1453) | Dashboard Shopping v-5.2.0: Settings do device atualiza o dashboard na hora (RFC-0243, fatia A) | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PRs #182 #183 #184 #188 mergeados em desenv (02-04/12) | LIB-BKL-021 |
| [ED-1462](https://myio.atlassian.net/browse/ED-1462) | Dashboard Shopping v-5.2.0: troca de owner, status do card, troca de domínio e anotações ao vivo (RFC-0243, fatia B) | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #185 mergeado (02/12); fatia C #186, O-11 #187 | LIB-BKL-021 |
| [ED-1457](https://myio.atlassian.net/browse/ED-1457) | GCDR: anotação Sistema para troca de identifier (LUC) em POST /devices/:id/changes + batchId (RFC-0243) | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | contraparte GCDR (outro repo); consumidor na lib: fila GCDR da RFC-0243 | LIB-BKL-021 |
| [ED-1412](https://myio.atlassian.net/browse/ED-1412) | [Lib] L-1 — AnnotationsTab: exibir anotações do tipo Sistema (somente leitura) | PENDENTE | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #177 mergeado (01/12) | LIB-BKL-014 |
| [ED-1413](https://myio.atlassian.net/browse/ED-1413) | [Lib] L-2 — Settings: confirmar troca de etiqueta e registrar no GCDR (anotação Sistema) | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #178 mergeado (02/12) + follow-up PR #191 aberto | LIB-BKL-014 |
| [ED-1414](https://myio.atlassian.net/browse/ED-1414) | [Lib] L-3 — Detecção de alterações no formulário: destacar campos alterados e resumir antes de salvar | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada | LIB-BKL-022 |
| [ED-1415](https://myio.atlassian.net/browse/ED-1415) | [Lib] L-4 — Settings: registrar no GCDR toda alteração salva do dispositivo (diff) | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada | LIB-BKL-022 |
| [ED-1417](https://myio.atlassian.net/browse/ED-1417) | [Lib] L-5 — Settings: nova tab "Linha do Tempo" do dispositivo (fonte GCDR, com filtros) | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem aba timeline em src/components/premium-modals/settings (desenv) | LIB-BKL-022 |
| [ED-1418](https://myio.atlassian.net/browse/ED-1418) | [Lib] L-6 — Linha do Tempo: exportar relatório (PDF/CSV/XLS) do que está filtrado | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada | LIB-BKL-022 |
| [ED-1515](https://myio.atlassian.net/browse/ED-1515) | [Lib] Settings: indicador de campo alterado + confirmação única com de/para (extensão do ED-1413) | Itens Novos | Victor Hugo da Silva | Medium | nao-verificado (criado apos o snapshot) | sem evidência localizada (criado hoje; sobrepõe ED-1414) | LIB-BKL-022 |
| [ED-1516](https://myio.atlassian.net/browse/ED-1516) | [Lib] Settings: nova aba "Timeline" na modal de Configurações do device | Itens Novos | Victor Hugo da Silva | Medium | nao-verificado (criado apos o snapshot) | sem evidência localizada (criado hoje; sobrepõe ED-1417) | LIB-BKL-022 |
| [ED-1517](https://myio.atlassian.net/browse/ED-1517) | [Lib] Settings: aplicar alteração de cadastro também nos outros dispositivos do mesmo LUC | Itens Novos | Victor Hugo da Silva | Medium | nao-verificado (criado apos o snapshot) | base existente: spaceSiblings.ts / RFC-0243 fatia A2 (#184) para LUC | LIB-BKL-022 |
| [ED-1420](https://myio.atlassian.net/browse/ED-1420) | [Lib] C-1 — resolveComparisonPeriod() + computeComparison() | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | simbolos ausentes em src/ (desenv) | LIB-BKL-009 |
| [ED-1421](https://myio.atlassian.net/browse/ED-1421) | [Lib] C-2 — Card v5: chip de comparativo com o período anterior | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada | LIB-BKL-009 |
| [ED-1422](https://myio.atlassian.net/browse/ED-1422) | [Shopping v5.2.0] C-3 — MAIN_VIEW: buscar o período anterior no /summary e levar o comparativo até o card | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada | LIB-BKL-009 |
| [ED-1423](https://myio.atlassian.net/browse/ED-1423) | [Shopping v5.2.0] C-4 — Comparativo no total da coluna e no painel Informações de Energia | Itens Novos | Victor Hugo da Silva | Low | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada | LIB-BKL-009 |
| [ED-1390](https://myio.atlassian.net/browse/ED-1390) | [Shopping v5.2.0] Modo R$ — Report Device todo em reais | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #175 mergeado (25/11) | LIB-BKL-045 |
| [ED-1391](https://myio.atlassian.net/browse/ED-1391) | [Shopping v5.2.0] Modo R$ — All Report todo em reais | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #172 mergeado (24/11) | LIB-BKL-045 |
| [ED-1405](https://myio.atlassian.net/browse/ED-1405) | [Shopping v5.2.0] Modo R$ — "Resumo de Consumo" da modal de filtro continua em kWh | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #179 mergeado (08/12) | LIB-BKL-045 |
| [ED-1406](https://myio.atlassian.net/browse/ED-1406) | [Shopping v5.2.0] Modo R$ — tooltip "Resumo" (i) do header da coluna continua em kWh | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #180 mergeado (08/12) | LIB-BKL-045 |
| [ED-1408](https://myio.atlassian.net/browse/ED-1408) | [Shopping v5.2.0] Modo R$ — export PDF/XLS/CSV do header da coluna sai em kWh | Itens Novos | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada (nenhum commit/PR cita a chave) | LIB-BKL-045 |
| [ED-1476](https://myio.atlassian.net/browse/ED-1476) | Validação QA — Modo R$ 1/2: Resumo da modal com cobertura completa | Itens Novos | Letícia Camargo | Medium | backlog (snapshot 09/12) | valida PRs #179/#180 (ja em desenv e no release 0.1.606) | LIB-BKL-045 |
| [ED-1477](https://myio.atlassian.net/browse/ED-1477) | Validação QA — Modo R$ 2/2: cobertura incompleta, volta para kWh | Itens Novos | Letícia Camargo | Medium | backlog (snapshot 09/12) | valida PRs #179/#180 (ja em desenv e no release 0.1.606) | LIB-BKL-045 |
| [ED-1478](https://myio.atlassian.net/browse/ED-1478) | Validação QA — Tooltip (i) Resumo 1/2 | Itens Novos | Letícia Camargo | Medium | backlog (snapshot 09/12) | valida PRs #179/#180 (ja em desenv e no release 0.1.606) | LIB-BKL-045 |
| [ED-1479](https://myio.atlassian.net/browse/ED-1479) | Validação QA — Tooltip (i) Resumo 2/2 | Itens Novos | Letícia Camargo | Medium | backlog (snapshot 09/12) | valida PRs #179/#180 (ja em desenv e no release 0.1.606) | LIB-BKL-045 |
| [ED-1400](https://myio.atlassian.net/browse/ED-1400) | [Shopping v5.2.0] Deep link na URL: hash da aba do MENU e do settings do device | Itens Novos | Rodrigo Lago | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #174 mergeado (08/12) | LIB-BKL-012 |
| [ED-1473](https://myio.atlassian.net/browse/ED-1473) | Validação QA — Deep link 1/3 | Itens Novos | Letícia Camargo | Medium | backlog (snapshot 09/12) | valida PR #174 | LIB-BKL-012 |
| [ED-1474](https://myio.atlassian.net/browse/ED-1474) | Validação QA — Deep link 2/3 | Itens Novos | Letícia Camargo | Medium | backlog (snapshot 09/12) | valida PR #174 | LIB-BKL-012 |
| [ED-1475](https://myio.atlassian.net/browse/ED-1475) | Validação QA — Deep link 3/3 | Itens Novos | Letícia Camargo | Medium | backlog (snapshot 09/12) | valida PR #174 | LIB-BKL-012 |
| [ED-1361](https://myio.atlassian.net/browse/ED-1361) | [TABOÃO] Dashboard Shopping Taboão — 4 alterações validadas pela Allos | Itens Novos | Rodrigo Lago | High | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PRs #155 #165 #166 #167 mergeados | LIB-BKL-076 |
| [ED-1362](https://myio.atlassian.net/browse/ED-1362) | [TABOÃO] 1. Automação dos poços — B1/B2/S nos cards, modal de bombas e widget Poços/Cisternas | Itens Novos | Rodrigo Lago | High | backlog (snapshot 09/12) | PRs #155 #157 #158 mergeados; ED-1366 (dev) Concluído | LIB-BKL-076 |
| [ED-1363](https://myio.atlassian.net/browse/ED-1363) | [TABOÃO] 2. Retrolavagem — card virtual com o consumo e alerta de leitura inconsistente | Itens Novos | Rodrigo Lago | High | backlog (snapshot 09/12) | PR #165 (retrolavagem 5/5) mergeado; RetrolavagemTab em desenv | LIB-BKL-076 |
| [ED-1364](https://myio.atlassian.net/browse/ED-1364) | [TABOÃO] 3. Cards virtuais — medições sem medidor MYIO informadas pelo shopping (CSV) | Itens Novos | Rodrigo Lago | High | backlog (snapshot 09/12) | PR #155 (dispositivos manuais + Importar dados) mergeado; QA ED-1377 em andamento | LIB-BKL-076 |
| [ED-1365](https://myio.atlassian.net/browse/ED-1365) | [TABOÃO] 4. Tarifação dos lojistas — grupos de tarifa, exceção por loja, vigência, extrato | Itens Novos | Rodrigo Lago | High | backlog (snapshot 09/12) | parcial: RFC-0241 #161/#162 (Tarifas + modo R$) mergeados; extrato por loja nao localizado | LIB-BKL-076 |
| [ED-1354](https://myio.atlassian.net/browse/ED-1354) | [TABOÃO] Automação dos poços: indicadores de bombas e solenoide no card de poço + modais | Itens Novos | Rodrigo Lago | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PRs #155 #158 #160 mergeados | LIB-BKL-076 |
| [ED-1374](https://myio.atlassian.net/browse/ED-1374) | [BUG] [THINGSBOARD] [TABOÃO] CISTERNA_ENTRADA e CISTERNA listados em Poços/Cisternas | Itens Novos | Rodrigo Lago | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada | LIB-BKL-076 |
| [ED-1376](https://myio.atlassian.net/browse/ED-1376) | [MELHORIA] [TABOÃO] Reduzir o tempo de carregamento da aba Equipamentos do poço | Itens Novos | Rodrigo Lago | Lowest | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-076 |
| [ED-1377](https://myio.atlassian.net/browse/ED-1377) | [QA] [TABOÃO] 3. Cards virtuais | Em Andamento | Letícia Camargo | High | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | valida PR #155 | LIB-BKL-076 |
| [ED-1480](https://myio.atlassian.net/browse/ED-1480) | Validação QA — MAIN_VIEW onDestroy 1/2 | Itens Novos | Letícia Camargo | Medium | backlog (snapshot 09/12) | valida PR #167 (mergeado 08/12) | LIB-BKL-076 |
| [ED-1481](https://myio.atlassian.net/browse/ED-1481) | Validação QA — MAIN_VIEW onDestroy 2/2 | Itens Novos | Letícia Camargo | Medium | backlog (snapshot 09/12) | valida PR #167 (mergeado 08/12) | LIB-BKL-076 |
| [ED-1008](https://myio.atlassian.net/browse/ED-1008) | [LIB] RFC-0218 — GcdrAnnotationsClient: client de anotações na API GCDR | Itens Novos | Victor Hugo da Silva | High | backlog (snapshot 09/12) | em desenv desde 3a654275 (2026-09-17), src/components/gcdr-annotations/v1.0.0; PR #105 ficou orfao | LIB-BKL-030 |
| [ED-1009](https://myio.atlassian.net/browse/ED-1009) | [Dashboard 5.2.0] RFC-0219 — Annotations via GCDR no orquestrador (source: 'gcdr') | PENDENTE | Rodrigo Lago | Medium | backlog (snapshot 09/12) | parcial: AnnotationsTab usa o client (ED-1412); MAIN_VIEW/TELEMETRY v-5.2.0 ainda citam log_annotations e nao referenciam o client | LIB-BKL-030 |
| [ED-1011](https://myio.atlassian.net/browse/ED-1011) | [HEAD OFFICE UNIQUE] RFC-0221 — Annotations GCDR: 1 listByCustomer por shopping no welcome | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | sem uso de listByCustomer/GcdrAnnotationsClient em src/thingsboard/MYIO-SIM (desenv) | LIB-BKL-030 |
| [ED-1494](https://myio.atlassian.net/browse/ED-1494) | [Validação 1h] Dashboards do ThingsBoard: anotações continuam funcionando depois das mudanças no GCDR | Itens Novos | Letícia Camargo | High | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | relacionado: bc3dc471 fix(gcdr-annotations) envelope real (09/12, release 0.1.606) | LIB-BKL-030 |
| [ED-1448](https://myio.atlassian.net/browse/ED-1448) | Sá Cavalcante - Permissão para usuários aprovarem e arquivarem anotações no painel | Itens Novos | Rodrigo Lago | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada | LIB-BKL-030 |
| [ED-1471](https://myio.atlassian.net/browse/ED-1471) | GCDR: scopes das chaves de API dos dashboards (devices:write e annotations) — casos pendentes | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | contraparte GCDR; afeta gravacao de anotacoes/Settings pelos dashboards | LIB-BKL-030 |
| [ED-1353](https://myio.atlassian.net/browse/ED-1353) | [BUG] [THINGSBOARD] Modal Filtros Avançados das anotações com contagem incoerente | Itens Novos | Rodrigo Lago | Low | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-048 |
| [ED-1149](https://myio.atlassian.net/browse/ED-1149) | RFC-0229: Migrar Customer Server Scope (TB) → GCDR customer-config + settings do widget MAIN_VIEW | EM REVISÃO | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | PR #122 aberto sem review; customerConfigApiClient.ts e featureButtons ausentes em desenv | LIB-BKL-015 |
| [ED-1144](https://myio.atlassian.net/browse/ED-1144) | RFC-0229 (frontend): consumir GCDR customer config (featureButtons + dual-read no cutover) | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | mesmo escopo do PR #122 (ED-1149) | LIB-BKL-015 |
| [ED-1141](https://myio.atlassian.net/browse/ED-1141) | RFC-0057 DEC-14: Backfill de config TB SERVER_SCOPE → GCDR customers.config | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | contraparte GCDR; PR #122 diz substituir o backfill manual por DevTools | LIB-BKL-015 |
| [ED-1171](https://myio.atlassian.net/browse/ED-1171) | [Gap RFC-0229] Investigar disposição de "alarmRecipients" | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-015 |
| [ED-1172](https://myio.atlassian.net/browse/ED-1172) | [DROP] Remover atributos legados qt* do TB SERVER_SCOPE | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-015 |
| [ED-1173](https://myio.atlassian.net/browse/ED-1173) | [Grupo B] Avaliar/migrar setting do widget: enableCache | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1174](https://myio.atlassian.net/browse/ED-1174) | [Grupo B] Avaliar/migrar setting do widget: cacheTtlMinutes | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1175](https://myio.atlassian.net/browse/ED-1175) | [Grupo B] Avaliar/migrar setting do widget: enableStaleWhileRevalidate | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1176](https://myio.atlassian.net/browse/ED-1176) | [Grupo B] Avaliar/migrar setting do widget: maxCacheSize | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1177](https://myio.atlassian.net/browse/ED-1177) | [Grupo B] Avaliar/migrar setting do widget: debugMode | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1178](https://myio.atlassian.net/browse/ED-1178) | [Grupo B] Avaliar/migrar setting do widget: homologMode | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1179](https://myio.atlassian.net/browse/ED-1179) | [Grupo B] Avaliar/migrar setting do widget: domainsEnabled | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1180](https://myio.atlassian.net/browse/ED-1180) | [Grupo B] Avaliar/migrar setting do widget: excludeDevicesAtCountSubtotalCAG | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1181](https://myio.atlassian.net/browse/ED-1181) | [Grupo B] Avaliar/migrar setting do widget: enableAnnotationsOnboarding | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1182](https://myio.atlassian.net/browse/ED-1182) | [Grupo B] Avaliar/migrar setting do widget: alarmsApiBaseUrl | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1183](https://myio.atlassian.net/browse/ED-1183) | [Grupo B] Avaliar/migrar setting do widget: gcdrApiBaseUrl | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1184](https://myio.atlassian.net/browse/ED-1184) | [Grupo B] Avaliar/migrar setting do widget: dataApiHost | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1185](https://myio.atlassian.net/browse/ED-1185) | [Grupo B] Avaliar/migrar setting do widget: chartsBaseUrl | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1186](https://myio.atlassian.net/browse/ED-1186) | [Grupo B] Avaliar/migrar setting do widget: freshdeskApiKey | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1187](https://myio.atlassian.net/browse/ED-1187) | [Grupo B] Avaliar/migrar setting do widget: freshdeskDomain | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1188](https://myio.atlassian.net/browse/ED-1188) | [Grupo B] Avaliar/migrar setting do widget: shortDelayMinsToBypassOfflineStatus | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1189](https://myio.atlassian.net/browse/ED-1189) | [Grupo B] Avaliar/migrar setting do widget: maxSelection | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1190](https://myio.atlassian.net/browse/ED-1190) | [Grupo B] Avaliar/migrar setting do widget: enableTemperatureApiDataFetch | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1191](https://myio.atlassian.net/browse/ED-1191) | [Grupo B] Avaliar/migrar setting do widget: enableDeviceDataExport | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1192](https://myio.atlassian.net/browse/ED-1192) | [Grupo B] Avaliar/migrar setting do widget: enableReportButton | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1193](https://myio.atlassian.net/browse/ED-1193) | [Grupo B] Avaliar/migrar setting do widget: enabledReportItems | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1194](https://myio.atlassian.net/browse/ED-1194) | [Grupo B] Avaliar/migrar setting do widget: defaultThemeMode | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1195](https://myio.atlassian.net/browse/ED-1195) | [Grupo B] Avaliar/migrar setting do widget: darkMode (cores) | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1196](https://myio.atlassian.net/browse/ED-1196) | [Grupo B] Avaliar/migrar setting do widget: lightMode (cores) | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1197](https://myio.atlassian.net/browse/ED-1197) | [Grupo B] Avaliar/migrar setting do widget: goalsDefaultPeriodDays | Itens Novos (snapshot 09/12, não reconfirmado) | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1198](https://myio.atlassian.net/browse/ED-1198) | [Grupo B] Avaliar/migrar setting do widget: goalsThrottle | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | subtarefa da RFC-0229; sem evidência localizada | LIB-BKL-015 |
| [ED-1347](https://myio.atlassian.net/browse/ED-1347) | Inclusão no painel BAS do novo componente de Relatórios | Em Andamento | Victor Hugo da Silva | Medium | nao-verificado | PR #151 (CHANGES_REQUESTED em 20/10, com commit de resposta) | LIB-BKL-079 |
| [ED-834](https://myio.atlassian.net/browse/ED-834) | [BUG] [MELICIDADE] Inconsistência de status e falha no acionamento no "Deck Iluminação" | PENDENTE | Rodrigo Lago | Highest | backlog (snapshot 09/12) | PR #103 aberto desde 03/07, sem review | LIB-BKL-077 |
| [ED-838](https://myio.atlassian.net/browse/ED-838) | [BUG] [MELICIDADE] Falha ao salvar novo Agendamento no "Deck Iluminação" | Itens Novos | Victor Hugo da Silva | Highest | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-077 |
| [ED-1384](https://myio.atlassian.net/browse/ED-1384) | [Melicidade] Dados de água e energia pararam de ser exibidos no painel desde 07/11 | Itens Novos | Rodrigo Lago | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada | LIB-BKL-077 |
| [ED-926](https://myio.atlassian.net/browse/ED-926) | [Dashboard BAS] Tela de grupo Iluminação + Auto. (Seletora) com gráfico consolidado | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-080 |
| [ED-927](https://myio.atlassian.net/browse/ED-927) | [Dashboard BAS] Agendamento em grupo + feriado | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-080 |
| [ED-928](https://myio.atlassian.net/browse/ED-928) | [Dashboard BAS] Logs de acionamento | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-080 |
| [ED-929](https://myio.atlassian.net/browse/ED-929) | [Dashboard BAS] Implementação de alarmes | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-080 |
| [ED-930](https://myio.atlassian.net/browse/ED-930) | [Dashboard BAS] Desenvolver agrupamento de Iluminação + Seletora | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-080 |
| [ED-931](https://myio.atlassian.net/browse/ED-931) | [Dashboard BAS] Desenvolver agrupamento de Iluminação + Seletora (título idêntico ao ED-930) | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-080 |
| [ED-1040](https://myio.atlassian.net/browse/ED-1040) | [BUG] [BAS] Card de caixa d'água mostra "0,00 m³" em vez do nível (%) com deviceProfile TANK | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | possivelmente coberto por #132 (tank level card display, 28/09) e #160 (ED-1354) — nao confirmado | LIB-BKL-080 |
| [ED-1041](https://myio.atlassian.net/browse/ED-1041) | [BUG] [BAS] WaterTankModal exibe 100,0% quando o nível real é > 100% | Itens Novos | Rodrigo Lago | Low | backlog (snapshot 09/12) | relacionado: #173 (ED-1375, percentual real) — nao confirmado | LIB-BKL-080 |
| [ED-1217](https://myio.atlassian.net/browse/ED-1217) | BAS: modal de Integrações abre sempre em tema light | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-080 |
| [ED-1218](https://myio.atlassian.net/browse/ED-1218) | BAS: decidir destino do "PRESENTATION MODE" que força status online nos devices de água | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada (ticket de decisão) | LIB-BKL-080 |
| [ED-1395](https://myio.atlassian.net/browse/ED-1395) | [MELHORIA] [THINGSBOARD] Recarregar a tela automaticamente ao salvar o Perfil de Dispositivos | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | PR #133 aberto implementa exatamente isso | LIB-BKL-064 |
| [ED-983](https://myio.atlassian.net/browse/ED-983) | [BUG] [RFC-0207] Gestão de Perfil de Dispositivos não atualiza estado após salvar (Requer F5) | Concluído | Rodrigo Lago | Medium |  | PR #133 (cita ED-983) continua aberto; flag force ausente em desenv | LIB-BKL-064 |
| [ED-1013](https://myio.atlassian.net/browse/ED-1013) | AllReport: seletor Consolidado\|1d\|1h com seções colapsáveis por device e filtro de dias/horas | PENDENTE | Rodrigo Lago | Medium | backlog (snapshot 09/12) | RFC-0223 doc f9be51d5; AllReportModal.ts em desenv ja tem granularidade/Consolidado (41 ocorrencias) — criterio de aceite nao conferido | LIB-BKL-049 |
| [ED-1343](https://myio.atlassian.net/browse/ED-1343) | [BUG] [THINGSBOARD] Pop-up de confirmação de "Selecionar todos" aparece atrás do modal do relatório | Itens Novos | Rodrigo Lago | Highest | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada; relacionados: #129 (z-index) e PR #191 (dialogo acima do overlay) | LIB-BKL-048 |
| [ED-1344](https://myio.atlassian.net/browse/ED-1344) | [BUG] [THINGSBOARD] Tema escuro deixa o painel de relatório ilegível | Itens Novos | Rodrigo Lago | Highest | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada | LIB-BKL-048 |
| [ED-1267](https://myio.atlassian.net/browse/ED-1267) | West Plaza - Intervalo do relatório exibido inferior ao consultado | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | PR #134 mergeado (30/09) cita ED-1267 | LIB-BKL-048 |
| [ED-1465](https://myio.atlassian.net/browse/ED-1465) | Mogi - Ajustes de erros no Relatório Geral de Energia (Filtros & Ordenação e erro 401) | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-048 |
| [ED-1063](https://myio.atlassian.net/browse/ED-1063) | [MELHORIA] [THINGSBOARD] Sobreposição de valores no card "Informações de Energia" | Itens Novos | Rodrigo Lago | Low | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-048 |
| [ED-1397](https://myio.atlassian.net/browse/ED-1397) | [MELHORIA] [THINGSBOARD] Na aba Temperatura, desabilitar a seleção de data | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-048 |
| [ED-1296](https://myio.atlassian.net/browse/ED-1296) | [MELHORIA] [DASHBOARD] Gestão de usuários: select de Funções não apresenta informações | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-048 |
| [ED-1017](https://myio.atlassian.net/browse/ED-1017) | [UI-1] Footer Shopping v5.2.0 — paleta, label do device na seleção e chip premium | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-048 |
| [ED-1018](https://myio.atlassian.net/browse/ED-1018) | [UI-2] Auditoria de propagação da paleta (dark/light) em todos os módulos — Shopping | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-048 |
| [ED-877](https://myio.atlassian.net/browse/ED-877) | [BUG] [SÁ CAVALCANTE] HeadOffice — divergência na média de temperatura dos shoppings | Itens Novos | Rodrigo Lago | High | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-060 |
| [ED-879](https://myio.atlassian.net/browse/ED-879) | [BUG] [SÁ CAVALCANTE] HeadOffice — sem comparativo de média de temperatura após filtro por shopping | Itens Novos | Rodrigo Lago | High | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-060 |
| [ED-880](https://myio.atlassian.net/browse/ED-880) | [BUG] [SÁ CAVALCANTE] HeadOffice — comparativos somem após filtro por data | Itens Novos | Rodrigo Lago | Low | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-060 |
| [ED-881](https://myio.atlassian.net/browse/ED-881) | [BUG] [SÁ CAVALCANTE] HeadOffice — falha ao carregar lista de dispositivos conectados após filtragem | Itens Novos | Rodrigo Lago | Low | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-060 |
| [ED-882](https://myio.atlassian.net/browse/ED-882) | [BUG] [SÁ CAVALCANTE] HeadOffice — divergência de conectividade entre tela inicial e filtro | Itens Novos | Rodrigo Lago | High | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-060 |
| [ED-883](https://myio.atlassian.net/browse/ED-883) | [MELHORIA] [Sá Cavalcante] Listagem completa de dispositivos na filtragem | Itens Novos | Rodrigo Lago | Lowest | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-060 |
| [ED-864](https://myio.atlassian.net/browse/ED-864) | Montar mapa comparativo de dados e consumo entre Shoppings x Head Office 5.2.0 x 5.4.0 | Itens Novos | Letícia Camargo | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-060 |
| [ED-878](https://myio.atlassian.net/browse/ED-878) | [BUG] [PRAIA GRANDE] Média em Entrada Água Potável não faz sentido vs total de Litros do Dia | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-060 |
| [ED-1020](https://myio.atlassian.net/browse/ED-1020) | [MET-3] Metas Shopping v5.2.0 — padronizar 3 casas decimais | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-042 |
| [ED-1021](https://myio.atlassian.net/browse/ED-1021) | [MET-4] Metas Shopping v5.2.0 — travar abas Água/Temperatura (só @myio.com.br) | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-042 |
| [ED-1022](https://myio.atlassian.net/browse/ED-1022) | [MET-5] Metas Shopping v5.2.0 — Realizado destoa do Dashboard/HO | PENDENTE | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-042 |
| [ED-1023](https://myio.atlassian.net/browse/ED-1023) | [MET-6] Metas Head Office v5.4.0 — padronizar 3 casas decimais | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-042 |
| [ED-1024](https://myio.atlassian.net/browse/ED-1024) | [MET-7] Metas Head Office v5.4.0 — Analítico exibe SDI Total Realizado | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-042 |
| [ED-1025](https://myio.atlassian.net/browse/ED-1025) | [MET-8] Metas Head Office v5.4.0 — KPI "Total da Meta no Período" (parity) | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-042 |
| [ED-1031](https://myio.atlassian.net/browse/ED-1031) | [QA] Validar Analítico SDI Total Realizado (HO v5.4.0) | Itens Novos | Letícia Camargo | Medium | backlog (snapshot 09/12) | depende de ED-1024 | LIB-BKL-042 |
| [ED-1033](https://myio.atlassian.net/browse/ED-1033) | [BUG] [HEADOFFICE] [METAS] Régua de Entrada de água diverge da coluna "Entrada" — v.5.4.0 | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-042 |
| [ED-1340](https://myio.atlassian.net/browse/ED-1340) | Bug lib: library-version-checker não invalida a verificação pendente no destroy() | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | citado em be386a88 (docs RFC-0239); correcao nao localizada em src/components/library-version-checker/index.js | LIB-BKL-087 |
| [ED-1341](https://myio.atlassian.net/browse/ED-1341) | Build lib: check-bundle-size.mjs não executa no Windows e limites não refletem o bundle real | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | scripts/check-bundle-size.mjs e size-check.js seguem em desenv; correcao nao localizada | LIB-BKL-087 |
| [ED-1219](https://myio.atlassian.net/browse/ED-1219) | QA: validar dashboard Tabela Temp V5 (Souza Aguiar) após feature adjustmentSince | PENDENTE | Rodrigo Lago | Medium | backlog (snapshot 09/12) | feature em desenv (f27383d7, segundo memoria do projeto); deploy manual nas centrais nao verificavel | LIB-BKL-075 |
| [ED-1238](https://myio.atlassian.net/browse/ED-1238) | [BUG] [THINGSBOARD] Interpolação preenche mais slots do que o limite — Tabela Temp V5 | PENDENTE | Rodrigo Lago | High | backlog (snapshot 09/12) | PR #135 mergeado (30/09) cita ED-1235/1238/1239 | LIB-BKL-075 |
| [ED-1323](https://myio.atlassian.net/browse/ED-1323) | [BUG] [DASHBOARD] Filtros da tela MAN4 (Relatório de Temperatura) não funcionam após a primeira seleção | Itens Novos | Rodrigo Lago | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada | LIB-BKL-075 |
| [ED-1351](https://myio.atlassian.net/browse/ED-1351) | Shopping da Ilha - Inserir offset de temperatura | PENDENTE | Rodrigo Lago | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #144 (temperatura atual via Ingestion + offset) mergeado em 09/10 | LIB-BKL-075 |
| [ED-1050](https://myio.atlassian.net/browse/ED-1050) | Rio Poty - Verificação de temperaturas exibidas nos cards dos sensores | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-075 |
| [ED-1434](https://myio.atlassian.net/browse/ED-1434) | [Rio Poty] Sensores de temperatura indisponíveis no painel | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | sem evidência localizada (pode ser dado/central, nao codigo) | LIB-BKL-075 |
| [ED-1336](https://myio.atlassian.net/browse/ED-1336) | QA: testar a geração de relatórios de Demandas e Telemetrias (Demand Panel v2 / RFC-0238) | PENDENTE | Rodrigo Lago | High | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #147 mergeado (13/10) | LIB-BKL-054 |
| [ED-1337](https://myio.atlassian.net/browse/ED-1337) | QA regressão: dashboards v-5.2.0 e Head Office v-5.4.0 após mudanças na chamada summary do Ingestion | PENDENTE | Rodrigo Lago | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #145 mergeado (10/10) | LIB-BKL-054 |
| [ED-1268](https://myio.atlassian.net/browse/ED-1268) | QA: Testar recolher/expandir do MENU (seta flutuante) em várias resoluções | Itens Novos | Letícia Camargo | Medium | backlog (snapshot 09/12) | PRs #127/#128 mergeados (22/09) | LIB-BKL-054 |
| [ED-1283](https://myio.atlassian.net/browse/ED-1283) | Report-Gaps: modal "Verificar na Central" com comparação de telemetria bruta | EM REVISÃO | Letícia Camargo | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | nao-verificado se o codigo vive neste repo | LIB-BKL-054 |
| [ED-1328](https://myio.atlassian.net/browse/ED-1328) | Shopping da Ilha — configurar o Node-RED da central nova de ENTRADA | Em Andamento | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | operacao em central; docs de centrais em src/NODE-RED (nao inspecionados por seguranca) | LIB-BKL-084 |
| [ED-1334](https://myio.atlassian.net/browse/ED-1334) | Node-RED (aba Notifics): central manda triggered=true sem atender a condição — Campinas G0 Nova | Em Andamento | Victor Hugo da Silva | Highest | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | sem evidência localizada | LIB-BKL-084 |
| [ED-1119](https://myio.atlassian.net/browse/ED-1119) | [TESTE] Validar Telemetry Query API (/telemetry/*) do node-red-contrib-myio-api-flows | Itens Novos | Victor Hugo da Silva | Medium | backlog (snapshot 09/12) | sem evidência localizada | LIB-BKL-084 |
| [ED-1425](https://myio.atlassian.net/browse/ED-1425) | [api-flows] Bootstrap da CENTRAL_INITIAL_API_KEY ignorava o envelope do GCDR (fix v0.2.3) | Itens Novos | Rodrigo Lago | Highest | nao-verificado | titulo indica fix ja feito (v0.2.3); nao conferido neste repo | LIB-BKL-084 |
| [ED-1440](https://myio.atlassian.net/browse/ED-1440) | Campinas Shopping: migração dos devices das 5 centrais para a Central Subestação Principal | Itens Novos | Rodrigo Lago | High | backlog (snapshot 09/12) | b3d67339 (07/12): runbook e inventario da Subestacao Principal | LIB-BKL-084 |
| [ED-1506](https://myio.atlassian.net/browse/ED-1506) | West Plaza: ajuste de estrutura no padrão do Mogi (GCDR, presetup e central) | Itens Novos | Rodrigo Lago | Medium | nao-verificado (criado apos o snapshot) | 3a7b0016 (09/12): dump do cadastro West Plaza NOVA | LIB-BKL-084 |
| [ED-884](https://myio.atlassian.net/browse/ED-884) | [MELHORIA] [PRE SETUP] Campo opcional cliente pai ao adicionar cliente no PreSetup | Itens Novos | Rodrigo Lago | Lowest | backlog (snapshot 09/12) | widget Pre-Setup-Constructor removido de desenv (fa776285, descontinuado) | LIB-BKL-027 |
| [ED-971](https://myio.atlassian.net/browse/ED-971) | [BUG] [PRÉ-SETUP] Erro ao cadastrar um novo device no Mestre Álvaro | Itens Novos | Rodrigo Lago | High | backlog (snapshot 09/12) | idem — widget descontinuado; RFC-0244 (Add Device Wizard) trata o cadastro de device | LIB-BKL-027 |
| [ED-980](https://myio.atlassian.net/browse/ED-980) | [BUG] [PRE SETUP] Asset novo não exibe opção de gerar sugestão de nome | Itens Novos | Rodrigo Lago | Low | backlog (snapshot 09/12) | idem — widget descontinuado | LIB-BKL-027 |
| [ED-1236](https://myio.atlassian.net/browse/ED-1236) | Pre-Setup v2.0 — Sincronizar GCDR falha em "Mapeando árvore ThingsBoard" para Shopping Contagem | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | idem — Pre-Setup v.2.0.0 removido de desenv | LIB-BKL-027 |
| [ED-1403](https://myio.atlassian.net/browse/ED-1403) | MYIO Bot no ThingsBoard: habilitação por cliente, limites, sessões e permissões (RFC-0092) | Itens Novos | Rodrigo Lago | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | lado lib: PRs #176 (SDK + widget) e #181 (acesso via GCDR) mergeados | LIB-BKL-008 |
| [ED-1147](https://myio.atlassian.net/browse/ED-1147) | Reconciliar RFC-0230 com o spec-drift do device product-code (BOX=18, byte 12=switch/HIDR) | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | PRs #139/#140 (01-02/10) mexeram no registry (BOX->50, remove 16/17) — pode ja estar resolvido | LIB-BKL-067 |
| [ED-1305](https://myio.atlassian.net/browse/ED-1305) | [RFC-0236] Premium Login Modal — componente injetado na myio-js-library | Itens Novos | Rodrigo Lago | Medium | backlog (snapshot 09/12) | PR #141 mergeado (05/10) |  |
| [ED-1321](https://myio.atlassian.net/browse/ED-1321) | GCDR — Login pela myio-js-library 0.1.547 (createMyioGcdrLoginView) | Itens Novos | Rodrigo Lago | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | lado lib entregue (#141); adocao e no repo GCDR |  |
| [ED-1324](https://myio.atlassian.net/browse/ED-1324) | Inventory Panel v2.0.0 | Itens Novos | Rodrigo Lago | Low | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #143 mergeado (21/10) |  |
| [ED-1375](https://myio.atlassian.net/browse/ED-1375) | [BUG] [THINGSBOARD] Gráfico de Water Tank não converte para metros em "Nível (mca)" | Itens Novos | Rodrigo Lago | Highest | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #173 mergeado (24/11) |  |
| [ED-1386](https://myio.atlassian.net/browse/ED-1386) | Dashboard - Modal de confirmação de exclusão de tarifa | Em Andamento | Victor Hugo da Silva | Medium | Sprint 20 (snapshot 09/12; estado 'future' — openSprints() ao vivo retornou vazio) | PR #168 mergeado (23/11) |  |
| [ED-996](https://myio.atlassian.net/browse/ED-996) | Sá Cavalcante - Relatório de temperatura apresentando temperatura zerada | Concluído | Rodrigo Lago | Medium |  | PR #104 ainda aberto (CONFLICTING); correcao equivalente em desenv |  |
| [ED-1123](https://myio.atlassian.net/browse/ED-1123) | [BUG] Comparação de Temperatura (Footer) não mostra dados | Concluído | Rodrigo Lago | Medium |  | PR #117 ainda aberto; conteudo ja em desenv |  |
| [ED-328](https://myio.atlassian.net/browse/ED-328) | Fix para não contabilizar forçadamente cálculo de Trafo em Informações de Energia | Concluído | Victor Hugo da Silva | Medium |  | branch origin/fix/ED-328 nunca mergeada (trecho ausente em desenv) |  |
