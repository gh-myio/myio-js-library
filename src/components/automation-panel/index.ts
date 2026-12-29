/** RFC-0246 — Automation panel (aba "Automação" do dashboard shopping). */
export { createAutomationPanel } from './AutomationPanelView';
export { fetchAutomationAvailability, postAutomationCommandAudit } from './gcdrAutomation';
export { createThingsboardAutomationSource } from './tbAutomation';
export { sendCentralOnOff, buildCentralOnOffUrl } from './centralCommand';
export {
  parseAutomationDeviceName,
  buildAutomationUnits,
  summarizeAutomationUnits,
  normalizePower,
  normalizeConnection,
  normalizeMode,
} from './model';
export type {
  AutomationAction,
  AutomationAvailability,
  AutomationCommandAudit,
  AutomationConnection,
  AutomationDataSource,
  AutomationDeviceRole,
  AutomationGcdrOptions,
  AutomationKind,
  AutomationMode,
  AutomationPanelController,
  AutomationPanelParams,
  AutomationParsedName,
  AutomationPowerState,
  AutomationRawDevice,
  AutomationTbOptions,
  AutomationUnit,
} from './types';
