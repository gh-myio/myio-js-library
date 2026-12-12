// RFC-0244 — fixtures dos testes do wizard. Tudo aqui é FALSO (ids, nomes, prefixos).
import {
  buildOperation,
  createMemoryStorageBackend,
  createSimulatedAddDeviceProvisioner,
  createSimWorld,
  createWizardStorage,
} from '../../../../src/components/premium-modals/add-device-wizard';
import type {
  AddDeviceBatchPlan,
  AddDeviceItemInput,
  AddDeviceWizardContext,
  OperationRecord,
  SimFailure,
  SimWorld,
  SimWorldSeed,
  WizardStorageBackend,
} from '../../../../src/components/premium-modals/add-device-wizard';

export const CENTRAL_ID = 'c1c1c1c1-0000-4000-8000-000000000001';
export const CENTRAL_ENTRADA_ID = 'c2c2c2c2-0000-4000-8000-000000000002';
export const USER_ID = 'fake-tb-user-1';

/** Outback: asset SMG_L501 já tem o medidor "3F SMG_L501" (slave 322). */
export function outbackSeed(overrides: Partial<SimWorldSeed> = {}): SimWorldSeed {
  return {
    customer: { tbId: 'fake-cust-tb-1', gcdrId: 'fake-cust-gcdr-1', name: 'Shopping Fictício', namePrefix: 'SMG' },
    centrals: [
      {
        id: CENTRAL_ID,
        name: 'Central SMG-LOJAS',
        role: 'lojas',
        slaves: [
          { id: 321, name: '3F SMG_L400', addr_low: 9, addr_high: 248 },
          { id: 322, name: '3F SMG_L501', addr_low: 10, addr_high: 248 },
        ],
      },
    ],
    assets: [
      {
        name: 'SMG_L501',
        devices: [{ name: '3F SMG_L501', identifier: 'L501', centralId: CENTRAL_ID, slaveId: 322, addrLow: 10, addrHigh: 248 }],
      },
      { name: 'SMG_L400', devices: [{ name: '3F SMG_L400', identifier: 'L400', centralId: CENTRAL_ID, slaveId: 321, addrLow: 9, addrHigh: 248 }] },
      { name: 'DevicesSemAssetFicticio' },
      { name: 'ASSET_SMG_DEVICES_MANUAIS' },
    ],
    ...overrides,
  };
}

let keySeq = 0;
export const fakeKey = (p = 'item') => `${p}-${++keySeq}`;

/** N itens no asset existente SMG_L501 (os "três irmãos" do mesmo LUC). */
export function siblingInputs(ctx: AddDeviceWizardContext, n: number, firstAddr = 17): AddDeviceItemInput[] {
  const asset = ctx.assets.find((a) => a.name === 'SMG_L501')!;
  return Array.from({ length: n }, (_, i) => ({
    itemKey: `sibling-${i + 1}`,
    centralId: CENTRAL_ID,
    asset: { mode: 'existing' as const, tbId: asset.tbId, name: asset.name, gcdrId: asset.gcdrId },
    label: `LOJA OUTBACK ${i + 2}`,
    identifier: 'L501',
    identifierOrigin: 'devices' as const,
    addrLow: firstAddr + i,
    addrHigh: 248,
    namePrefix: ctx.namePrefix,
    namePrefixOrigin: ctx.namePrefix ? ('gcdr' as const) : null,
  }));
}

export function newAssetInput(ctx: AddDeviceWizardContext, identifier: string, addrLow: number, itemKey = fakeKey()): AddDeviceItemInput {
  return {
    itemKey,
    centralId: CENTRAL_ID,
    asset: { mode: 'new', name: `${ctx.namePrefix}_${identifier}` },
    label: `LOJA ${identifier}`,
    identifier,
    identifierOrigin: 'new',
    addrLow,
    addrHigh: 248,
    namePrefix: ctx.namePrefix,
    namePrefixOrigin: 'gcdr',
  };
}

/** Backend que falha (quota) a partir da N-ésima gravação de OPERAÇÃO. */
export function quotaBackend(failFromOpWrite: number): WizardStorageBackend & { opWrites: () => number; heal: () => void } {
  const inner = createMemoryStorageBackend();
  let writes = 0;
  let healed = false;
  return {
    get length() {
      return inner.length;
    },
    key: (i) => inner.key(i),
    getItem: (k) => inner.getItem(k),
    removeItem: (k) => inner.removeItem(k),
    setItem: (k, v) => {
      if (k.includes(':op:')) {
        writes += 1;
        if (!healed && writes >= failFromOpWrite) throw new Error('QuotaExceededError (simulado)');
      }
      inner.setItem(k, v);
    },
    opWrites: () => writes,
    heal: () => {
      healed = true;
    },
  };
}

export interface Harness {
  world: SimWorld;
  backend: WizardStorageBackend;
  /** Novo provisioner sobre o MESMO mundo (simula reabrir a aba) */
  provisioner: (failures?: SimFailure[]) => ReturnType<typeof createSimulatedAddDeviceProvisioner>;
  /** Novo storage sobre o MESMO backend persistido */
  storage: () => ReturnType<typeof createWizardStorage>;
  accept: (plan: AddDeviceBatchPlan, batchId?: string) => OperationRecord;
}

export function harness(seed: SimWorldSeed = outbackSeed(), backend: WizardStorageBackend = createMemoryStorageBackend()): Harness {
  const world = createSimWorld(seed);
  const storage = () => createWizardStorage({ backend, userId: USER_ID });
  return {
    world,
    backend,
    storage,
    provisioner: (failures = []) =>
      createSimulatedAddDeviceProvisioner({ world, failures, sleep: async () => undefined, newId: () => fakeKey('ing-uuid') }),
    accept: (plan, batchId = 'batch-1') => {
      const op = buildOperation(plan, batchId, new Date().toISOString());
      storage().saveOperation(op);
      return op;
    },
  };
}

/** Nomes dos devices por sistema (ordenados) — os testes conferem ESTADO, não contagem de requisições. */
export function deviceNames(world: SimWorld) {
  const sort = (a: string[]) => a.slice().sort();
  return {
    gcdr: sort(world.gcdr.devices.map((d) => d.name)),
    ingestion: sort(world.ingestion.devices.map((d) => d.name)),
    tb: sort(world.tb.devices.map((d) => d.name)),
    central: sort(world.centrals[CENTRAL_ID].slaves.map((s) => s.name)),
  };
}
