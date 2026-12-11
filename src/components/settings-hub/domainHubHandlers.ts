/**
 * Hub options whose id is a domain word. A domain-agnostic controller cannot name them, so
 * their handlers are built here and the controller spreads the result into `handlers`.
 * Today: `temperature` (limits modal + in-memory clamp range + settings event — same wrapper
 * the v-5.4.0 controller had inline).
 */

import { openTemperatureSettingsModal } from '../temperature/TemperatureSettingsModal';
import type { SettingsHubHandlers } from './openSettingsHubModal';
import { resolveSettingsModalRuntime, type SettingsModalContext } from './settingsModalShared';

export const TEMPERATURE_SETTINGS_UPDATED_EVENT = 'myio:temperature-settings-updated';

type TemperatureSettingsOpener = typeof openTemperatureSettingsModal;

export interface SettingsHubDomainHandlerOptions {
  /** Test seam; defaults to the library modal. */
  openTemperatureSettings?: TemperatureSettingsOpener;
}

export function createSettingsHubDomainHandlers(
  ctx: SettingsModalContext,
  options: SettingsHubDomainHandlerOptions = {}
): SettingsHubHandlers {
  const open = options.openTemperatureSettings || openTemperatureSettingsModal;

  return {
    temperature: () => {
      const rt = resolveSettingsModalRuntime(ctx, {
        missingToken: 'Token de autenticação não encontrado. Faça login novamente.',
        missingCustomer: 'ID do cliente não encontrado. Verifique a configuração do dashboard.',
      });
      if (!rt) return;
      open({
        token: rt.jwt,
        customerId: rt.customerId,
        customerName: ctx.customerName || 'Cliente',
        theme: 'light',
        isSuperAdmin: ctx.isSuperAdmin === true,
        onSave: (settings) => {
          rt.logger.log('Temperature settings saved:', settings);
          // Keep the in-memory clamp range in step when a superadmin saved new values.
          if (settings.temperatureClampMin !== undefined && settings.temperatureClampMax !== undefined) {
            const utils = (window as { MyIOUtils?: Record<string, unknown> }).MyIOUtils;
            if (utils) {
              utils.temperatureClampRange = {
                min: settings.temperatureClampMin,
                max: settings.temperatureClampMax,
              };
            }
          }
          rt.eventTarget.dispatchEvent(new CustomEvent(TEMPERATURE_SETTINGS_UPDATED_EVENT, { detail: settings }));
        },
        onClose: () => rt.logger.log('Temperature settings modal closed'),
      });
    },
  };
}
