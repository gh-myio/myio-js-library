import {
  OpenDashboardPopupSettingsParams,
  PersistedEntityWrites,
  PersistResult,
  SaveMeta,
  SettingsEvent,
} from './types';
import {
  addFieldChange,
  emitDeviceSettingsChanged,
  resolveDashboardCustomerId,
  type DeviceFieldChanges,
  type DeviceSettingsEntityResult,
} from './deviceSettingsEvents';
import { SettingsModalView } from './SettingsModalView';
import { DefaultSettingsPersister } from './SettingsPersister';
import { DefaultSettingsFetcher } from './SettingsFetcher';
import {
  CommercialTwin,
  findCommercialTwins,
  isCommercialProfile,
  mergeTwinCommercial,
  pickCommercial,
  resolveCommercialTargets,
  unionCommercialTargets,
} from './commercialTwin';
import {
  buildDeviceChangesEntry,
  deviceChangeMessages,
  flushPendingDeviceChanges,
  recordDeviceChange,
  recordIdentifierChanges,
  type DeviceChangesDeps,
  type IdentifierChangeTarget,
} from './device-changes/deviceChangesQueue';
import { LIMIT_STATUSES, limitInputNames, type GeneralFieldChange } from './generalFormChanges';
import {
  describeSiblingFailures,
  findSpaceSiblings,
  formatSiblingLine,
  newIdentifierBatchId,
  normalizeIdentifier,
  writeIdentifierToSiblings,
  type SpaceSibling,
} from './spaceSiblings';

export class SettingsController {
  /** Device(s) gêmeo(s) da loja (3F_MEDIDOR ↔ HIDROMETRO, mesmo identifier) — recebem os dados comerciais no save. */
  private commercialTwins: CommercialTwin[] = [];
  /** RFC-0243 O-11: identifier with which `commercialTwins` was resolved (at open). */
  private commercialLookupIdentifier = '';
  /** RFC-0243 O-11: the TB twin query failed at open → retried on save. */
  private commercialTwinsFailed = false;
  /** RFC-0243 O-11: commercial values known before the last sync, per target TB id (event `from`). */
  private commercialBaseline = new Map<string, Record<string, unknown>>();
  private view: SettingsModalView;
  private persister: DefaultSettingsPersister;
  private fetcher: DefaultSettingsFetcher;
  private params: OpenDashboardPopupSettingsParams;
  /** ED-1413: GCDR device id — from params or, like the view, the SERVER_SCOPE attribute. */
  private gcdrDeviceId: string | null = null;
  /**
   * RFC-0243: the device's values as loaded (TB label + SERVER_SCOPE attributes),
   * refreshed after each successful write — the baseline for "only real changes".
   */
  private loadedState: Record<string, unknown> = {};
  /** RFC-0243 A2: loaded state of the space siblings written by "atualizar todos" (per TB id). */
  private siblingBaseline = new Map<string, Record<string, unknown>>();
  /** RFC-0243 A2: old LUC of the last "atualizar todos" (for the partial-failure message). */
  private lastIdentifierFrom = '';

  constructor(params: OpenDashboardPopupSettingsParams) {
    this.params = params;
    this.validateParams();

    // Initialize dependencies with injection support
    // RFC-0086: Pass deviceType, deviceProfile, and mapInstantaneousPower to persister for JSON structure
    const apiConfigWithDeviceInfo = {
      ...params.api,
      deviceType: params.deviceType,
      deviceProfile: params.deviceProfile, // RFC-0086: For 3F_MEDIDOR → deviceProfile resolution
      mapInstantaneousPower: params.mapInstantaneousPower,
    };
    this.persister =
      (params.persister as DefaultSettingsPersister) ||
      new DefaultSettingsPersister(params.jwtToken, apiConfigWithDeviceInfo);
    this.fetcher =
      (params.fetcher as DefaultSettingsFetcher) || new DefaultSettingsFetcher(params.jwtToken, params.api);

    // Initialize view
    this.view = new SettingsModalView({
      title: params.ui?.title || `Settings - ${params.label || params.deviceId}`,
      width: params.ui?.width || 1300,
      theme: 'light', // Default theme
      closeOnBackdrop: params.ui?.closeOnBackdrop !== false,
      domain: params.domain || 'energy',
      deviceType: params.deviceType, // Pass deviceType for conditional rendering
      deviceProfile: params.deviceProfile, // RFC-0076: Pass deviceProfile for 3F_MEDIDOR fallback
      customerName: params.customerName, // RFC-0077: Pass customer/shopping name for display
      customerId: params.customerId || (window as any).MyIOUtils?.customerTB_ID || undefined, // Shared customer context for settings tabs
      dashboardCustomerId: resolveDashboardCustomerId(params.dashboardCustomerId), // RFC-0243
      spaceSiblingsResolver: params.spaceSiblingsResolver, // RFC-0243 A2 (default: MyIOOrchestrator)
      deviceId: params.deviceId, // RFC-0077: Pass deviceId for Power Limits feature
      jwtToken: params.jwtToken, // RFC-0077: Pass jwtToken for API calls
      tbBaseUrl: params.api?.tbBaseUrl, // Pass tbBaseUrl for superAdmin API calls
      themeTokens: params.ui?.themeTokens,
      // Host dashboard palette (createMyIOTheme); falls back to window.MyIOUtils.theme in the view.
      themePalette: params.theme,
      i18n: params.ui?.i18n,
      deviceLabel: params.label, // Pass the device label for dynamic section titles
      connectionData: params.connectionData, // Pass connection info for display
      onSave: this.handleSave.bind(this),
      onClose: this.handleClose.bind(this),
      mapInstantaneousPower: params.mapInstantaneousPower, // RFC-0077: Pass instantaneous power map for Power Limits feature,
      deviceMapInstaneousPower: params.deviceMapInstaneousPower,
      // RFC-0171: Pass superadmin and userEmail for field editing permissions
      // Fallback to window.MyIOUtils.currentUserEmail if not provided (set by MAIN controller)
      superadmin: params.superadmin,
      userEmail: params.userEmail || (window as any).MyIOUtils?.currentUserEmail || null,
      holdingAdmin: params.holdingAdmin ?? (window as any).MyIOUtils?.HoldingAdmin ?? false,
      segmentCatalog: params.segmentCatalog,
      // RFC-0144: Pass enableAnnotationsOnboarding flag for onboarding control
      enableAnnotationsOnboarding: params.enableAnnotationsOnboarding ?? false,
      // RFC-0180: Raw device name + GCDR identifiers for Alarms tab
      deviceName: params.deviceName,
      gcdrDeviceId: params.gcdrDeviceId,
      ingestionId: params.ingestionId ?? null,
      gcdrCustomerId: params.gcdrCustomerId,
      gcdrTenantId: params.gcdrTenantId,
      gcdrApiBaseUrl: params.gcdrApiBaseUrl,
      gcdrApiKey: params.gcdrApiKey,
      prefetchedBundle: params.prefetchedBundle,
      prefetchedAlarms: params.prefetchedAlarms,
      prefetchedRules: params.prefetchedRules,
      // Device timestamps
      createdTime: params.createdTime ?? null,
      lastActivityTime: params.lastActivityTime ?? null,
    });
  }

  async show(): Promise<void> {
    console.info('[SettingsModal] Opening modal', {
      deviceId: this.params.deviceId,
      deviceType: this.params.deviceType,
      deviceProfile: this.params.deviceProfile,
    });

    this.emitEvent('modal_opened');

    // RFC-0080: Fetch GLOBAL mapInstantaneousPower from CUSTOMER if not provided
    if (!this.params.mapInstantaneousPower && this.params.customerId) {
      try {
        const globalMap = await this.fetchGlobalMapInstantaneousPower();
        if (globalMap) {
          this.params.mapInstantaneousPower = globalMap;
          console.log('[SettingsModal] RFC-0080: Loaded GLOBAL mapInstantaneousPower from CUSTOMER');

          // RFC-0086: Update persister with GLOBAL mapInstantaneousPower and deviceProfile
          this.persister = new DefaultSettingsPersister(this.params.jwtToken, {
            ...this.params.api,
            deviceType: this.params.deviceType,
            deviceProfile: this.params.deviceProfile, // RFC-0086: For 3F_MEDIDOR → deviceProfile resolution
            mapInstantaneousPower: globalMap,
          });

          // RFC-0080: Update view config with GLOBAL mapInstantaneousPower
          this.view.updateMapInstantaneousPower(globalMap);
        }
      } catch (error) {
        console.warn('[SettingsModal] RFC-0080: Failed to fetch GLOBAL mapInstantaneousPower:', error);
      }
    }

    // Always fetch current settings; seed provides fallback values for missing attributes
    let initialData: Record<string, any> = this.params.seed ? { ...this.params.seed } : {};
    // RFC-0243: every SERVER_SCOPE attribute as fetched (sanitize keeps only the form's fields)
    let rawLoaded: Record<string, any> = {};
    try {
      const fetchedData = await this.fetcher.fetchCurrentSettings(
        this.params.deviceId,
        this.params.jwtToken,
        this.params.scope || 'SERVER_SCOPE'
      );

      // Merge: seed is the base, fetched entity/attributes override it
      initialData = DefaultSettingsFetcher.mergeWithSeed(fetchedData, this.params.seed);
      rawLoaded = { ...initialData };

      // Sanitize the data
      initialData = DefaultSettingsFetcher.sanitizeFetchedData(initialData);
    } catch (error) {
      console.warn('[SettingsModal] Failed to fetch current settings:', error);
      // Continue with seed data (or empty) as fallback
      if (this.params.onError) {
        this.params.onError({
          code: 'NETWORK_ERROR',
          message: 'Failed to load current settings',
          cause: error,
        });
      }
    }

    // RFC-0243: baseline BEFORE the twin's commercial data is merged into the form
    // (a value inherited from the twin and written to this device is a real change).
    this.loadedState = { ...rawLoaded, ...initialData };

    initialData = await this.loadCommercialTwins(initialData);

    this.gcdrDeviceId = this.params.gcdrDeviceId || initialData.gcdrDeviceId || null;

    this.view.render(initialData);

    // ED-1413: re-send label changes whose GCDR registration is still pending
    // (same changeId → idempotent). Background; never blocks the modal.
    void flushPendingDeviceChanges(this.deviceChangesDeps()).catch((error) =>
      console.warn('[SettingsModal] ED-1413: flush of pending device changes failed:', error)
    );
  }

  /** ED-1413: same GCDR credentials as the modal's other GCDR tabs (params → MyIOOrchestrator). */
  private deviceChangesDeps(): DeviceChangesDeps {
    const orch = (window as any).MyIOOrchestrator || {};
    return {
      api: {
        gcdrApiBaseUrl: this.params.gcdrApiBaseUrl,
        gcdrApiKey: this.params.gcdrApiKey,
        gcdrTenantId: this.params.gcdrTenantId,
      },
      scope: this.params.gcdrCustomerId || orch.gcdrCustomerId || this.params.gcdrTenantId || orch.gcdrTenantId || undefined,
    };
  }

  /**
   * ED-1413 (aba Geral): the confirmed changes that reached ThingsBoard on the open device
   * — partial saves included, like the label before. They become the view's loaded values
   * and go to GCDR as ONE entry (one `system` annotation). Never throws.
   */
  private afterGeneralWrite(meta: SaveMeta, result: PersistResult): void {
    try {
      const device = result.written?.find((w) => w.deviceId === this.params.deviceId);
      const written = (meta.generalChanges || []).filter((c) => SettingsController.reachedTb(c, device));
      if (written.length === 0) return;
      this.view.setLoadedGeneral(written);
      this.recordGeneralChanges(written, meta, result);
    } catch (error) {
      console.error('[SettingsModal] ED-1413: failed to record the General changes in GCDR:', error);
    }
  }

  /** Did this change reach ThingsBoard on the open device? (label → entity; limits → their JSON) */
  private static reachedTb(change: GeneralFieldChange, device: PersistedEntityWrites | undefined): boolean {
    if (!device) return false;
    if (change.field === 'label') return device.label !== undefined;
    const attrs = device.attributes || {};
    if (change.field === 'instantaneousLimits') {
      return (
        attrs.deviceMapInstaneousPower !== undefined ||
        LIMIT_STATUSES.some((s) => {
          const names = limitInputNames(s);
          return attrs[names.down] !== undefined || attrs[names.up] !== undefined;
        })
      );
    }
    return attrs[change.field] !== undefined;
  }

  /**
   * ED-1413: one G-2 entry with every written field of the open device. GCDR registration
   * never undoes TB and never blocks the modal — failures are retried by the queue with
   * the same changeId. No gcdrDeviceId → saved in ThingsBoard only (console warning).
   */
  private recordGeneralChanges(written: GeneralFieldChange[], meta: SaveMeta, result: PersistResult): void {
    const gcdrDeviceId = this.gcdrDeviceId || this.params.gcdrDeviceId;
    const changes = written.map((c) => ({ field: c.field, from: c.from, to: c.to }));
    if (!gcdrDeviceId) {
      console.warn(
        '[SettingsModal] ED-1413: device sem gcdrDeviceId — alterações salvas só no ThingsBoard (sem registro no GCDR)',
        { deviceId: this.params.deviceId, changes }
      );
      return;
    }
    const deps = this.deviceChangesDeps();
    // RFC-0243 A2: "atualizar todos" — the open device's entry shares the siblings' batchId
    const batchId =
      meta.identifierChange?.scope === 'all' && written.some((c) => c.field === 'identifier')
        ? result.identifierBatchId
        : undefined;
    const entry = buildDeviceChangesEntry({
      gcdrDeviceId,
      tbDeviceId: this.params.deviceId,
      changes,
      changedBy: meta.changedBy,
      scope: deps.scope,
      batchId,
    });
    void recordDeviceChange(entry, deps, deviceChangeMessages(changes.map((c) => c.field))).catch((error) =>
      console.error('[SettingsModal] ED-1413: failed to record the General changes in GCDR:', error)
    );
  }

  /**
   * Lojas (3F_MEDIDOR / HIDROMETRO): acha o device gêmeo pelo `identifier` (mesmo customer).
   * O hidrômetro herda ABL/Contrato/Segmento/Atividade do medidor de energia; o medidor de
   * energia só completa campos vazios. Falha na busca → segue com os dados do próprio device.
   */
  private async loadCommercialTwins(initialData: Record<string, any>): Promise<Record<string, any>> {
    this.commercialTwins = [];
    this.commercialTwinsFailed = false;
    this.commercialLookupIdentifier = String(initialData.identifier ?? '').trim();
    if (!isCommercialProfile(this.params.deviceProfile) || !initialData.identifier) return initialData;
    try {
      this.commercialTwins = await this.findTwinsFor(initialData.identifier);
    } catch (error) {
      console.warn('[SettingsModal] Busca do device gêmeo (dados comerciais) falhou:', error);
      this.commercialTwinsFailed = true;
    }
    // RFC-0243 O-11: the space siblings on this panel also receive the data on save (note only;
    // the inherited values still come from the TB twin). No resolver / older MAIN → [].
    const siblings = await findSpaceSiblings({
      identifier: initialData.identifier,
      deviceId: this.params.deviceId,
      resolver: this.params.spaceSiblingsResolver,
    });
    const targets = unionCommercialTargets({ deviceId: this.params.deviceId, twins: this.commercialTwins, siblings });

    let merged: Record<string, any> = initialData;
    if (this.commercialTwins.length > 1) {
      console.warn(
        '[SettingsModal] Mais de um device gêmeo com o mesmo identifier — herda do primeiro, salva em todos:',
        this.commercialTwins.map((t) => t.name)
      );
    }
    if (this.commercialTwins.length > 0) {
      merged = mergeTwinCommercial(initialData, this.commercialTwins[0].attrs, this.params.deviceProfile);
    }
    if (targets.length > 0) {
      merged = { ...merged, _commercialTwinLabel: targets.map((t) => t.name).join(', ') };
    }
    return merged;
  }

  /** TB twin query (opposite store profile, same identifier + customer). Throws on HTTP failure. */
  private findTwinsFor(identifier: unknown): Promise<CommercialTwin[]> {
    return findCommercialTwins({
      tbBaseUrl: this.params.api?.tbBaseUrl || window.location.origin,
      jwtToken: this.params.jwtToken,
      customerId: this.params.customerId || (window as any).MyIOUtils?.customerTB_ID || null,
      deviceId: this.params.deviceId,
      deviceProfile: this.params.deviceProfile,
      identifier: String(identifier ?? ''),
    });
  }

  /**
   * RFC-0243 O-11 — targets of the commercial sync = union of (a) the TB twin(s) and (b) the space
   * siblings on this panel, de-duplicated by TB id, without the open device.
   *
   * Lookup identifier = the one the device holds AFTER this save: the new LUC when it reached TB in
   * this same save (A2 writes the identifier — device, then "atualizar todos" siblings — BEFORE the
   * commercial sync), otherwise the loaded one. So with "apenas este" the old space no longer
   * receives the data; with "todos" the siblings that got the new LUC do.
   *  - (a): reuses the twins resolved at open when the identifier is unchanged (no extra request,
   *    exactly today); re-queries TB with the new identifier, or when the open query failed.
   *  - (b): `findSpaceSiblings(identifier)` + the siblings just written by "atualizar todos" (the
   *    MAIN index only sees their new LUC after the event).
   */
  private async resolveCommercialSyncTargets(
    deviceWrites: PersistedEntityWrites,
    result: PersistResult,
    idChange: SaveMeta['identifierChange']
  ) {
    const written = deviceWrites.attributes?.identifier;
    const savedIdentifier = String(written ?? this.loadedState.identifier ?? '').trim();
    const changed = normalizeIdentifier(savedIdentifier) !== normalizeIdentifier(this.commercialLookupIdentifier);
    const reuseTwins = !changed && !this.commercialTwinsFailed;

    const extraSiblings: SpaceSibling[] = [];
    if (changed && idChange?.scope === 'all') {
      const okIds = new Set((result.identifierSiblings || []).filter((s) => s.ok).map((s) => s.deviceId));
      for (const s of idChange.siblings) {
        if (okIds.has(s.tbId)) extraSiblings.push({ ...s, identifier: savedIdentifier });
      }
    }

    return resolveCommercialTargets({
      deviceId: this.params.deviceId,
      findTwins: async () => {
        if (reuseTwins) return this.commercialTwins;
        if (!savedIdentifier) return [];
        return this.findTwinsFor(savedIdentifier);
      },
      findSiblings: () =>
        findSpaceSiblings({
          identifier: savedIdentifier,
          deviceId: this.params.deviceId,
          resolver: this.params.spaceSiblingsResolver,
        }),
      extraSiblings,
    });
  }

  /**
   * RFC-0080: Fetch GLOBAL mapInstantaneousPower from CUSTOMER SERVER_SCOPE
   */
  private async fetchGlobalMapInstantaneousPower(): Promise<object | null> {
    const customerId = this.params.customerId;
    const jwtToken = this.params.jwtToken;

    if (!customerId || !jwtToken) {
      console.warn('[SettingsModal] RFC-0080: Cannot fetch GLOBAL - missing customerId or token');
      return null;
    }

    try {
      const tbBaseUrl = this.params.api?.tbBaseUrl || window.location.origin;
      const url = `${tbBaseUrl}/api/plugins/telemetry/CUSTOMER/${customerId}/values/attributes/SERVER_SCOPE?keys=mapInstantaneousPower`;

      console.log('[SettingsModal] RFC-0080: Fetching GLOBAL from:', url);

      // Use AbortController for timeout (8s)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(url, {
        headers: {
          'X-Authorization': `Bearer ${jwtToken}`,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const attrs = await response.json();
      const powerLimitsAttr = attrs.find((a: any) => a.key === 'mapInstantaneousPower');

      if (!powerLimitsAttr) {
        console.log('[SettingsModal] RFC-0080: No GLOBAL mapInstantaneousPower found on CUSTOMER');
        return null;
      }

      const value =
        typeof powerLimitsAttr.value === 'string' ? JSON.parse(powerLimitsAttr.value) : powerLimitsAttr.value;

      console.log('[SettingsModal] RFC-0080: Loaded GLOBAL mapInstantaneousPower:', value);
      return value;
    } catch (error) {
      console.error('[SettingsModal] RFC-0080: Failed to fetch GLOBAL mapInstantaneousPower:', error);
      return null;
    }
  }

  private validateParams(): void {
    if (!this.params.jwtToken) {
      throw new Error('jwtToken is required for settings persistence');
    }

    if (!this.params.deviceId) {
      throw new Error('deviceId is required');
    }
  }

  private async handleSave(formData: Record<string, any>, meta?: SaveMeta): Promise<void> {
    console.info('[SettingsModal] Save initiated', { deviceId: this.params.deviceId, formData });

    this.emitEvent('save_started', { formData });
    this.view.showLoadingState(true);

    try {
      const result = await this.saveSettings(formData, meta);

      // ED-1413: the confirmed General changes that reached ThingsBoard → one GCDR entry
      // (even if another part of the save failed) and no longer pending in the view, so a
      // retry of the rest doesn't re-ask/re-record.
      if (meta?.generalChanges?.length) this.afterGeneralWrite(meta, result);

      // RFC-0243 A2: "atualizar todos" — every sibling the identifier reached gets its GCDR history
      if (meta?.identifierChange) this.afterIdentifierWrite(meta, result);

      // RFC-0243: built from what was actually written, BEFORE choosing the
      // success/error message — a partial save still publishes what reached TB.
      this.emitSettingsChanged(result);

      if (result.ok) {
        console.info('[SettingsModal] Settings saved successfully', result);
        this.emitEvent('save_completed', { result });

        if (this.params.onSaved) {
          this.params.onSaved(result);
        }

        // Close modal on successful save
        setTimeout(() => {
          this.view.close();
        }, 500); // Brief delay to show success state
      } else {
        console.error('[SettingsModal] Save failed:', result);
        this.emitEvent('save_failed', { result });

        const errorMessage = this.getErrorMessage(result);
        this.view.showError(errorMessage);

        if (this.params.onError) {
          this.params.onError({
            code: 'VALIDATION_ERROR',
            message: errorMessage,
            cause: result,
          });
        }
      }
    } catch (error) {
      console.error('[SettingsModal] Save error:', error);
      this.emitEvent('save_failed', { error: error.message });

      const errorMessage = 'Network error occurred while saving settings';
      this.view.showError(errorMessage);

      if (this.params.onError) {
        this.params.onError({
          code: 'NETWORK_ERROR',
          message: errorMessage,
          cause: error,
        });
      }
    } finally {
      this.view.showLoadingState(false);
    }
  }

  /**
   * RFC-0243 A2: the identifier write is confirmed per device. Refreshes the view's
   * baseline; with "todos" each written sibling gets its own GCDR entry (ED-1413 queue,
   * same batchId). The open device's change travels in its General entry
   * (`recordGeneralChanges`) — one annotation per save. Never throws.
   */
  private afterIdentifierWrite(meta: SaveMeta, result: PersistResult): void {
    const change = meta.identifierChange;
    if (!change) return;
    try {
      const device = result.written?.find((w) => w.deviceId === this.params.deviceId);
      const deviceWritten = device?.attributes?.identifier !== undefined;
      if (!deviceWritten) return;
      this.view.setLoadedIdentifier(change.to);
      if (change.scope !== 'all') return;

      const okIds = new Set((result.identifierSiblings || []).filter((s) => s.ok).map((s) => s.deviceId));
      const targets: IdentifierChangeTarget[] = [];
      for (const sibling of change.siblings) {
        if (!okIds.has(sibling.tbId)) continue;
        targets.push({
          tbDeviceId: sibling.tbId,
          gcdrDeviceId: sibling.gcdrDeviceId,
          from: String(sibling.identifier ?? change.from).trim(),
          label: sibling.label || sibling.name,
        });
      }
      if (targets.length === 0) return;
      recordIdentifierChanges(
        { targets, to: change.to, changedBy: meta.changedBy, batchId: result.identifierBatchId },
        this.deviceChangesDeps()
      );
    } catch (error) {
      console.error('[SettingsModal] RFC-0243: failed to record identifier change in GCDR:', error);
    }
  }

  private async saveSettings(formData: Record<string, any>, meta?: SaveMeta): Promise<PersistResult> {
    const result: PersistResult = {
      ok: true,
      timestamp: new Date().toISOString(),
    };
    // RFC-0243: per-entity values actually written (device first, then twins)
    const deviceWrites: PersistedEntityWrites = { deviceId: this.params.deviceId, failed: [] };
    const writes: PersistedEntityWrites[] = [deviceWrites];
    result.written = writes;

    // 1. Update device label if provided
    if (formData.label) {
      try {
        const labelResult = await this.persister.saveEntityLabel(this.params.deviceId, formData.label);
        if (labelResult.ok) {
          deviceWrites.label = labelResult.written?.label ?? String(formData.label).trim();
        } else {
          deviceWrites.failed!.push('label');
        }

        result.entity = {
          ok: labelResult.ok,
          updated: labelResult.ok ? ['label'] : undefined,
          error: labelResult.error
            ? {
                code: labelResult.error.code,
                message: labelResult.error.message,
                cause: labelResult.error.cause,
              }
            : undefined,
        };

        if (!labelResult.ok) {
          result.ok = false;
        }
      } catch (error) {
        result.entity = {
          ok: false,
          error: {
            code: 'UNKNOWN_ERROR',
            message: error.message || 'Failed to save device label',
            cause: error,
          },
        };
        result.ok = false;
        if (!deviceWrites.failed!.includes('label')) deviceWrites.failed!.push('label');
      }
    }

    // 2. Update SERVER_SCOPE attributes (all fields except label)
    const attributes = this.extractAttributes(formData);

    // Always stamp lastUpdatedTime on every save (UTC ms long)
    attributes.lastUpdatedTime = Date.now();

    if (Object.keys(attributes).length > 0) {
      try {
        const attributesResult = await this.persister.saveServerScopeAttributes(
          this.params.deviceId,
          attributes
        );
        if (attributesResult.ok) {
          deviceWrites.attributes = attributesResult.written ?? { ...attributes };
        } else {
          deviceWrites.failed!.push(...(attributesResult.failedKeys ?? Object.keys(attributes)));
        }

        result.serverScope = {
          ok: attributesResult.ok,
          updatedKeys: attributesResult.updatedKeys,
          error: attributesResult.error
            ? {
                code: attributesResult.error.code,
                message: attributesResult.error.message,
                cause: attributesResult.error.cause,
              }
            : undefined,
        };

        if (!attributesResult.ok) {
          result.ok = false;
        }
      } catch (error) {
        result.serverScope = {
          ok: false,
          error: {
            code: 'UNKNOWN_ERROR',
            message: error.message || 'Failed to save device attributes',
            cause: error,
          },
        };
        result.ok = false;
        deviceWrites.failed!.push(...Object.keys(attributes));
      }
    }

    // 2b. RFC-0243 A2 — "atualizar todos": o mesmo identifier em cada irmão do espaço
    //     (uma requisição por TB id, resultado por id, sem rollback). Só depois que o
    //     device aberto recebeu o novo LUC — senão os irmãos ficariam à frente dele.
    const idChange = meta?.identifierChange;
    if (idChange && idChange.scope === 'all' && idChange.siblings.length > 0) {
      this.lastIdentifierFrom = idChange.from;
      result.identifierBatchId = newIdentifierBatchId();
      result.identifierSiblings = [];
      const deviceGotIdentifier = deviceWrites.attributes?.identifier !== undefined;
      if (!deviceGotIdentifier) {
        for (const s of idChange.siblings) {
          result.identifierSiblings.push({
            deviceId: s.tbId,
            name: formatSiblingLine(s),
            ok: false,
            error: { code: 'NOT_ATTEMPTED', message: 'não gravado (falha no device aberto)' },
          });
        }
        result.ok = false;
      } else {
        const siblingResults = await writeIdentifierToSiblings({
          siblings: idChange.siblings,
          identifier: idChange.to,
          extra: () => ({ lastUpdatedTime: Date.now() }),
          save: (tbId, payload) => this.persister.saveServerScopeAttributes(tbId, payload),
        });
        for (const r of siblingResults) {
          const tbId = r.sibling.tbId;
          this.siblingBaseline.set(tbId, { identifier: r.sibling.identifier ?? idChange.from });
          result.identifierSiblings.push({
            deviceId: tbId,
            name: formatSiblingLine(r.sibling),
            ok: r.ok,
            ...(r.ok ? {} : { error: { code: 'UNKNOWN_ERROR', message: r.error || 'erro' } }),
          });
          if (r.ok) {
            writes.push({ deviceId: tbId, attributes: r.written });
          } else {
            result.ok = false;
            writes.push({ deviceId: tbId, failed: ['identifier'] });
          }
        }
      }
    }

    // 3. Lojas: replica os dados comerciais — RFC-0243 O-11: união do gêmeo do TB (energia ↔ água,
    //    mesmo identifier) + irmãos do espaço neste painel, um resultado por TB id (sem diálogo).
    const commercial = pickCommercial(formData);
    if (isCommercialProfile(this.params.deviceProfile) && Object.keys(commercial).length > 0) {
      const resolved = await this.resolveCommercialSyncTargets(deviceWrites, result, idChange);
      if (!resolved.twinsFailed) {
        // the twins now match the identifier as saved (a retry reuses them)
        this.commercialTwins = resolved.twins;
        this.commercialTwinsFailed = false;
        this.commercialLookupIdentifier = String(
          deviceWrites.attributes?.identifier ?? this.loadedState.identifier ?? ''
        ).trim();
      }
      if (resolved.targets.length > 0) result.commercialTwins = [];
      for (const target of resolved.targets) {
        const payload = { ...commercial, lastUpdatedTime: Date.now() };
        if (!this.commercialBaseline.has(target.id)) this.commercialBaseline.set(target.id, { ...target.attrs });
        const base = { deviceId: target.id, name: target.name, source: target.source };
        try {
          const res = await this.persister.saveServerScopeAttributes(target.id, payload);
          result.commercialTwins!.push({ ...base, ok: res.ok, error: res.error });
          if (!res.ok) result.ok = false;
          writes.push(
            res.ok
              ? { deviceId: target.id, attributes: res.written ?? payload }
              : { deviceId: target.id, failed: res.failedKeys ?? Object.keys(payload) }
          );
        } catch (error) {
          writes.push({ deviceId: target.id, failed: Object.keys(payload) });
          result.commercialTwins!.push({
            ...base,
            ok: false,
            error: { code: 'UNKNOWN_ERROR', message: error.message || 'Failed to save twin device', cause: error },
          });
          result.ok = false;
        }
      }
    }

    return result;
  }

  /**
   * RFC-0243 §1/§4: publishes `myio:device-settings-changed` with the values that
   * reached ThingsBoard and differ from the loaded state, per entity. Then the
   * loaded state is refreshed, so a retry of a partial save emits only what is new.
   * Nothing written → no event.
   */
  private emitSettingsChanged(result: PersistResult): void {
    try {
      // One entity per device: a twin that is also a space sibling (A2) gets both writes merged
      const byId = new Map<string, DeviceSettingsEntityResult>();
      for (const w of result.written || []) {
        const isDevice = w.deviceId === this.params.deviceId;
        // RFC-0243 O-11: commercial target (TB twin and/or panel sibling) → values known before the sync
        const commercialBase = isDevice ? undefined : this.commercialBaseline.get(w.deviceId);
        // A2 sibling write (identifier) → its own baseline; commercial write → target's baseline
        const sibling =
          !isDevice && w.attributes?.identifier !== undefined ? this.siblingBaseline.get(w.deviceId) : undefined;
        const loaded: Record<string, unknown> = isDevice ? this.loadedState : sibling || commercialBase || {};
        let entity = byId.get(w.deviceId);
        if (!entity) {
          entity = { deviceId: w.deviceId, changes: {} };
          byId.set(w.deviceId, entity);
        }
        const changes = entity.changes;

        if (w.label !== undefined) addFieldChange(changes, 'label', loaded.label, w.label);
        for (const [key, value] of Object.entries(w.attributes || {})) {
          if (SettingsController.EVENT_IGNORED_KEYS.has(key)) continue;
          addFieldChange(changes, key, loaded[key], value);
        }
        if (w.failed && w.failed.length) entity.failed = [...(entity.failed || []), ...w.failed];

        // Refresh the baseline with what TB now holds
        if (w.label !== undefined) loaded.label = w.label;
        for (const [key, value] of Object.entries(w.attributes || {})) loaded[key] = value;
      }

      emitDeviceSettingsChanged({
        source: 'general',
        domain: this.params.domain,
        dashboardCustomerId: resolveDashboardCustomerId(this.params.dashboardCustomerId),
        // RFC-0243 A2: "atualizar todos" — one event, every written device, shared batchId
        ...(result.identifierBatchId ? { batchId: result.identifierBatchId } : {}),
        entities: Array.from(byId.values()),
      });
    } catch (error) {
      // Never let the live-update signal break the save flow
      console.warn('[SettingsModal] RFC-0243: failed to emit device-settings-changed:', error);
    }
  }

  /** RFC-0243: keys stamped on every save — never a user change. */
  private static readonly EVENT_IGNORED_KEYS = new Set(['lastUpdatedTime']);

  private extractAttributes(formData: Record<string, any>): Record<string, unknown> {
    const attributes: Record<string, unknown> = {};

    // All fields except label go to attributes
    for (const [key, value] of Object.entries(formData)) {
      if (key !== 'label' && value !== undefined && value !== null && value !== '') {
        attributes[key] = value;
      }
    }

    return attributes;
  }

  private getErrorMessage(result: PersistResult): string {
    const errors: string[] = [];

    if (result.entity?.error) {
      errors.push(`Device label: ${result.entity.error.message}`);
    }

    if (result.serverScope?.error) {
      errors.push(`Settings: ${result.serverScope.error.message}`);
    }

    for (const twin of result.commercialTwins || []) {
      if (!twin.ok) {
        errors.push(`Dados de cadastro não replicados em ${twin.name}: ${twin.error?.message || 'erro'}`);
      }
    }

    // RFC-0243 A2: sensors of the space that kept the old LUC (no rollback of the others)
    const keptOld = (result.identifierSiblings || []).filter((s) => !s.ok);
    if (keptOld.length) {
      const from = this.lastIdentifierFrom;
      errors.push(
        describeSiblingFailures(
          keptOld.map((s) => ({ tbId: s.deviceId, label: s.name })),
          from
        )
      );
    }

    return errors.length > 0 ? errors.join('; ') : 'Failed to save settings';
  }

  private handleClose(): void {
    console.info('[SettingsModal] Modal closed');
    this.emitEvent('modal_closed');

    // Actually close the modal view
    this.view.close();

    if (this.params.onClose) {
      this.params.onClose();
    }
  }

  private emitEvent(type: SettingsEvent['type'], data?: Record<string, unknown>): void {
    if (this.params.onEvent) {
      const event: SettingsEvent = {
        type,
        deviceId: this.params.deviceId,
        timestamp: new Date().toISOString(),
        data,
      };

      try {
        this.params.onEvent(event);
      } catch (error) {
        console.warn('[SettingsModal] Event handler error:', error);
      }
    }
  }

  /**
   * Utility method to validate form data before save
   */
  private validateFormData(formData: Record<string, any>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // GUID validation
    if (formData.guid) {
      const guidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!guidPattern.test(formData.guid)) {
        errors.push('GUID must be in valid UUID format');
      }
    }

    // Numeric validation
    const numericFields = [
      'maxDailyKwh',
      'maxNightKwh',
      'maxBusinessKwh',
      'minTemperature',
      'maxTemperature',
      'offSetTemperature',
      'minWaterLevel',
      'maxWaterLevel',
    ];
    for (const field of numericFields) {
      if (formData[field] !== undefined) {
        const num = Number(formData[field]);
        // Temperature fields can be negative, consumption fields must be >= 0
        if (isNaN(num) || (field.includes('Kwh') && num < 0)) {
          errors.push(`${field} must be a valid number`);
        }
        // Water level fields must be between 0 and 100
        if (field.includes('WaterLevel')) {
          if (num < 0 || num > 100) {
            errors.push(`${field} must be between 0 and 100`);
          }
        }
        // offSetTemperature must be between -99.99 and +99.99
        if (field === 'offSetTemperature') {
          if (num < -99.99 || num > 99.99) {
            errors.push(`${field} must be between -99.99 and +99.99`);
          }
        }
      }
    }

    // Temperature range validation
    if (formData.minTemperature !== undefined && formData.maxTemperature !== undefined) {
      const minTemp = Number(formData.minTemperature);
      const maxTemp = Number(formData.maxTemperature);
      if (!isNaN(minTemp) && !isNaN(maxTemp) && minTemp >= maxTemp) {
        errors.push('Minimum temperature must be less than maximum temperature');
      }
    }

    // Water level range validation
    if (formData.minWaterLevel !== undefined && formData.maxWaterLevel !== undefined) {
      const minLevel = Number(formData.minWaterLevel);
      const maxLevel = Number(formData.maxWaterLevel);
      if (!isNaN(minLevel) && !isNaN(maxLevel) && minLevel >= maxLevel) {
        errors.push('Minimum water level must be less than maximum water level');
      }
    }

    // String length validation
    if (formData.label && formData.label.length > 255) {
      errors.push('Device label must be 255 characters or less');
    }

    if (formData.floor && formData.floor.length > 50) {
      errors.push('Floor must be 50 characters or less');
    }

    // Campos comerciais (texto livre)
    if (formData.abl && formData.abl.length > 50) {
      errors.push('ABL must be 50 characters or less');
    }

    if (formData.contract && formData.contract.length > 100) {
      errors.push('Contract must be 100 characters or less');
    }

    if (formData.storeNumber && formData.storeNumber.length > 20) {
      errors.push('Store number must be 20 characters or less');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Public method to programmatically close the modal
   */
  public closeModal(): void {
    this.view.close();
  }

  /**
   * Public method to get current form data
   */
  public getCurrentFormData(): Record<string, any> {
    return this.view.getFormData();
  }
}
