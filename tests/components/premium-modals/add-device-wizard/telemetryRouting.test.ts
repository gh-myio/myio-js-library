// RFC-0244 — matriz de rollout do "+" no TELEMETRY (Shopping v-5.2.0).
// O controller é um script de widget do ThingsBoard: o bloco RFC-0244 é extraído entre os
// marcadores e avaliado com colaboradores falsos (mesma técnica de v520MoneyMode.test.ts).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const SRC = readFileSync(
  resolve(process.cwd(), 'src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/TELEMETRY/controller.js'),
  'utf8'
);
const MAIN_SRC = readFileSync(
  resolve(process.cwd(), 'src/thingsboard/main-dashboard-shopping/v-5.2.0/WIDGET/MAIN_VIEW/controller.js'),
  'utf8'
);

function block(): string {
  const start = SRC.indexOf('// ── RFC-0244: roteamento do "+"');
  const end = SRC.indexOf('// ── fim RFC-0244');
  if (start < 0 || end < 0) throw new Error('marcadores RFC-0244 não encontrados no TELEMETRY');
  return SRC.slice(start, end);
}

function presetupHead(): string {
  const start = SRC.indexOf('function _openPresetupModal(ev) {');
  const end = SRC.indexOf('const lib = window.MyIOUtils;', start);
  return `${SRC.slice(start, end)}  gateway();\n}`;
}

interface Env {
  superAdmin?: boolean;
  hasWizard?: boolean;
  hasProvisioner?: boolean;
  domain?: string;
  labelWidget?: string;
  manual?: boolean;
}

function load(env: Env) {
  const toast = { error: vi.fn(), info: vi.fn(), warning: vi.fn() };
  const openWizard = vi.fn();
  const legacy = vi.fn();
  const gateway = vi.fn();
  const win = {
    MyIOUtils: {
      SuperAdmin: env.superAdmin ?? true,
      MyIOToast: toast,
      currentUserEmail: 'operador@exemplo.invalid',
      ...(env.hasWizard === false ? {} : { openAddDeviceWizard: openWizard }),
    },
    MyIOOrchestrator: env.hasProvisioner === false ? {} : { addDeviceProvisioner: { fake: true } },
    location: { reload: vi.fn() },
  };
  const self = { ctx: { settings: { labelWidget: env.labelWidget ?? 'Lojas' }, currentUser: { userId: 'fake-tb-user' } } };
  const groupOf = (label: string) => {
    const lw = label.toLowerCase().trim();
    if (/manual/.test(lw)) return 'manual';
    if (lw === 'lojas') return 'lojas';
    if (lw === 'entrada') return 'entrada';
    return 'areacomum';
  };
  const factory = new Function(
    'window',
    'self',
    'WIDGET_DOMAIN',
    '_openManualDeviceModal',
    '_isManualWidget',
    'mapLabelWidgetToStateGroup',
    'gateway',
    `${block()}\n${presetupHead()}\nreturn { _addDeviceRoute, _openAddDeviceWizard, _openPresetupModal };`
  );
  const api = factory(win, self, env.domain ?? 'energy', legacy, () => env.manual === true, groupOf, gateway) as {
    _addDeviceRoute: (o: { isManualWidget: boolean; shiftKey: boolean; domain: string; group: string | null }) => string;
    _openAddDeviceWizard: () => boolean;
    _openPresetupModal: (ev?: { shiftKey?: boolean }) => void;
  };
  return { api, toast, openWizard, legacy, gateway };
}

describe('TELEMETRY — matriz de rollout do "+" (RFC-0244)', () => {
  it('função pura: manual / gateway / wizard / legacy', () => {
    const { api } = load({});
    const r = api._addDeviceRoute;
    expect(r({ isManualWidget: true, shiftKey: false, domain: 'energy', group: 'manual' })).toBe('manual');
    expect(r({ isManualWidget: false, shiftKey: true, domain: 'energy', group: 'lojas' })).toBe('gateway');
    expect(r({ isManualWidget: false, shiftKey: false, domain: 'energy', group: 'lojas' })).toBe('wizard');
    for (const group of ['entrada', 'areacomum', 'transformadores', 'cisternas', 'caixadagua']) {
      expect(r({ isManualWidget: false, shiftKey: false, domain: 'energy', group })).toBe('legacy');
    }
    expect(r({ isManualWidget: false, shiftKey: false, domain: 'water', group: 'lojas' })).toBe('legacy');
  });

  it('energia / Lojas, usuário MYIO, clique simples ⇒ wizard (com o provisioner do MAIN)', () => {
    const { api, openWizard, legacy, gateway } = load({});
    api._openPresetupModal({ shiftKey: false });
    expect(openWizard).toHaveBeenCalledTimes(1);
    expect(openWizard.mock.calls[0][0]).toMatchObject({ provisioner: { fake: true }, userId: 'fake-tb-user', userEmail: 'operador@exemplo.invalid' });
    expect(legacy).not.toHaveBeenCalled();
    expect(gateway).not.toHaveBeenCalled();
  });

  it('Shift+clique em Lojas ⇒ Pre-Setup do gateway (inalterado)', () => {
    const { api, openWizard, legacy, gateway } = load({});
    api._openPresetupModal({ shiftKey: true });
    expect(gateway).toHaveBeenCalledTimes(1);
    expect(openWizard).not.toHaveBeenCalled();
    expect(legacy).not.toHaveBeenCalled();
  });

  it('outras colunas e água ⇒ modal standard anterior COM o aviso; widget manual ⇒ kind manual', () => {
    for (const env of [{ labelWidget: 'Entrada' }, { labelWidget: 'Área Comum' }, { domain: 'water', labelWidget: 'Lojas' }]) {
      const { api, openWizard, legacy } = load(env);
      api._openPresetupModal({});
      expect(legacy).toHaveBeenCalledWith('standard', { legacyNotice: true });
      expect(openWizard).not.toHaveBeenCalled();
    }
    const m = load({ manual: true, labelWidget: 'Lojas Energia MANUAL' });
    m.api._openPresetupModal({});
    expect(m.legacy).toHaveBeenCalledWith('manual');
    expect(m.openWizard).not.toHaveBeenCalled();
  });

  it('usuário não-MYIO forçando _openAddDeviceWizard() ⇒ toast e não abre', () => {
    const { api, toast, openWizard, legacy } = load({ superAdmin: false });
    expect(api._openAddDeviceWizard()).toBe(false);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(openWizard).not.toHaveBeenCalled();
    expect(legacy).not.toHaveBeenCalled();
  });

  it('MAIN antigo (sem addDeviceProvisioner) ⇒ modal anterior + toast de atualização + aviso', () => {
    const { api, toast, openWizard, legacy } = load({ hasProvisioner: false });
    expect(api._openAddDeviceWizard()).toBe(false);
    expect(openWizard).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith('Atualize o MAIN_VIEW/biblioteca para o novo cadastro', 6000);
    expect(legacy).toHaveBeenCalledWith('standard', { legacyNotice: true });
  });

  it('biblioteca antiga (sem openAddDeviceWizard) ⇒ o aviso do fluxo anterior vai por toast', () => {
    const { api, toast, legacy } = load({ hasWizard: false });
    expect(api._openAddDeviceWizard()).toBe(false);
    expect(toast.info).toHaveBeenCalledWith('Atualize o MAIN_VIEW/biblioteca para o novo cadastro', 6000);
    expect(toast.warning).toHaveBeenCalledTimes(1);
    expect(toast.warning.mock.calls[0][0]).toMatch(/se a central estiver inacessível.*a central fica pendente/);
    expect(legacy).toHaveBeenCalledWith('standard', { legacyNotice: true });
  });

  it('MAIN_VIEW expõe openAddDeviceWizard pelo bridge (LIB_SYMBOLS) e publica o provisioner real (Slice C)', () => {
    expect(MAIN_SRC).toMatch(/'openAddDeviceWizard',/);
    // nos dois pontos de publicação do orquestrador (stub do onInit e orquestrador definitivo)
    expect(MAIN_SRC).toMatch(/get addDeviceProvisioner\(\) \{\s*return _wizardPublishedProvisioner\(\);/);
    expect(MAIN_SRC).toMatch(/Object\.defineProperty\(window\.MyIOOrchestrator, 'addDeviceProvisioner'/);
  });
});
