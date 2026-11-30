/**
 * RFC-0242 — widget strings. pt-BR (default) mirrors gcdr-frontend's `bot`
 * namespace (widget/states/errors/chat), adapted to an embedded host.
 */
import type { MyIOBotLocale } from './types';

const ptBR = {
  title: 'MYIO Bot',
  subtitle: 'Pergunte sobre clientes, dispositivos, alarmes e OS',
  close: 'Fechar',
  newConversation: 'Nova conversa',
  openInGcdr: 'Abrir no GCDR',
  hideLauncher: 'Minimizar',
  maximize: 'Maximizar',
  restore: 'Restaurar',
  loading: 'Carregando…',
  emptyTitle: 'Como posso ajudar?',
  emptyHint: 'Pergunte sobre clientes, dispositivos, alarmes, manutenções e desempenho. A conversa fica salva no Bot da MYIO.',
  threadEmpty: 'Conversa vazia. Escreva a primeira pergunta.',
  placeholder: 'Pergunte algo…',
  send: 'Enviar',
  cancel: 'Cancelar resposta',
  thinking: 'Pensando…',
  hints: '/think força raciocínio · /tools força ferramentas',
  readOnly: 'Somente leitura',
  retry: 'Tentar de novo',
  dismiss: 'Fechar aviso',
  untitled: 'Sem título',
  restrictedTitle: 'Acesso restrito',
  restrictedText: 'Esta credencial não tem acesso ao MYIO Bot (permissão bot.chat.use ou API key com escopo bot:use).',
  disabledTitle: 'Bot não disponível neste ambiente',
  disabledText: 'A API do GCDR não expõe /bot neste ambiente (BOT_ENABLED desligado).',
  offTitle: 'Bot desligado',
  offText: 'O interruptor MASTER do bot está desligado. Um operador liga na aba Operação do GCDR.',
  offlineTitle: 'Sem conexão com o GCDR',
  offlineText: 'Não foi possível falar com a API (rede ou origem não autorizada em ALLOWED_ORIGINS).',
  errorTitle: 'Erro ao carregar',
  errorText: 'Não foi possível falar com a API.',
  memoriesUsed: '{count} memórias usadas',
  tokens: '{in} in / {out} out',
  degraded: 'Degradado de {from} para {to}',
  capped: 'Nível limitado de {from} para {to}',
  proposalsTitle: 'O bot propôs {count} memórias',
  proposalsHint: 'Rascunhos já criados na Memória. Aprove o que vale ou descarte.',
  proposalsReadOnly: 'Rascunhos criados na Memória; a curadoria é feita no GCDR.',
  approve: 'Aprovar',
  discard: 'Descartar',
  ok: 'OK',
  actionBadge: '1 ação aguardando',
  actionTitle: 'Ação aguardando confirmação',
  affected: '{count} itens afetados',
  expiresIn: 'Expira em {time}',
  expired: 'Expirada — peça de novo ao bot',
  confirm: 'Confirmar',
  cancelAction: 'Cancelar',
  actionConfirmed: 'Ação confirmada.',
  actionCancelled: 'Ação cancelada.',
  checkAgain: 'Verificar de novo',
  thisCustomer: 'este cliente',
  limitNote: 'Limite de uso do MYIO Bot atingido.',
  limitNoteUntil: 'Limite de uso do MYIO Bot atingido — volta em {date}.',
  backOn: 'volta em {date}',
  quotaFull: 'Cota mensal do MYIO Bot atingida ({meter}: {pct}%). O uso além dela é cobrado até o teto.',
  quotaWarn: 'Uso do MYIO Bot em {pct}% da cota mensal ({meter}).',
  meterTokens: 'tokens',
  meterMessages: 'mensagens',
  meterUsd: 'custo',
  access: {
    BOT_PLATFORM_OFF: ['MYIO Bot desligado', 'O MYIO Bot está desligado no momento. Tente novamente mais tarde.'],
    BOT_CUSTOMER_NOT_FOUND: ['Cliente não identificado', 'Não foi possível identificar o cliente desta conversa com o MYIO Bot.'],
    BOT_CUSTOMER_DISABLED: ['MYIO Bot não habilitado', 'O MYIO Bot não está habilitado para {customer}.'],
    BOT_CUSTOMER_SUSPENDED: ['MYIO Bot suspenso', 'O MYIO Bot está suspenso para {customer}.'],
    BOT_CHANNEL_NOT_ALLOWED: ['Canal não liberado', 'O MYIO Bot não está liberado neste canal para {customer}.'],
    BOT_PERMISSION_MISSING: ['Sem permissão', 'Você não tem permissão para usar o MYIO Bot. Peça acesso ao administrador.'],
    BOT_LIMIT_REACHED: ['Limite atingido', 'Limite de uso do MYIO Bot atingido.'],
    BOT_WRITE_NOT_ALLOWED: ['Ação não permitida', 'Você não tem permissão para executar ações pelo MYIO Bot neste cliente.'],
    BOT_MESSAGE_TOO_LONG: ['Mensagem longa demais', 'A mensagem é longa demais para o MYIO Bot. Resuma e envie de novo.'],
    BOT_SESSION_ENDED: ['Sessão encerrada', 'A sessão do MYIO Bot foi encerrada. Abra o bot novamente.'],
    BOT_USER_NOT_PROVISIONED: ['Usuário não cadastrado', 'Seu usuário ainda não foi cadastrado no MYIO Bot. Peça acesso ao administrador.'],
    default: ['MYIO Bot indisponível', 'O acesso ao MYIO Bot foi recusado ({code}).'],
  } as Record<string, [string, string]>,
  errors: {
    BOT_DISABLED: 'O bot está desligado (interruptor MASTER).',
    BOT_NO_ELIGIBLE_PROVIDER: 'Nenhum provedor elegível para este canal (política de dados).',
    BOT_PROVIDER_EXHAUSTED: 'Todos os provedores falharam ou estão indisponíveis. Tente de novo em instantes.',
    BOT_BUDGET_EXCEEDED: 'Orçamento diário excedido para este nível; a pergunta não foi enviada.',
    BOT_MEMORY_REJECTED: 'A memória foi recusada pelo filtro de escrita.',
    FORBIDDEN: 'Sem permissão para esta operação do bot.',
    NOT_FOUND: 'Não encontrado (ou fora do seu alcance).',
    TIMEOUT: 'A API demorou demais para responder.',
    NETWORK_ERROR: 'Sem conexão com o GCDR.',
    STREAM_INCOMPLETE: 'A resposta foi interrompida.',
  } as Record<string, string>,
};

type Strings = typeof ptBR;

const en: Strings = {
  title: 'MYIO Bot',
  subtitle: 'Ask about customers, devices, alarms and work orders',
  close: 'Close',
  newConversation: 'New conversation',
  openInGcdr: 'Open in GCDR',
  hideLauncher: 'Minimize',
  maximize: 'Maximize',
  restore: 'Restore',
  loading: 'Loading…',
  emptyTitle: 'How can I help?',
  emptyHint: 'Ask about customers, devices, alarms, maintenance and performance. The conversation is saved in the MYIO Bot.',
  threadEmpty: 'Empty conversation. Write the first question.',
  placeholder: 'Ask something…',
  send: 'Send',
  cancel: 'Cancel answer',
  thinking: 'Thinking…',
  hints: '/think forces reasoning · /tools forces tools',
  readOnly: 'Read only',
  retry: 'Try again',
  dismiss: 'Dismiss',
  untitled: 'Untitled',
  restrictedTitle: 'Restricted access',
  restrictedText: 'This credential has no access to the MYIO Bot (bot.chat.use permission or an API key with scope bot:use).',
  disabledTitle: 'Bot not available in this environment',
  disabledText: 'The GCDR API does not expose /bot here (BOT_ENABLED is off).',
  offTitle: 'Bot switched off',
  offText: 'The bot MASTER switch is off. An operator turns it on in the GCDR Operation tab.',
  offlineTitle: 'No connection to GCDR',
  offlineText: 'Could not reach the API (network, or origin not in ALLOWED_ORIGINS).',
  errorTitle: 'Failed to load',
  errorText: 'Could not talk to the API.',
  memoriesUsed: '{count} memories used',
  tokens: '{in} in / {out} out',
  degraded: 'Degraded from {from} to {to}',
  capped: 'Tier capped from {from} to {to}',
  proposalsTitle: 'The bot proposed {count} memories',
  proposalsHint: 'Drafts already created in Memory. Approve what is worth keeping or discard.',
  proposalsReadOnly: 'Drafts created in Memory; curation happens in GCDR.',
  approve: 'Approve',
  discard: 'Discard',
  ok: 'OK',
  actionBadge: '1 action waiting',
  actionTitle: 'Action waiting for confirmation',
  affected: '{count} items affected',
  expiresIn: 'Expires in {time}',
  expired: 'Expired — ask the bot again',
  confirm: 'Confirm',
  cancelAction: 'Cancel',
  actionConfirmed: 'Action confirmed.',
  actionCancelled: 'Action cancelled.',
  checkAgain: 'Check again',
  thisCustomer: 'this customer',
  limitNote: 'MYIO Bot usage limit reached.',
  limitNoteUntil: 'MYIO Bot usage limit reached — back on {date}.',
  backOn: 'back on {date}',
  quotaFull: 'Monthly MYIO Bot quota reached ({meter}: {pct}%). Usage above it is charged up to the cap.',
  quotaWarn: 'MYIO Bot usage at {pct}% of the monthly quota ({meter}).',
  meterTokens: 'tokens',
  meterMessages: 'messages',
  meterUsd: 'cost',
  access: {
    BOT_PLATFORM_OFF: ['MYIO Bot switched off', 'The MYIO Bot is switched off right now. Try again later.'],
    BOT_CUSTOMER_NOT_FOUND: ['Customer not identified', 'Could not identify the customer of this conversation.'],
    BOT_CUSTOMER_DISABLED: ['MYIO Bot not enabled', 'The MYIO Bot is not enabled for {customer}.'],
    BOT_CUSTOMER_SUSPENDED: ['MYIO Bot suspended', 'The MYIO Bot is suspended for {customer}.'],
    BOT_CHANNEL_NOT_ALLOWED: ['Channel not allowed', 'The MYIO Bot is not allowed on this channel for {customer}.'],
    BOT_PERMISSION_MISSING: ['No permission', 'You are not allowed to use the MYIO Bot. Ask your administrator for access.'],
    BOT_LIMIT_REACHED: ['Limit reached', 'MYIO Bot usage limit reached.'],
    BOT_WRITE_NOT_ALLOWED: ['Action not allowed', 'You are not allowed to run actions through the MYIO Bot for this customer.'],
    BOT_MESSAGE_TOO_LONG: ['Message too long', 'The message is too long for the MYIO Bot. Shorten it and send again.'],
    BOT_SESSION_ENDED: ['Session ended', 'The MYIO Bot session ended. Open the bot again.'],
    BOT_USER_NOT_PROVISIONED: ['User not provisioned', 'Your user is not registered in the MYIO Bot yet. Ask your administrator.'],
    default: ['MYIO Bot unavailable', 'Access to the MYIO Bot was refused ({code}).'],
  },
  errors: {
    BOT_DISABLED: 'The bot is switched off (MASTER switch).',
    BOT_NO_ELIGIBLE_PROVIDER: 'No eligible provider for this channel (data policy).',
    BOT_PROVIDER_EXHAUSTED: 'Every provider failed or is unavailable. Try again shortly.',
    BOT_BUDGET_EXCEEDED: 'Daily budget exceeded for this tier; the question was not sent.',
    BOT_MEMORY_REJECTED: 'The memory was refused by the write filter.',
    FORBIDDEN: 'No permission for this bot operation.',
    NOT_FOUND: 'Not found (or out of your reach).',
    TIMEOUT: 'The API took too long to answer.',
    NETWORK_ERROR: 'No connection to GCDR.',
    STREAM_INCOMPLETE: 'The answer was interrupted.',
  },
};

export type MyIOBotStringKey = Exclude<keyof Strings, 'errors' | 'access'>;

export interface Translator {
  (key: MyIOBotStringKey, vars?: Record<string, string | number>): string;
  error(code: string | null | undefined, fallback: string): string;
  /** Title + text of an RFC-0092 refusal code (`{customer}` / `{code}` filled in). */
  access(code: string, vars?: Record<string, string | number>): { title: string; text: string };
  /** True for an RFC-0092 code with its own title (the server message is shown as is). */
  isAccessCode(code: string | null | undefined): boolean;
  readonly locale: MyIOBotLocale;
}

const fill = (str: string, vars?: Record<string, string | number>) =>
  String(str).replace(/\{(\w+)\}/g, (_m, k: string) => (vars && vars[k] !== undefined ? String(vars[k]) : ''));

export function createTranslator(locale: MyIOBotLocale | undefined): Translator {
  const s = locale === 'en' ? en : ptBR;
  const t = ((key: MyIOBotStringKey, vars?: Record<string, string | number>) => fill(String(s[key]), vars)) as Translator;
  t.error = (code, fallback) => (code && s.errors[code]) || fallback;
  t.isAccessCode = (code) => !!code && code !== 'default' && Object.prototype.hasOwnProperty.call(s.access, code);
  t.access = (code, vars) => {
    const pair = (t.isAccessCode(code) ? s.access[code] : s.access.default) as [string, string];
    const v = { customer: s.thisCustomer, code, ...(vars || {}) };
    return { title: fill(pair[0], v), text: fill(pair[1], v) };
  };
  (t as { locale: MyIOBotLocale }).locale = locale === 'en' ? 'en' : 'pt-BR';
  return t;
}
