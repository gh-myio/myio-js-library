// RFC-0175: Alarm Service exports

export { AlarmService } from './AlarmService';

// RFC-0183: device-keyed alarm maps (library version of the v-5.2.0 MAIN_VIEW orchestrator)
export {
  createAlarmServiceOrchestrator,
  isOfflineAlarm,
  selectVisibleAlarms,
  countVisibleAlarms,
  filterAlarmsToDevices,
  diffAlarms,
} from './AlarmServiceOrchestrator';
export type {
  RawCustomerAlarm,
  AlarmServiceOrchestratorOptions,
  AlarmServiceOrchestratorInstance,
  AlarmDiff,
} from './AlarmServiceOrchestrator';
export type {
  AvailabilityResponse,
  AvailabilitySummary,
  AvailabilityFleet,
  DeviceAvailability,
  AvailabilityParams,
  AvailabilityStatus,
  AlarmApiResponse,
  AlarmListApiResponse,
  AlarmStatsApiResponse,
  AlarmTrendApiPoint,
  TopOffenderApiItem,
  DeviceAlarmStatApiItem,
  AlarmListParams,
} from './types';
