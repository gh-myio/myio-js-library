import type { DomainDescriptor } from './DomainDescriptor';

/** Temperature domain descriptor (code narrowed to 'temperature'). */
export interface TemperatureType extends DomainDescriptor {
  code: 'temperature';
}

/** Temperature domain — defaults. */
export const Temperature: TemperatureType = {
  code: 'temperature',
  name: 'Temperatura',
  nameEn: 'Temperature',
  sigla: 'TMP',
  icon: '🌡️',
  iconToken: 'temperature',
  unit: '°C',
  decimalPlaces: 1,
  chartType: 'line',
  order: 3,
  valueField: 'temperature',
  summaryEvent: 'myio:temperature-data-ready',
  // Instantaneous reading: no per-customer totals endpoint — latest point per device.
  valueSource: 'device-latest',
  measureKind: 'instant',
  measureLabel: 'Temperatura',
  deviceNoun: ['sensor', 'sensores'],
  // Sensor faults report -6 °C, 99 °C…: outside this range a reading is not a temperature.
  validRange: { min: 15, max: 40 },
  idealRangeKeys: { min: 'minTemperature', max: 'maxTemperature' },
  cardType: 'TERMOSTATO',
  deviceKinds: { default: 'thermostat', rules: [{ kind: 'thermostat', prefixes: ['TERMOSTATO'] }] },
  // RFC-0108 measurement settings.
  displayUnits: {
    celsius: { symbol: '°C' },
    fahrenheit: { symbol: '°F', factor: 1.8, offset: 32 },
  },
  displayDefault: { unit: 'celsius', decimalPlaces: 1 },
  // Readings are compared as hourly series per sensor (Data Apps API + sensor offset).
  comparison: { modal: 'readings', readingType: 'temperature' },
};
