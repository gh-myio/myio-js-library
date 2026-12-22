import type { Mall3DLocale, MallCategory, StoreStatus } from './types';

export interface Mall3DStrings {
  title: string;
  close: string;
  floors: string;
  colorBy: string;
  status: string;
  category: string;
  loading: string;
  noLayout: string;
  noWebgl: string;
  error: string;
  contextLost: string;
  retry: string;
  selectHint: string;
  clear: string;
  floor: string;
  kind: string;
  store: string;
  kiosk: string;
  area: string;
  approx: string;
  asset: string;
  devices: string;
  noDevice: string;
  offPlan: string;
  offPlanHint: string;
  statusLabel: Record<StoreStatus, string>;
  categoryLabel: Record<MallCategory, string>;
}

export const MALL3D_I18N: Record<Mall3DLocale, Mall3DStrings> = {
  'pt-BR': {
    title: 'Planta 3D',
    close: 'Fechar',
    floors: 'Pisos',
    colorBy: 'Cor por',
    status: 'Status',
    category: 'Categoria',
    loading: 'Carregando planta…',
    noLayout: 'Sem planta 3D para este cliente',
    noWebgl: 'Este navegador não tem WebGL disponível; a planta 3D não pode ser exibida.',
    error: 'Não foi possível carregar a planta 3D',
    contextLost: 'O navegador encerrou o contexto gráfico. Tente de novo.',
    retry: 'Tentar de novo',
    selectHint: 'Clique em uma loja para ver o asset e os dispositivos.',
    clear: 'Limpar seleção',
    floor: 'Piso',
    kind: 'Tipo',
    store: 'Loja',
    kiosk: 'Quiosque',
    area: 'Área',
    approx: 'contorno aproximado',
    asset: 'Asset',
    devices: 'Dispositivos',
    noDevice: 'Sem dispositivo cadastrado para esta loja.',
    offPlan: 'Fora da planta',
    offPlanHint: 'Assets com dispositivos que nenhuma loja da planta casou (asset · dispositivos).',
    statusLabel: {
      ONLINE: 'Online',
      PARTIAL: 'Parcial',
      OFFLINE: 'Offline',
      UNKNOWN: 'Desconhecido',
      NO_DEVICE: 'Sem dispositivo',
    },
    categoryLabel: {
      ANCHOR: 'Âncora',
      MEGASTORE: 'Megaloja',
      SATELLITE: 'Satélite',
      FOOD: 'Alimentação',
      LEISURE: 'Lazer',
      COMODATO: 'Comodato',
      KIOSK: 'Quiosque',
      UNKNOWN: 'Sem categoria',
    },
  },
  en: {
    title: '3D floor plan',
    close: 'Close',
    floors: 'Floors',
    colorBy: 'Colour by',
    status: 'Status',
    category: 'Category',
    loading: 'Loading floor plan…',
    noLayout: 'No 3D floor plan for this customer',
    noWebgl: 'WebGL is not available in this browser; the 3D floor plan cannot be shown.',
    error: 'Could not load the 3D floor plan',
    contextLost: 'The browser closed the graphics context. Try again.',
    retry: 'Try again',
    selectHint: 'Click a store to see its asset and devices.',
    clear: 'Clear selection',
    floor: 'Floor',
    kind: 'Type',
    store: 'Store',
    kiosk: 'Kiosk',
    area: 'Area',
    approx: 'approximate outline',
    asset: 'Asset',
    devices: 'Devices',
    noDevice: 'No device registered for this store.',
    offPlan: 'Off plan',
    offPlanHint: 'Assets with devices that no store of the plan matched (asset · devices).',
    statusLabel: {
      ONLINE: 'Online',
      PARTIAL: 'Partial',
      OFFLINE: 'Offline',
      UNKNOWN: 'Unknown',
      NO_DEVICE: 'No device',
    },
    categoryLabel: {
      ANCHOR: 'Anchor',
      MEGASTORE: 'Megastore',
      SATELLITE: 'Satellite',
      FOOD: 'Food',
      LEISURE: 'Leisure',
      COMODATO: 'Lending',
      KIOSK: 'Kiosk',
      UNKNOWN: 'No category',
    },
  },
};
