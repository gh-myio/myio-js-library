/**
 * Cria um device *_MANUAL no ThingsBoard (aba "Disp. Manuais" do Shopping v-5.2.0).
 *
 * - energia → deviceProfile/type `3F_MEDIDOR_MANUAL`, nome "3F <SIGLA>_LOJA_<NNN>_MANUAL"
 * - água    → deviceProfile/type `HIDROMETRO_MANUAL`, nome "Hidr. <SIGLA>_LOJA_<NNN>_MANUAL"
 *
 * O usuário informa só etiqueta (label) + identificador (atributo `identifier`). A SIGLA vem do
 * asset (ASSET_STB_DEVICES_MANUAIS → STB) e NNN é o próximo número livre do tipo no customer.
 *
 * Por baixo dos panos: dono = customer, relação `Contains` a partir do asset do customer
 * cujo nome termina em `_DEVICES_MANUAIS` (ex.: ASSET_STB_DEVICES_MANUAIS) e atributos
 * SERVER_SCOPE `deviceProfile` + `identifier`. Se uma etapa posterior à criação falhar, o
 * device criado é removido para não deixar órfão.
 */

export type ManualDeviceDomain = 'energy' | 'water';

export const MANUAL_DEVICE_PROFILES: Record<ManualDeviceDomain, string> = {
  energy: '3F_MEDIDOR_MANUAL',
  water: 'HIDROMETRO_MANUAL',
};

const NAME_PREFIX: Record<ManualDeviceDomain, string> = {
  energy: '3F ',
  water: 'Hidr. ',
};

export const MANUAL_ASSET_SUFFIX = '_DEVICES_MANUAIS';

export interface CreateManualDeviceParams {
  domain: ManualDeviceDomain;
  /** Etiqueta (label) exibida no card */
  label: string;
  /** Identificador (atributo `identifier`; também compõe o nome do device) */
  identifier: string;
  /** Customer TB dono do device (e do asset *_DEVICES_MANUAIS) */
  customerId: string;
  /** JWT do ThingsBoard (string ou função async — ex.: MyIOUtils.getFreshTbToken) */
  token: string | (() => string | Promise<string>);
  /** Base da API TB; default '' (mesma origem do dashboard) */
  baseUrl?: string;
  /** Injeção para testes; default window.fetch */
  fetchImpl?: typeof fetch;
  /**
   * RFC-0240: nome já reservado pelo plano (o mesmo usado no GCDR/Ingestion/Central). Com nome fixo
   * não há retry de numeração — nome duplicado vira erro, para os 4 sistemas não divergirem.
   */
  name?: string;
  /** RFC-0240: atributos SERVER_SCOPE extras (centralId, slaveId, ingestionId, gcdrDeviceId, …) */
  extraAttributes?: Record<string, unknown>;
  /** Device normal (não manual): profile escolhido (ex.: 3F_MEDIDOR). Default = profile *_MANUAL do domínio. */
  deviceProfile?: string;
  /** Device normal: asset de destino já resolvido (ex.: DevicesSemAsset<Customer>). Exige `name`. */
  asset?: { id: string; name: string };
  /**
   * RFC-0244: `additionalInfo` enviado NO POST de criação (marcador atômico com o device —
   * ex.: `{ provisioningBatchId, provisioningItemKey }`).
   */
  additionalInfo?: Record<string, unknown>;
  /** RFC-0244: chamado logo após o POST do device voltar, antes de dono/relação/atributos (diário do wizard). */
  onDeviceCreated?: (deviceId: string) => void;
  /**
   * RFC-0244: `false` desliga o DELETE interno quando uma etapa posterior falha (o wizard decide a
   * compensação e a registra). Default `true` — comportamento legado.
   */
  compensateOnError?: boolean;
}

/** RFC-0244: resultado da compensação (DELETE do device) — nunca mais engolido. */
export interface ManualDeviceCompensation {
  attempted: boolean;
  ok: boolean;
  error?: string;
}

/** Etapa do pós-criação em que o device está: dono → relação → atributos → concluído. */
export type ManualDeviceCompletionStep = 'owner' | 'relation' | 'attrs' | 'done';

/** Profiles oferecidos no "+" dos widgets normais (device real, com central). */
export const STANDARD_DEVICE_PROFILES: Record<ManualDeviceDomain, string[]> = {
  energy: [
    '3F_MEDIDOR',
    'ENTRADA',
    'RELOGIO',
    'SUBESTACAO',
    'TRANSFORMADOR',
    'ELEVADOR',
    'ESCADA_ROLANTE',
    'CHILLER',
    'FANCOIL',
    'BOMBA_CAG',
    'BOMBA_HIDRAULICA',
    'BOMBA_INCENDIO',
    'BOMBA_POCO',
    'MOTOR',
  ],
  water: ['HIDROMETRO', 'HIDROMETRO_AREA_COMUM', 'HIDROMETRO_SHOPPING', 'HIDROMETRO_ENTRADA'],
};

/** Lojas (3F_MEDIDOR / HIDROMETRO) usam "LOJA" no nome; os demais, o próprio profile. */
const standardNameToken = (deviceProfile: string) =>
  ['3F_MEDIDOR', 'HIDROMETRO'].includes(deviceProfile) ? 'LOJA' : deviceProfile;

/** Nome do device normal: "<prefixo> <SIGLA>_<LOJA|PROFILE>_<NNN>", ex.: "3F STB_LOJA_014", "3F STB_ELEVADOR_002". */
export function standardDeviceName(domain: ManualDeviceDomain, sigla: string, deviceProfile: string, seq: number): string {
  return `${NAME_PREFIX[domain]}${sigla}_${standardNameToken(deviceProfile)}_${String(seq).padStart(3, '0')}`;
}

/** Próximo NNN livre do padrão normal (ignora os *_MANUAL). */
export function nextStandardSeq(
  domain: ManualDeviceDomain,
  sigla: string,
  deviceProfile: string,
  existingNames: string[]
): number {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^${esc(NAME_PREFIX[domain])}${esc(sigla)}_${esc(standardNameToken(deviceProfile))}_(\\d+)$`, 'i');
  const max = existingNames.reduce((acc, n) => {
    const m = re.exec(String(n || '').trim());
    return m ? Math.max(acc, Number(m[1])) : acc;
  }, 0);
  return max + 1;
}

export type ResolveManualDeviceNameParams = Omit<
  CreateManualDeviceParams,
  'label' | 'identifier' | 'name' | 'extraAttributes' | 'deviceProfile' | 'asset'
>;

export interface ResolveStandardDeviceNameParams extends ResolveManualDeviceNameParams {
  deviceProfile: string;
}

export interface ResolvedManualDeviceName {
  name: string;
  sigla: string;
  seq: number;
  assetId: string;
  assetName: string;
  deviceProfile: string;
}

export interface CreateManualDeviceResult {
  deviceId: string;
  name: string;
  label: string;
  identifier: string;
  deviceProfile: string;
  assetId: string;
  assetName: string;
}

/** Erro com mensagem amigável (exibida ao usuário) + detalhe técnico. */
export class ManualDeviceError extends Error {
  /** RFC-0244: id do device já criado quando a falha foi numa etapa posterior ao POST */
  deviceId?: string;
  /** RFC-0244: etapa do pós-criação que falhou (retomar com `completeManualDevice({ from })`) */
  failedStep?: ManualDeviceCompletionStep;
  /** RFC-0244: o que aconteceu com o DELETE de compensação */
  compensation?: ManualDeviceCompensation;
  constructor(message: string, public readonly detail?: string) {
    super(message);
    this.name = 'ManualDeviceError';
  }
}

/**
 * Nome do device (o usuário não digita): "<prefixo> <SIGLA>_LOJA_<NNN>_MANUAL",
 * ex.: "3F STB_LOJA_002_MANUAL" / "Hidr. STB_LOJA_002_MANUAL".
 */
export function manualDeviceName(domain: ManualDeviceDomain, sigla: string, seq: number): string {
  return `${NAME_PREFIX[domain]}${sigla}_LOJA_${String(seq).padStart(3, '0')}_MANUAL`;
}

/** Sigla do shopping a partir do asset: "ASSET_STB_DEVICES_MANUAIS" → "STB". */
export function siglaFromManualAsset(assetName: string): string | null {
  const upper = String(assetName || '').trim().toUpperCase();
  if (!upper.endsWith(MANUAL_ASSET_SUFFIX)) return null;
  const sigla = upper.slice(0, -MANUAL_ASSET_SUFFIX.length).replace(/^ASSET_/, '');
  return /^[A-Z0-9_]+$/.test(sigla) ? sigla : null;
}

/** Próximo NNN livre entre os nomes já existentes do mesmo prefixo/sigla. */
export function nextManualSeq(domain: ManualDeviceDomain, sigla: string, existingNames: string[]): number {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^${esc(NAME_PREFIX[domain])}${esc(sigla)}_LOJA_(\\d+)_MANUAL$`, 'i');
  const max = existingNames.reduce((acc, n) => {
    const m = re.exec(String(n || '').trim());
    return m ? Math.max(acc, Number(m[1])) : acc;
  }, 0);
  return max + 1;
}

type TbApi = (method: string, path: string, body?: unknown, okStatuses?: number[]) => Promise<any>;

async function buildTbApi(params: ResolveManualDeviceNameParams): Promise<TbApi> {
  const base = params.baseUrl ?? '';
  const doFetch = params.fetchImpl ?? fetch.bind(window);
  const tokenValue = typeof params.token === 'function' ? await params.token() : params.token;
  const headers = { 'X-Authorization': `Bearer ${tokenValue}`, 'Content-Type': 'application/json' };
  return async (method, path, body, okStatuses = []) => {
    const res = await doFetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok && !okStatuses.includes(res.status)) {
      const text = await res.text().catch(() => '');
      throw new ManualDeviceError(`Falha na API (${res.status}).`, `${method} ${path} → ${res.status} ${text.slice(0, 200)}`);
    }
    const text = await res.text().catch(() => '');
    return text ? JSON.parse(text) : null;
  };
}

async function findManualAsset(api: TbApi, customerId: string): Promise<{ asset: any; sigla: string }> {
  const cid = encodeURIComponent(customerId);
  const assets = await api('GET', `/api/customer/${cid}/assets?pageSize=100&page=0&textSearch=MANUAIS`);
  const asset = (assets?.data || []).find((a: any) =>
    String(a?.name || '')
      .toUpperCase()
      .endsWith(MANUAL_ASSET_SUFFIX)
  );
  if (!asset) {
    throw new ManualDeviceError(
      'Local de dispositivos manuais não configurado para este shopping.',
      `nenhum asset do customer termina em ${MANUAL_ASSET_SUFFIX}`
    );
  }
  const sigla = siglaFromManualAsset(asset.name);
  if (!sigla) {
    throw new ManualDeviceError(
      'Local de dispositivos manuais não configurado para este shopping.',
      `não foi possível extrair a sigla de "${asset.name}"`
    );
  }
  return { asset, sigla };
}

async function existingManualNames(api: TbApi, customerId: string, sigla: string): Promise<string[]> {
  const existing = await api(
    'GET',
    `/api/customer/${encodeURIComponent(customerId)}/devices?pageSize=1000&page=0&textSearch=${encodeURIComponent(`${sigla}_LOJA_`)}`
  );
  return (existing?.data || []).map((d: any) => String(d?.name || ''));
}

/**
 * RFC-0240: reserva (sem criar) o nome do próximo device manual — asset *_DEVICES_MANUAIS,
 * sigla e próximo NNN livre no TB. O plano usa este nome nos 4 sistemas.
 */
export async function resolveManualDeviceName(params: ResolveManualDeviceNameParams): Promise<ResolvedManualDeviceName> {
  const profile = MANUAL_DEVICE_PROFILES[params.domain];
  if (!profile) throw new ManualDeviceError(`Domínio inválido: ${params.domain}`);
  if (!params.customerId) throw new ManualDeviceError('Cliente não identificado.');
  const api = await buildTbApi(params);
  const { asset, sigla } = await findManualAsset(api, params.customerId);
  const seq = nextManualSeq(params.domain, sigla, await existingManualNames(api, params.customerId, sigla));
  return {
    name: manualDeviceName(params.domain, sigla, seq),
    sigla,
    seq,
    assetId: asset.id.id,
    assetName: asset.name,
    deviceProfile: profile,
  };
}

/**
 * Reserva (sem criar) o nome do próximo device normal: sigla do shopping (asset *_DEVICES_MANUAIS)
 * + "LOJA" ou o profile + próximo NNN livre no TB.
 */
export async function resolveStandardDeviceName(params: ResolveStandardDeviceNameParams): Promise<ResolvedManualDeviceName> {
  const profile = String(params.deviceProfile || '').trim().toUpperCase();
  if (!MANUAL_DEVICE_PROFILES[params.domain]) throw new ManualDeviceError(`Domínio inválido: ${params.domain}`);
  if (!profile) throw new ManualDeviceError('Escolha o tipo do dispositivo.');
  if (!params.customerId) throw new ManualDeviceError('Cliente não identificado.');
  const api = await buildTbApi(params);
  const { asset, sigla } = await findManualAsset(api, params.customerId);
  const token = standardNameToken(profile);
  const existing = await api(
    'GET',
    `/api/customer/${encodeURIComponent(params.customerId)}/devices?pageSize=1000&page=0&textSearch=${encodeURIComponent(`${sigla}_${token}_`)}`
  );
  const names = (existing?.data || []).map((d: any) => String(d?.name || ''));
  const seq = nextStandardSeq(params.domain, sigla, profile, names);
  return {
    name: standardDeviceName(params.domain, sigla, profile, seq),
    sigla,
    seq,
    assetId: asset.id.id,
    assetName: asset.name,
    deviceProfile: profile,
  };
}

export async function createManualDevice(params: CreateManualDeviceParams): Promise<CreateManualDeviceResult> {
  const domain = params.domain;
  if (!MANUAL_DEVICE_PROFILES[domain]) throw new ManualDeviceError(`Domínio inválido: ${domain}`);
  const profile = String(params.deviceProfile || '').trim() || MANUAL_DEVICE_PROFILES[domain];
  if (params.asset && !String(params.name || '').trim()) {
    throw new ManualDeviceError('Nome do dispositivo não reservado.', 'asset informado sem name');
  }
  const label = String(params.label || '').trim();
  const identifier = String(params.identifier || '').trim();
  if (!label) throw new ManualDeviceError('Informe a etiqueta.');
  if (!identifier) throw new ManualDeviceError('Informe o identificador.');
  if (!params.customerId) throw new ManualDeviceError('Cliente não identificado.');

  const api = await buildTbApi(params);

  // 1. asset *_DEVICES_MANUAIS do customer (ou o asset já resolvido do device normal)
  const { asset, sigla } = params.asset
    ? { asset: { id: { id: params.asset.id }, name: params.asset.name }, sigla: '' }
    : await findManualAsset(api, params.customerId);

  // 2. nome automático: sigla do asset + próximo sequencial livre do tipo (ou o nome fixo do plano)
  const fixedName = String(params.name || '').trim();
  let seq = fixedName ? 0 : nextManualSeq(domain, sigla, await existingManualNames(api, params.customerId, sigla));

  // 3. device profile (id); sem acesso à lista → TB resolve pelo `type`
  let deviceProfileId: { id: string; entityType: 'DEVICE_PROFILE' } | undefined;
  try {
    const profiles = await api('GET', `/api/deviceProfileInfos?pageSize=50&page=0&textSearch=${encodeURIComponent(profile)}`);
    const p = (profiles?.data || []).find((x: any) => x?.name === profile);
    if (p?.id?.id) deviceProfileId = { id: p.id.id, entityType: 'DEVICE_PROFILE' };
  } catch {
    /* fallback: type */
  }

  // 4. device — nome duplicado (outro usuário criou no meio tempo) → tenta o próximo número
  let name = fixedName || manualDeviceName(domain, sigla, seq);
  let created: any = null;
  for (let attempt = 0; ; attempt++) {
    try {
      created = await api('POST', '/api/device', {
        name,
        label,
        ...(deviceProfileId ? { deviceProfileId } : { type: profile }),
        customerId: { id: params.customerId, entityType: 'CUSTOMER' },
        ...(params.additionalInfo ? { additionalInfo: params.additionalInfo } : {}),
      });
      break;
    } catch (err) {
      const dup = /already exists|já existe/i.test((err as ManualDeviceError)?.detail || '');
      if (fixedName && dup) {
        throw new ManualDeviceError(`Já existe um dispositivo chamado ${fixedName} no ThingsBoard.`, (err as ManualDeviceError)?.detail);
      }
      if (!dup || attempt >= 4) throw err;
      seq += 1;
      name = manualDeviceName(domain, sigla, seq);
    }
  }
  const deviceId: string | undefined = created?.id?.id;
  if (!deviceId) throw new ManualDeviceError('O dispositivo não foi criado.', 'POST /api/device sem id na resposta');

  // RFC-0244: o chamador registra o id antes das etapas seguintes (janela POST → atributos)
  try {
    params.onDeviceCreated?.(deviceId);
  } catch {
    /* o callback não interrompe a criação */
  }

  let step: ManualDeviceCompletionStep = 'owner';
  try {
    await finishManualDevice(
      api,
      {
        deviceId,
        customerId: params.customerId,
        assetId: asset.id.id,
        attributes: { ...(params.extraAttributes || {}), deviceProfile: profile, identifier },
        // 5. dono = customer (quando o POST não atribuiu)
        ownerAlreadySet: created?.customerId?.id === params.customerId,
      },
      'owner',
      (s) => {
        step = s;
      }
    );
  } catch (err) {
    const compensation: ManualDeviceCompensation = { attempted: false, ok: false };
    if (params.compensateOnError !== false) {
      // não deixa device órfão (sem asset/atributos) — e o resultado do DELETE é reportado
      compensation.attempted = true;
      try {
        await api('DELETE', `/api/device/${deviceId}`);
        compensation.ok = true;
      } catch (delErr) {
        compensation.error = (delErr as ManualDeviceError)?.detail || String((delErr as Error)?.message || delErr);
      }
    }
    if (err && typeof err === 'object') {
      (err as ManualDeviceError).deviceId = deviceId;
      (err as ManualDeviceError).failedStep = step;
      (err as ManualDeviceError).compensation = compensation;
    }
    throw err;
  }

  return { deviceId, name, label, identifier, deviceProfile: profile, assetId: asset.id.id, assetName: asset.name };
}

const COMPLETION_ORDER: ManualDeviceCompletionStep[] = ['owner', 'relation', 'attrs', 'done'];

/** Dono → relação asset→device → atributos SERVER_SCOPE. Cada etapa é idempotente no ThingsBoard. */
async function finishManualDevice(
  api: TbApi,
  p: { deviceId: string; customerId: string; assetId: string; attributes: Record<string, unknown>; ownerAlreadySet?: boolean },
  from: ManualDeviceCompletionStep,
  onStep?: (step: ManualDeviceCompletionStep) => void
): Promise<void> {
  const cid = encodeURIComponent(p.customerId);
  const start = Math.max(0, COMPLETION_ORDER.indexOf(from));
  if (start <= 0) {
    onStep?.('owner');
    if (!p.ownerAlreadySet) {
      try {
        await api('POST', `/api/owner/CUSTOMER/${cid}/DEVICE/${p.deviceId}`);
      } catch {
        await api('POST', `/api/customer/${cid}/device/${p.deviceId}`);
      }
    }
  }
  if (start <= 1) {
    // 6. relação asset → device
    onStep?.('relation');
    await api('POST', '/api/relation', {
      from: { id: p.assetId, entityType: 'ASSET' },
      to: { id: p.deviceId, entityType: 'DEVICE' },
      type: 'Contains',
      typeGroup: 'COMMON',
    });
  }
  if (start <= 2) {
    // 7. atributos lidos pelo dashboard (deviceProfile é a autoridade de classificação)
    onStep?.('attrs');
    await api('POST', `/api/plugins/telemetry/DEVICE/${p.deviceId}/attributes/SERVER_SCOPE`, p.attributes);
  }
  onStep?.('done');
}

export interface CompleteManualDeviceParams {
  deviceId: string;
  customerId: string;
  asset: { id: string; name?: string };
  /** Atributos SERVER_SCOPE (inclua `deviceProfile` e `identifier`) */
  attributes: Record<string, unknown>;
  token: string | (() => string | Promise<string>);
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  /** Etapa registrada no diário; default 'owner' (refaz tudo — as etapas são idempotentes) */
  from?: ManualDeviceCompletionStep;
  /** Chamado ao ENTRAR em cada etapa e com 'done' no fim (para o diário) */
  onStep?: (step: ManualDeviceCompletionStep) => void;
}

/**
 * RFC-0244: termina dono, relação e atributos de um device que JÁ existe (retomada do wizard
 * após uma interrupção entre o POST e os atributos). Idempotente: pode ser repetido.
 */
export async function completeManualDevice(
  params: CompleteManualDeviceParams
): Promise<{ deviceId: string; completion: 'done' }> {
  if (!params.deviceId) throw new ManualDeviceError('Dispositivo não identificado.');
  if (!params.customerId) throw new ManualDeviceError('Cliente não identificado.');
  if (!params.asset?.id) throw new ManualDeviceError('Asset não identificado.');
  const api = await buildTbApi({ domain: 'energy', customerId: params.customerId, token: params.token, baseUrl: params.baseUrl, fetchImpl: params.fetchImpl });
  let ownerAlreadySet = false;
  if (!params.from || params.from === 'owner') {
    const device = await api('GET', `/api/device/${encodeURIComponent(params.deviceId)}`);
    ownerAlreadySet = device?.customerId?.id === params.customerId;
  }
  let step: ManualDeviceCompletionStep = params.from || 'owner';
  try {
    await finishManualDevice(
      api,
      { deviceId: params.deviceId, customerId: params.customerId, assetId: params.asset.id, attributes: params.attributes, ownerAlreadySet },
      params.from || 'owner',
      (s) => {
        step = s;
        params.onStep?.(s);
      }
    );
  } catch (err) {
    if (err && typeof err === 'object') {
      (err as ManualDeviceError).deviceId = params.deviceId;
      (err as ManualDeviceError).failedStep = step;
    }
    throw err;
  }
  return { deviceId: params.deviceId, completion: 'done' };
}
