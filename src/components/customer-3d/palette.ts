import type { Customer3DCategory, UnitStatus } from './types';

export const CUSTOMER3D_STATUS_COLOR: Record<UnitStatus, string> = {
  ONLINE: '#10b981',
  PARTIAL: '#f59e0b',
  OFFLINE: '#ef4444',
  UNKNOWN: '#94a3b8',
  NO_DEVICE: '#cbd5e1',
};

/** Close to the legend colours of the commercial-mix plan. */
export const CUSTOMER3D_CATEGORY_COLOR: Record<Customer3DCategory, string> = {
  ANCHOR: '#facc15',
  MEGASTORE: '#6d8fd6',
  SATELLITE: '#5ec8d8',
  FOOD: '#e8a96b',
  LEISURE: '#86c98b',
  COMODATO: '#9ca3af',
  KIOSK: '#f0abfc',
  UNKNOWN: '#e2e8f0',
};

export const CUSTOMER3D_STATUS_ORDER: UnitStatus[] = ['ONLINE', 'PARTIAL', 'OFFLINE', 'UNKNOWN', 'NO_DEVICE'];
export const CUSTOMER3D_CATEGORY_ORDER: Customer3DCategory[] = [
  'ANCHOR',
  'MEGASTORE',
  'SATELLITE',
  'FOOD',
  'LEISURE',
  'COMODATO',
  'KIOSK',
];
