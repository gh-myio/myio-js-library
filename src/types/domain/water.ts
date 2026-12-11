import type { DomainDescriptor } from './DomainDescriptor';

/** Water domain descriptor (code narrowed to 'water'). */
export interface WaterType extends DomainDescriptor {
  code: 'water';
}

/** Water domain — defaults. */
export const Water: WaterType = {
  code: 'water',
  name: 'Água',
  nameEn: 'Water',
  sigla: 'AG',
  icon: '💧',
  iconToken: 'water',
  unit: 'm³',
  unitInstant: 'L',
  unitLarge: 'dam³',
  largeUnitThreshold: 1_000_000,
  decimalPlaces: 2,
  chartType: 'bar',
  order: 2,
  valueField: 'pulses',
  summaryEvent: 'myio:water-summary-ready',
  measureKind: 'accumulated',
  measureLabel: 'Consumo',
  deviceKinds: {
    default: 'meter',
    rules: [
      {
        // Reservoirs: the level lives in the ThingsBoard timeseries, not in the Data Apps API.
        kind: 'tank',
        profiles: ['TANK', 'CAIXA_DAGUA', 'CISTERNA', 'CISTERNA_ENTRADA'],
        reportDomain: 'water_level',
        levelKey: 'water_percentage',
        telemetryKeys: ['water_level', 'water_percentage', 'waterLevel', 'nivel', 'level'],
      },
    ],
  },
};
