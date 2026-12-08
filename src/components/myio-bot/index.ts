/**
 * RFC-0242 — MYIO Bot SDK, protocol side: the transport-only client of the
 * GCDR company bot (gcdr RFC-0087). The floating widget lives in `./widget`.
 */
export { createMyIOBotClient, formatBotContextLine, applyBotContextPrefix, stripBotContextPrefix } from './client';
export type {
  MyIOBotClient,
  MyIOBotClientOptions,
  MyIOBotHostInfo,
  MyIOBotConversationDetail,
  MyIOBotSendInput,
} from './client';
export { MyIOBotError, isMyIOBotError } from './errors';
export { createBotAuthStrategy, MYIO_BOT_THINGSBOARD_AUTH_SUPPORTED } from './authStrategies';
export type { MyIOBotAuth, MyIOBotAuthStrategy } from './authStrategies';
export { consumeSseBuffer, readBotEvents } from './sse';
export type { MyIOBotStreamEvent } from './sse';
export { MYIO_BOT_PROTOCOL_VERSION, MYIO_BOT_ACCESS_CODES } from './contract';
export type {
  MyIOBotTurn,
  MyIOBotPendingAction,
  MyIOBotConversation,
  MyIOBotMessage,
  MyIOBotProposal,
  MyIOBotStatus,
  MyIOBotPermissions,
  MyIOBotContext,
  MyIOBotMemory,
  MyIOBotMemoryProposal,
  MyIOBotProposeResult,
  MyIOBotActionResult,
  MyIOBotTier,
  MyIOBotAccess,
  MyIOBotAccessReason,
  MyIOBotQuotaView,
  MyIOBotQuotaUse,
  MyIOBotEntitlementStatus,
} from './contract';
export type { MyIOBotWidgetOptions, MyIOBotWidgetHandle, MyIOBotVisibility, MyIOBotInsets, MyIOBotTheme } from './widget/types';
