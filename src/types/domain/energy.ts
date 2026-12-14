import type { DomainDescriptor } from './DomainDescriptor';

/** Energy domain descriptor (code narrowed to 'energy'). */
export interface EnergyType extends DomainDescriptor {
  code: 'energy';
}

/** Energy domain — defaults. */
export const Energy: EnergyType = {
  code: 'energy',
  name: 'Energia',
  nameEn: 'Energy',
  sigla: 'EN',
  icon: '⚡',
  iconToken: 'energy',
  unit: 'kWh',
  unitInstant: 'kW',
  unitLarge: 'MWh',
  largeUnitThreshold: 1000,
  decimalPlaces: 2,
  chartType: 'bar',
  order: 1,
  valueField: 'consumption',
  summaryEvent: 'myio:energy-summary-ready',
  measureKind: 'accumulated',
  measureLabel: 'Consumo',
  cardType: '3F_MEDIDOR',
  deviceKinds: { default: 'meter' },
  // v-5.2.0 layout: entry meters on top, transformers below, in a single column.
  columnStacks: [['energy-entry', 'energy-transformers']],
  // The entry meters measure the whole building; what the other columns do not explain is
  // the unmapped residual (v-5.2.0: Entrada − Σ consumidores, validated at ±2 %).
  breakdown: {
    referenceProfiles: ['ENTRADA', 'RELOGIO', 'SUBESTACAO', 'TRAFO', 'TRAFO_ENTRADA'],
    residualLabel: 'Não Mapeado',
    residualIcon: '❓',
    tolerance: 0.02,
  },
  // RFC-0108 measurement settings: automatic = MWh from 1 000 kWh on.
  displayUnits: {
    auto: { symbol: 'kWh', scaleAt: 1000, scaleTo: 'mwh' },
    kwh: { symbol: 'kWh' },
    mwh: { symbol: 'MWh', factor: 0.001 },
  },
  displayDefault: { unit: 'auto', decimalPlaces: 3 },
  comparison: { modal: 'consumption', readingType: 'energy' },
};
