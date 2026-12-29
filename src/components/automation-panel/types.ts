/**
 * RFC-0246 — Automation panel (aba "Automação" do dashboard shopping).
 */

/** Papel de um device do ThingsBoard dentro de uma unidade de automação. */
export type AutomationDeviceRole = 'power' | 'auto' | 's2';

export type AutomationPowerState = 'on' | 'off' | 'unknown';
export type AutomationConnection = 'online' | 'offline' | 'waiting' | 'weak' | 'unknown';
/** Posição da chave automático/manual (canal `_AUTOMATICO`, somente leitura). */
export type AutomationMode = 'auto' | 'manual' | 'unknown';
export type AutomationKind = 'FANCOIL';

/** Device cru, como vem do ThingsBoard (nome + últimos valores). */
export type AutomationAnnotationType = 'pending' | 'maintenance' | 'activity' | 'observation';

/** Anotação ativa (não arquivada) do device, como fica em `log_annotations`. */
export interface AutomationAnnotation {
  type: AutomationAnnotationType;
  text: string;
  createdAt?: string;
  createdByName?: string;
  dueDate?: string;
}

export interface AutomationRawDevice {
  tbId: string;
  name: string;
  label?: string | null;
  /** Atributo `identifier` do device no ThingsBoard, quando existe. */
  identifier?: string | null;
  /** Atributo `log_annotations` (JSON) do device no ThingsBoard. */
  logAnnotations?: unknown;
  /** Atributos `gcdrDeviceId` e `tickets_items` do device (badges de alarme, incidente, OS e chamado). */
  gcdrDeviceId?: string | null;
  ticketsItems?: unknown;
  centralId?: string | null;
  slaveId?: number | string | null;
  status?: string | null;
  statusTs?: number | null;
  connectionStatus?: string | null;
  connectionTs?: number | null;
}

export interface AutomationParsedName {
  prefix: string;
  kind: AutomationKind;
  /** Número como está no nome (com zeros à esquerda), ex.: "07". */
  number: string;
  role: AutomationDeviceRole;
}

/** Um equipamento acionável (ex.: um fancoil): device de acionamento + device do modo automático. */
export interface AutomationUnit {
  key: string;
  kind: AutomationKind;
  number: string;
  label: string;
  /** Nome do device/canal de acionamento: é o que a central recebe em `/api/OnOff`. */
  deviceName: string;
  /** Atributo `identifier` do device (vazio quando não há). */
  identifier?: string;
  /** Anotações ativas do device (mesma fonte dos cards de telemetria: `log_annotations`). */
  annotations?: AutomationAnnotation[];
  /** Id do device no GCDR: chave dos badges de alarme, incidente e OS. */
  gcdrDeviceId?: string;
  /** Atributo `tickets_items` cru (fallback da contagem de chamados). */
  ticketsItems?: unknown;
  tbDeviceId: string;
  centralId: string | null;
  slaveId: number | null;
  /** Canal do acionamento na central (o de acionamento do padrão SW é o 0). */
  channel: number;
  power: AutomationPowerState;
  connection: AutomationConnection;
  mode: AutomationMode;
  lastStatusTs: number | null;
}

export interface AutomationGcdrOptions {
  /** Base da API já com `/api/v1`. */
  baseUrl: string;
  getAuthHeaders: () => Record<string, string> | Promise<Record<string, string>>;
}

export interface AutomationAvailability {
  enabled: boolean;
  /** De onde veio a resposta: endpoint próprio ou `customer.metadata.automation` (fallback). */
  source: 'endpoint' | 'metadata' | null;
  version?: string | number;
  updatedAt?: string | null;
  reason?: 'disabled' | 'not_found' | 'error';
}

export type AutomationAction = 'on' | 'off';

/** Registro de auditoria enviado ao GCDR depois de cada comando. */
export interface AutomationCommandAudit {
  commandId: string;
  centralId: string;
  slaveId: number;
  channel: number;
  target: 'power' | 'auto' | 's2';
  action: AutomationAction;
  result: 'success' | 'error';
  errorMessage?: string;
  requestedAt: string;
  deviceName?: string;
  tbDeviceId?: string;
  /** Usuário DECLARADO pelo painel (dado informado, não identidade comprovada). */
  userEmail?: string;
  userId?: string;
}

export interface AutomationTbOptions {
  /** Default: mesma origem. */
  baseUrl?: string;
  /** JWT do usuário logado no ThingsBoard, lido a cada chamada. */
  getJwt: () => string | null | undefined;
  /** UUID do customer no ThingsBoard. */
  customerId: string;
}

export interface AutomationDataSource {
  listUnits(signal?: AbortSignal): Promise<AutomationUnit[]>;
}

export interface AutomationPanelParams {
  title?: string;
  theme?: 'light' | 'dark';
  /** Cor de destaque (hex). Default: roxo MyIO. */
  accentColor?: string;
  /** Usuário pode ligar/desligar? `false` = cards somente leitura. Default: false (fail-closed). */
  canOperate?: boolean;
  /** Fonte dos dados; se omitida, usa `tb`. */
  dataSource?: AutomationDataSource;
  tb?: AutomationTbOptions;
  /** GCDR + customerId: habilitam a auditoria de comando. */
  gcdr?: AutomationGcdrOptions;
  gcdrCustomerId?: string;
  user?: { email?: string | null; id?: string | null };
  /** Intervalo de atualização em ms. Default 15000; 0 desliga. */
  pollMs?: number;
  /** Tempo máximo esperando a central confirmar o novo estado. Default 30000. */
  confirmTimeoutMs?: number;
  /** Substitui o envio do comando (testes/showcase). */
  sendCommand?: (unit: AutomationUnit, action: AutomationAction) => Promise<void>;
  /** Substitui a confirmação (testes/showcase). Deve resolver `true` para seguir. */
  confirm?: (unit: AutomationUnit, action: AutomationAction) => Promise<boolean>;
  onCommand?: (audit: AutomationCommandAudit) => void;
  /**
   * Botão "Agendar" do card. Default: abre o modal On/Off da lib (gráfico de uso + agendamentos
   * com dias da semana, intervalo, feriado e retentivo), que grava no atributo `schedules` do
   * device no ThingsBoard. `false` esconde o botão.
   */
  onOpenSchedule?: ((unit: AutomationUnit) => void) | false;
  /**
   * Contagens dos badges do card (alarmes, incidentes, OSs, chamados). Default: lê os orquestradores
   * que o dashboard publica em `window` (mesma fonte dos cards de telemetria). `false` desliga.
   */
  getBadges?: import('./badges').AutomationBadgeProvider | false;
  /**
   * Menus à esquerda do card (mesmo padrão dos cards de telemetria): Gráfico, Relatório e
   * Configurações. Default: Gráfico e Relatório abrem o modal On/Off na visão de gráfico (que
   * exporta CSV/PDF); Configurações abre o modal de configurações do device. `false` esconde.
   */
  onOpenChart?: ((unit: AutomationUnit) => void) | false;
  onOpenReport?: ((unit: AutomationUnit) => void) | false;
  onOpenSettings?: ((unit: AutomationUnit) => void) | false;
  /** Nome do cliente (usado no nome do PDF exportado pelo modal de agendamento). */
  customerName?: string;
  onError?: (err: unknown) => void;
}

export interface AutomationPanelController {
  refresh(): Promise<void>;
  setCanOperate(canOperate: boolean): void;
  setTheme(theme: 'light' | 'dark'): void;
  getUnits(): AutomationUnit[];
  destroy(): void;
}
