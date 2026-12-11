export { openSettingsHubModal } from './openSettingsHubModal';
export type {
  OpenSettingsHubModalOptions,
  SettingsHubAction,
  SettingsHubHandlers,
  SettingsHubModalHandle,
  SettingsHubThemeSource,
} from './openSettingsHubModal';

// S11: SuperAdmin modals opened from the hub (ThingsBoard context injected).
export type {
  SettingsModalContext,
  SettingsModalHandle,
  SettingsModalLogger,
  SettingsModalUser,
} from './settingsModalShared';
export {
  openIntegrationSetupModal,
  INTEGRATION_SETUP_ATTRIBUTE,
  INTEGRATION_SETUP_UPDATED_EVENT,
} from './openIntegrationSetupModal';
export type {
  OpenIntegrationSetupModalOptions,
  IntegrationSetupPayload,
  IntegrationGatewayKind,
  IntegrationGatewayItem,
} from './openIntegrationSetupModal';
export { openDefaultDashboardModal, DEFAULT_DASHBOARD_ATTRIBUTE } from './openDefaultDashboardModal';
export type {
  OpenDefaultDashboardModalOptions,
  DefaultDashboardConfig,
  DefaultDashboardChangelogEntry,
} from './openDefaultDashboardModal';
export { openClientConfigModal, CLIENT_CONFIG_READ_KEYS } from './openClientConfigModal';
export type {
  OpenClientConfigModalOptions,
  ClientConfigPayload,
  ClientConfigSavedInfo,
} from './openClientConfigModal';
export { createSettingsHubDomainHandlers, TEMPERATURE_SETTINGS_UPDATED_EVENT } from './domainHubHandlers';
export type { SettingsHubDomainHandlerOptions } from './domainHubHandlers';
