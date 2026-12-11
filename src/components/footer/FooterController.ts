/**
 * RFC-0115: Footer Component Library
 * Controller for the Footer Component - handles business logic and state
 */

import {
  FooterComponentParams,
  SelectedEntity,
  SelectionStore,
  UnitType,
  DateRange,
  DEFAULT_CONFIG_TEMPLATE,
  FooterDeviceRecord,
  FooterGroupDropPayload,
  FooterGroupDropResult,
} from './types';
import { formatDomainMeasure, resolveMeasureSetting, FooterDomainDescriptor } from './valueFormat';
import { FooterView } from './FooterView';
import { showMixedUnitsAlert, showLimitAlert, hideAlert, setAlertColors } from './AlertDialogs';
import { ComparisonHandler } from './ComparisonHandler';

/**
 * Logger helper for debug mode
 */
function createLogger(debug: boolean) {
  const prefix = '[FooterComponent]';
  return {
    log: (...args: unknown[]) => debug && console.log(prefix, ...args),
    warn: (...args: unknown[]) => debug && console.warn(prefix, ...args),
    error: (...args: unknown[]) => console.error(prefix, ...args),
  };
}

/**
 * Internal SelectionStore for standalone mode
 * Used when no external store is provided
 */
class InternalSelectionStore implements SelectionStore {
  private entities: Map<string, SelectedEntity> = new Map();
  private listeners: Map<string, Array<(...args: unknown[]) => void>> = new Map();
  private maxSelections: number;

  constructor(maxSelections: number = DEFAULT_CONFIG_TEMPLATE.maxSelections ?? 20) {
    this.maxSelections = maxSelections;
  }

  /**
   * Updates the maximum selection limit at runtime.
   * If the current selection exceeds the new limit, trims the oldest
   * entries (insertion order) and emits `selection:change`.
   */
  setMaxSelections(n: number): void {
    const v = Math.floor(Number(n));
    if (!Number.isFinite(v) || v < 1) return;
    this.maxSelections = v;
    if (this.entities.size > v) {
      const kept = Array.from(this.entities.entries()).slice(0, v);
      this.entities = new Map(kept);
      this.emit('selection:change', this.getSelectedEntities());
      this.emit('selection:limit-reached', v);
    }
  }

  getMaxSelections(): number {
    return this.maxSelections;
  }

  on(event: string, handler: (...args: unknown[]) => void): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push(handler);
  }

  off(event: string, handler: (...args: unknown[]) => void): void {
    const handlers = this.listeners.get(event);
    if (handlers) {
      const index = handlers.indexOf(handler);
      if (index !== -1) {
        handlers.splice(index, 1);
      }
    }
  }

  private emit(event: string, ...args: unknown[]): void {
    const handlers = this.listeners.get(event) || [];
    handlers.forEach(handler => handler(...args));
  }

  add(entity: SelectedEntity): boolean {
    if (this.entities.has(entity.id)) {
      return false; // Already exists
    }

    if (this.entities.size >= this.maxSelections) {
      this.emit('selection:limit-reached', this.maxSelections);
      return false;
    }

    this.entities.set(entity.id, entity);
    this.emit('selection:change', this.getSelectedEntities());
    return true;
  }

  remove(entityId: string): void {
    if (this.entities.has(entityId)) {
      this.entities.delete(entityId);
      this.emit('selection:change', this.getSelectedEntities());
    }
  }

  clear(): void {
    this.entities.clear();
    this.emit('selection:change', []);
  }

  getSelectedEntities(): SelectedEntity[] {
    return Array.from(this.entities.values());
  }

  getSelectionCount(): number {
    return this.entities.size;
  }
}

/** The id-keyed global store (MyIOSelectionStore): entities are registered, ids are selected. */
interface IdSelectionStore {
  registerEntity: (entity: Record<string, unknown>) => void;
  entities?: Map<string, unknown>;
}

/** Domains whose activation clears the selection when the caller does not provide its own list. */
const DEFAULT_SELECTION_DOMAINS = ['energy', 'water', 'temperature', 'tank'];

/**
 * FooterController class - handles business logic and SelectionStore integration
 */
export class FooterController {
  private store: SelectionStore | null = null;
  private view: FooterView;
  private comparisonHandler: ComparisonHandler;
  private log: ReturnType<typeof createLogger>;

  private currentUnitType: UnitType | null = null;
  private maxSelections: number;
  private dateRange: DateRange | null = null;

  // Bound event handlers (for removal)
  private boundHandleSelectionChange: () => void;
  private boundHandleLimitReached: () => void;
  private boundHandleDashboardState: (e: CustomEvent) => void;

  constructor(private params: FooterComponentParams, view: FooterView) {
    this.view = view;
    // Resolution order: explicit param > configTemplate > DEFAULT_CONFIG_TEMPLATE > 20
    this.maxSelections =
      params.maxSelections
      ?? params.configTemplate?.maxSelections
      ?? DEFAULT_CONFIG_TEMPLATE.maxSelections
      ?? 20;
    this.log = createLogger(params.debug ?? false);

    // Set alert colors
    if (params.colors) {
      setAlertColors(params.colors);
    }

    // Create comparison handler
    this.comparisonHandler = new ComparisonHandler(params);

    // Bind event handlers
    this.boundHandleSelectionChange = this.handleSelectionChange.bind(this);
    this.boundHandleLimitReached = this.handleLimitReached.bind(this);
    this.boundHandleDashboardState = this.handleDashboardState.bind(this);

    // Initialize
    this.initStore();
    this.bindViewEvents();
    this.bindWindowEvents();

    // Initial render
    this.handleSelectionChange();
  }

  /**
   * Initialize the selection store
   */
  private initStore(): void {
    // Use provided store or try to get from window
    if (this.params.selectionStore) {
      this.store = this.params.selectionStore;
      this.log.log('Using provided SelectionStore');
    } else {
      // Try window.MyIOLibrary.MyIOSelectionStore or window.MyIOSelectionStore
      const win = window as any;
      const externalStore = win.MyIOLibrary?.MyIOSelectionStore || win.MyIOSelectionStore;

      if (externalStore) {
        this.store = externalStore;
        this.log.log('Using global SelectionStore');
      } else {
        // Create internal store for standalone mode
        this.store = new InternalSelectionStore(this.maxSelections);
        this.log.log('Using internal SelectionStore (standalone mode)');
      }
    }

    // Bind store events
    this.store.on('selection:change', this.boundHandleSelectionChange);
    this.store.on('selection:totals', this.boundHandleSelectionChange);
    this.store.on('selection:limit-reached', this.boundHandleLimitReached);

    this.log.log('SelectionStore initialized');
  }

  /**
   * Bind view events
   */
  private bindViewEvents(): void {
    this.view.on('compare-click', () => {
      this.openCompareModal();
    });

    this.view.on('clear-click', () => {
      this.clearSelection();
      this.params.onClearClick?.();
    });

    this.view.on('chip-remove', (entityId) => {
      if (typeof entityId === 'string') {
        this.removeEntity(entityId);
        this.params.onChipRemove?.(entityId);
      }
    });

    this.view.on('drop', (dropData) => {
      // Handle both string (legacy) and object (new format with entity data)
      if (typeof dropData === 'string') {
        this.addEntityById(dropData);
      } else if (dropData && typeof dropData === 'object') {
        const { id, entityJson, group } = dropData as unknown as {
          id?: string;
          entityJson?: string;
          group?: FooterGroupDropPayload;
        };
        if (group) {
          this.addGroup(group);
        } else if (id) {
          this.addEntityByIdWithData(id, entityJson);
        }
      }
    });
  }

  /**
   * Bind window events (dashboard state changes)
   */
  private bindWindowEvents(): void {
    window.addEventListener('myio:dashboard-state', this.boundHandleDashboardState as EventListener);
    // Values follow the customer's measurement settings only when descriptors were given.
    if (this.params.domainMap) {
      window.addEventListener('myio:measurement-settings-updated', this.boundHandleSelectionChange);
    }
    this.log.log('Window events bound');
  }

  // ============== Domain descriptor binding ==============

  private descriptorOf(unitType: string | null | undefined): FooterDomainDescriptor | null {
    return (unitType && this.params.domainMap?.[unitType]) || null;
  }

  /** An instant domain is averaged, never summed (built-in rule when there is no descriptor). */
  private isAveraged(unitType: string | null): boolean {
    const desc = this.descriptorOf(unitType);
    return desc ? desc.measureKind === 'instant' : unitType === 'temperature';
  }

  /** Value text through the measurement settings; `undefined` = built-in number + raw unit. */
  private formatMeasure(value: number | null | undefined, unitType: string | null | undefined): string | undefined {
    const desc = this.descriptorOf(unitType);
    if (!desc || !unitType) return undefined;
    return formatDomainMeasure(value, desc, resolveMeasureSetting(this.params.getMeasurementSettings?.(), unitType));
  }

  /** Stores keyed by id (MyIOSelectionStore) register the entity and select its id. */
  private get idStore(): IdSelectionStore | null {
    const s = this.store as unknown as IdSelectionStore | null;
    return s && typeof s.registerEntity === 'function' ? s : null;
  }

  private addToStore(entity: SelectedEntity): boolean {
    if (!this.store) return false;
    const ids = this.idStore;
    if (!ids) return this.store.add(entity);
    const before = this.getSelectionCount();
    ids.registerEntity(entity as unknown as Record<string, unknown>);
    (this.store.add as unknown as (id: string) => void)(entity.id);
    return this.getSelectionCount() > before;
  }

  /** Dashboard device → dock entity (unit and unit type from its domain descriptor). */
  private entityFromDevice(id: string, device: FooterDeviceRecord): SelectedEntity {
    const domain = String(device.domain || '');
    const desc = this.descriptorOf(domain);
    const unit = desc?.unit || this.detectUnitFromEntity(device);
    const value = Number(device.value);
    return {
      id: String(device.id || device.entityId || id),
      name: String(device.labelOrName || device.label || device.name || 'Device'),
      lastValue: Number.isFinite(value) ? value : 0,
      unit,
      icon: (domain && desc ? domain : this.detectIconFromUnit(unit)) as UnitType,
      customerName: '',
      ingestionId: String(device.ingestionId || device.id || id),
    };
  }

  /**
   * Handle dashboard state change (tab switch from MENU)
   */
  private handleDashboardState(e: CustomEvent): void {
    const domain = e.detail?.domain || e.detail?.tab;

    const clearOn = this.params.selectionDomains ?? DEFAULT_SELECTION_DOMAINS;
    if (domain && clearOn.includes(domain)) {
      const count = this.getSelectionCount();
      if (count > 0) {
        this.log.log(`Clearing ${count} selections due to domain change to: ${domain}`);
        this.clearSelection();
      }
    }
  }

  /**
   * Handle selection change from store
   */
  private handleSelectionChange(): void {
    const entities = this.getSelectedEntities();
    const count = entities.length;

    this.log.log('Selection changed:', count, 'entities');

    // Validate unit types
    const detectedType = this.detectUnitType(entities);

    // Handle mixed types
    if (detectedType === 'mixed') {
      this.log.warn('Mixed unit types detected - clearing selection');
      const types = this.getUniqueTypes(entities);
      this.params.onMixedTypes?.(types);
      showMixedUnitsAlert();
      this.clearSelection();
      return;
    }

    // Handle type change
    if (detectedType && this.currentUnitType && detectedType !== this.currentUnitType) {
      this.log.warn(`Unit type changed from ${this.currentUnitType} to ${detectedType} - clearing`);
      this.currentUnitType = detectedType;
      this.clearSelection();
      return;
    }

    // Update current type
    this.currentUnitType = detectedType;

    // Calculate totals
    const { totalValue, displayValue } = this.calculateTotals(entities, detectedType);

    // Update view (values through the domain descriptor + measurement settings when available)
    const totalText = count > 0 ? this.formatMeasure(displayValue, detectedType) : undefined;
    this.view.renderDock(entities, (e) => this.formatMeasure(e.lastValue, e.icon));
    this.view.updateTotals(
      count,
      displayValue,
      detectedType,
      totalText === undefined ? null : { text: totalText, average: this.isAveraged(detectedType) }
    );
    this.view.setCompareEnabled(count >= 2);
    this.view.setClearEnabled(count > 0);

    // Callback
    this.params.onSelectionChange?.(entities);
  }

  /**
   * Handle limit reached from store
   */
  private handleLimitReached(): void {
    this.log.log('Selection limit reached');
    showLimitAlert(this.maxSelections);
    this.params.onLimitReached?.(this.maxSelections);
  }

  /**
   * Detect unit type from entities
   */
  private detectUnitType(entities: SelectedEntity[]): UnitType | 'mixed' | null {
    if (!entities || entities.length === 0) return null;

    const types = new Set<string>();
    entities.forEach(entity => {
      if (entity?.icon) {
        types.add(entity.icon);
      }
    });

    if (types.size === 0) return null;
    if (types.size > 1) return 'mixed';

    return Array.from(types)[0] as UnitType;
  }

  /**
   * Get unique types from entities
   */
  private getUniqueTypes(entities: SelectedEntity[]): string[] {
    const types = new Set<string>();
    entities.forEach(entity => {
      if (entity?.icon) {
        types.add(entity.icon);
      }
    });
    return Array.from(types);
  }

  /**
   * Calculate total and display values
   */
  private calculateTotals(entities: SelectedEntity[], unitType: UnitType | null): {
    totalValue: number;
    displayValue: number;
  } {
    let totalValue = 0;
    let validCount = 0;

    entities.forEach(entity => {
      if (entity && typeof entity.lastValue === 'number') {
        totalValue += entity.lastValue;
        validCount++;
      }
    });

    // For temperature (any instant domain, by descriptor), show average
    let displayValue = totalValue;
    if (this.isAveraged(unitType) && validCount > 0) {
      displayValue = totalValue / validCount;
    }

    return { totalValue, displayValue };
  }

  // ============== Public Methods ==============

  /**
   * Add an entity to the selection by ID alone (bare-id drop): the id must already be
   * registered in an id-keyed store (the device cards register themselves) or be found
   * through `params.resolveDevice`.
   */
  addEntityById(entityId: string): boolean {
    const id = String(entityId || '');
    if (!this.store || !id) return false;
    const ids = this.idStore;
    if (ids?.entities?.has?.(id)) {
      const before = this.getSelectionCount();
      (this.store.add as unknown as (x: string) => void)(id);
      return this.getSelectionCount() > before;
    }
    const device = this.params.resolveDevice?.(id);
    if (device) return this.addToStore(this.entityFromDevice(id, device));
    this.log.warn('addEntityById: unknown device (not in the store, resolveDevice found nothing)', id);
    return false;
  }

  /**
   * Group drop (an info-panel category card): adds every device of the group, stopping at the
   * selection limit (one alert). A group of another unit type than the current selection is
   * refused with the mixed-units alert — the selection is kept.
   */
  addGroup(payload: FooterGroupDropPayload): FooterGroupDropResult {
    const deviceIds = Array.isArray(payload?.deviceIds) ? payload.deviceIds.filter(Boolean).map(String) : [];
    const result: FooterGroupDropResult = { requested: deviceIds.length, added: 0, limitReached: false, mixed: false };
    if (!this.store || !deviceIds.length) return result;

    // Unit type of the group: what the store holds for its devices, else the payload's domain.
    const known = deviceIds
      .map((id) => (this.idStore?.entities?.get(id) as { icon?: string } | undefined)?.icon)
      .find(Boolean);
    const incoming = known || payload.domain || null;
    const current = this.getSelectionCount() > 0 ? this.currentUnitType : null;
    if (current && incoming && incoming !== current) {
      result.mixed = true;
      this.params.onMixedTypes?.([current, incoming]);
      showMixedUnitsAlert();
      return result;
    }

    const onLimit = () => {
      result.limitReached = true;
    };
    this.store.on('selection:limit-reached', onLimit);
    try {
      for (const id of deviceIds) {
        if (result.limitReached) break;
        if (this.addEntityById(id)) result.added++;
      }
    } finally {
      this.store?.off('selection:limit-reached', onLimit);
    }
    this.log.log(
      `Group drop '${payload.group}': requested ${result.requested}, added ${result.added}` +
        (result.limitReached ? ' (limit reached)' : '')
    );
    return result;
  }

  /** Re-renders chips and totals with the current settings. */
  refresh(): void {
    this.handleSelectionChange();
  }

  /**
   * Add an entity by ID with optional JSON data from drag-drop
   * Parses the entity JSON and registers it before adding to selection
   */
  addEntityByIdWithData(entityId: string, entityJson?: string): boolean {
    if (!this.store) {
      this.log.error('Store not initialized');
      return false;
    }

    // If we have entity JSON data, parse and use it
    if (entityJson) {
      try {
        const entityData = JSON.parse(entityJson);
        if (entityData && typeof entityData === 'object') {
          // Normalize entity to SelectedEntity format
          const detectedUnit = entityData.unit || this.detectUnitFromEntity(entityData);
          const entity: SelectedEntity = {
            id: entityData.entityId || entityData.id || entityId,
            name: entityData.labelOrName || entityData.name || entityData.label || 'Device',
            lastValue: entityData.val ?? entityData.lastValue ?? entityData.value ?? 0,
            unit: detectedUnit,
            icon: this.detectIconFromUnit(detectedUnit),
            customerName: entityData.customerName || entityData.ownerName || entityData.centralName || '',
            ingestionId: entityData.ingestionId || entityData.id || entityId,
            meta: (entityData.meta as Record<string, unknown> | undefined) ?? null,
            alarm: (entityData.alarm as Record<string, unknown> | undefined)
              ?? ((entityData as Record<string, unknown>).severity ? entityData : null),
          };

          this.log.log('Adding entity from drop data:', entity.id, entity.name);
          // An id-keyed store already knows a card's entity: select it as it was registered.
          if (this.idStore?.entities?.has?.(entity.id)) return this.addEntityById(entity.id);
          return this.addToStore(entity);
        }
      } catch (parseError) {
        this.log.warn('Failed to parse dropped entity JSON:', parseError);
      }
    }

    // Fallback to ID-only add (won't work properly but logs a warning)
    return this.addEntityById(entityId);
  }

  /**
   * Detect unit from entity data based on domain or device type
   */
  private detectUnitFromEntity(entityData: Record<string, unknown>): string {
    const domain = entityData.domain as string;
    if (domain === 'alarms' || entityData.type === 'alarm' || entityData.icon === 'alarms') return 'alarms';
    if (domain === 'energy') return 'kWh';
    if (domain === 'water') return 'm³';
    if (domain === 'temperature') return '°C';

    // Try to detect from deviceType
    const deviceType = (entityData.deviceType as string) || '';
    if (deviceType.includes('HIDROMETRO') || deviceType.includes('WATER')) return 'm³';
    if (deviceType.includes('TERMOSTATO') || deviceType.includes('TEMP')) return '°C';

    return 'kWh'; // Default to energy
  }

  /**
   * Detect icon (UnitType) from unit string
   */
  private detectIconFromUnit(unit: string): UnitType {
    if (unit === 'alarms') return 'alarms';
    if (unit === 'm³' || unit === 'L' || unit.toLowerCase().includes('water')) return 'water';
    if (unit === '°C' || unit.toLowerCase().includes('temp')) return 'temperature';
    return 'energy';
  }

  /**
   * Add an entity to the selection
   */
  addEntity(entity: SelectedEntity): boolean {
    if (!this.store) {
      this.log.error('Store not initialized');
      return false;
    }

    return this.addToStore(entity);
  }

  /**
   * Remove an entity from the selection
   */
  removeEntity(entityId: string): void {
    if (this.store) {
      this.store.remove(entityId);
    }
  }

  /**
   * Clear all selections
   */
  clearSelection(): void {
    if (this.store) {
      this.store.clear();
    }
    this.currentUnitType = null;
  }

  /**
   * Get all selected entities
   */
  getSelectedEntities(): SelectedEntity[] {
    return this.store?.getSelectedEntities() ?? [];
  }

  /**
   * Get selection count
   */
  getSelectionCount(): number {
    return this.store?.getSelectionCount() ?? 0;
  }

  /**
   * Get current unit type
   */
  getCurrentUnitType(): UnitType | null {
    return this.currentUnitType;
  }

  /**
   * Set date range for comparison modals
   */
  setDateRange(start: string, end: string): void {
    this.dateRange = { start, end };
    this.comparisonHandler.setDateRange(start, end);
  }

  /**
   * Set theme mode (dark/light)
   */
  setThemeMode(mode: 'dark' | 'light'): void {
    this.view.setTheme(mode);
  }

  /**
   * Open the comparison modal
   */
  async openCompareModal(): Promise<void> {
    const entities = this.getSelectedEntities();

    if (entities.length < 2) {
      this.log.warn('Need at least 2 entities for comparison');
      return;
    }

    const unitType = this.currentUnitType;
    if (!unitType) {
      this.log.warn('No unit type detected');
      return;
    }

    this.params.onCompareClick?.(entities, unitType);

    try {
      await this.comparisonHandler.openComparisonModal(entities, unitType);
    } catch (error) {
      this.log.error('Error opening comparison modal:', error);
      this.params.onError?.(error as Error);
    }
  }

  /**
   * Show limit alert
   */
  showLimitAlert(): void {
    showLimitAlert(this.maxSelections);
  }

  /**
   * Show mixed types alert
   */
  showMixedTypesAlert(): void {
    showMixedUnitsAlert();
  }

  /**
   * Hide any visible alert
   */
  hideAlert(): void {
    hideAlert();
  }

  /**
   * Updates the maximum selection limit at runtime. If the footer is using
   * an InternalSelectionStore, the store's limit is updated too; external
   * stores are left untouched (they own their own limit).
   *
   * If the current selection exceeds the new limit, the underlying store
   * will emit `selection:limit-reached` (and may truncate), and the view
   * re-renders via the existing selection:change handler.
   */
  setMaxSelections(n: number): void {
    const v = Math.floor(Number(n));
    if (!Number.isFinite(v) || v < 1) {
      this.log.warn('setMaxSelections: invalid value, ignoring:', n);
      return;
    }
    this.maxSelections = v;
    if (this.store instanceof InternalSelectionStore) {
      this.store.setMaxSelections(v);
    } else {
      this.log.log(
        'setMaxSelections: external store detected — controller limit updated to',
        v,
        'but external store limit is not managed here. Call its own setter if supported.'
      );
    }
  }

  /**
   * Returns the maximum selection limit currently enforced by the controller.
   */
  getMaxSelections(): number {
    return this.maxSelections;
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    // Remove store listeners
    if (this.store) {
      this.store.off('selection:change', this.boundHandleSelectionChange);
      this.store.off('selection:totals', this.boundHandleSelectionChange);
      this.store.off('selection:limit-reached', this.boundHandleLimitReached);
    }

    // Remove window listeners
    window.removeEventListener('myio:dashboard-state', this.boundHandleDashboardState as EventListener);
    window.removeEventListener('myio:measurement-settings-updated', this.boundHandleSelectionChange);

    // Hide any alerts
    hideAlert();

    // Clear state
    this.store = null;
    this.currentUnitType = null;

    this.log.log('Controller destroyed');
  }
}
