/**
 * Shopping alarms view (v-5.4.0) — the v-5.2.0 ALARM widget as a component.
 * See docs/plans/v540-widget-migration-plan.md (slice S5).
 */

export { createShoppingAlarmsView, enrichAlarmSources, buildAlarmStats } from './ShoppingAlarmsView';
export type {
  ShoppingAlarmsViewParams,
  ShoppingAlarmsViewInstance,
  ShoppingAlarmsService,
  ShoppingAlarmsPanel,
  ShoppingAlarmsThemeMode,
  ShoppingAlarmsBatchAction,
  ShoppingAlarmsLogger,
  AlarmSourceNameLookup,
  AlarmApiSummary,
} from './ShoppingAlarmsView';
