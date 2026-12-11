/**
 * RFC-0139: HeaderShopping Component
 * Shopping Dashboard header toolbar with date picker, contract status, and action buttons
 */

export { createHeaderShoppingComponent } from './createHeaderShoppingComponent';
export { HeaderShoppingView } from './HeaderShoppingView';
export { injectHeaderShoppingStyles, HEADER_SHOPPING_STYLES } from './styles';

// RFC-0214: hover panels for the 🔔 / 🎫 / ✏️ notification buttons
export {
  attachHeaderShoppingNotifTooltips,
  buildAlarmSummaryHtml as buildHeaderAlarmSummaryHtml,
  buildTicketSummaryHtml as buildHeaderTicketSummaryHtml,
  HEADER_NOTIF_TOOLTIP_ID,
} from './notifTooltips';
export type {
  HeaderShoppingNotifTooltipsParams,
  HeaderShoppingNotifTooltipsInstance,
  HeaderNotifTicket,
  HeaderAlarmTooltipLike,
  HeaderAnnotationsPanelLike,
} from './notifTooltips';

export type {
  DomainType as HeaderShoppingDomainType,
  ThemeMode as HeaderShoppingThemeMode,
  HeaderShoppingPeriod,
  ContractState as HeaderShoppingContractState,
  HeaderShoppingConfigTemplate,
  HeaderShoppingParams,
  HeaderShoppingInstance,
  HeaderShoppingEventType,
  HeaderShoppingEventHandler,
} from './types';

export {
  HEADER_SHOPPING_CSS_PREFIX,
  DEFAULT_HEADER_SHOPPING_CONFIG,
} from './types';
