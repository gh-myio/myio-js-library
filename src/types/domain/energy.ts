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
  deviceKinds: { default: 'meter' },
  // The entry meters measure the whole building; what the other columns do not explain is
  // the unmapped residual (v-5.2.0: Entrada − Σ consumidores, validated at ±2 %).
  breakdown: {
    referenceProfiles: ['ENTRADA', 'RELOGIO', 'SUBESTACAO', 'TRAFO', 'TRAFO_ENTRADA'],
    residualLabel: 'Não Mapeado',
    residualIcon: '❓',
    tolerance: 0.02,
  },
};
