export interface NormalizedStoreOperatingStatus {
  restaurantId?: number;
  isOpen?: boolean;
  isAcceptingOrders?: boolean;
  canPlaceOrder?: boolean;
  status?: string;
  currentOperatingStatus?: string;
  statusMessage?: string;
  remainingPauseMinutes?: number;
  orderingMode?: string;
  [key: string]: any;
}

const CLOSED_STATUSES = new Set(['CLOSED', 'PAUSED', 'WALLET_EXHAUSTED']);

/**
 * Normalizes operating status payloads across REST (/OperatingStatus, /store/profile)
 * and SignalR (OnStoreOperatingStatusChanged), supporting camelCase and PascalCase keys.
 */
export function normalizeStoreOperatingStatus(
  raw: any,
  prev?: any
): NormalizedStoreOperatingStatus | null {
  if (!raw && !prev) return null;
  if (!raw) return prev;

  if (typeof raw === 'string') {
    const upper = raw.trim().toUpperCase();
    const open = upper === 'OPEN';
    return {
      ...(prev || {}),
      status: upper,
      currentOperatingStatus: upper,
      isOpen: open,
      isAcceptingOrders: open,
      canPlaceOrder: open,
      statusMessage: open ? 'Store is open.' : 'Store is currently closed for ordering.',
    };
  }

  const rawStatus =
    raw.status ??
    raw.Status ??
    raw.currentOperatingStatus ??
    raw.CurrentOperatingStatus ??
    prev?.status ??
    prev?.currentOperatingStatus;
  const normalizedStatus =
    typeof rawStatus === 'string' && rawStatus.trim()
      ? rawStatus.trim().toUpperCase()
      : undefined;

  const rawIsOpen =
    raw.isOpen ?? raw.IsOpen ?? (normalizedStatus ? normalizedStatus === 'OPEN' : undefined);
  const rawCanPlaceOrder =
    raw.canPlaceOrder ??
    raw.CanPlaceOrder ??
    raw.isAcceptingOrders ??
    raw.IsAcceptingOrders ??
    (rawIsOpen !== undefined ? Boolean(rawIsOpen) : undefined) ??
    (normalizedStatus ? normalizedStatus === 'OPEN' : undefined);

  const isClosedByStatus = Boolean(normalizedStatus && CLOSED_STATUSES.has(normalizedStatus));
  const resolvedIsOpen =
    isClosedByStatus
      ? false
      : rawIsOpen !== undefined
      ? Boolean(rawIsOpen)
      : prev?.isOpen;
  const resolvedCanPlaceOrder =
    isClosedByStatus
      ? false
      : rawCanPlaceOrder !== undefined
      ? Boolean(rawCanPlaceOrder)
      : prev?.canPlaceOrder;

  const statusMessage =
    raw.statusMessage ??
    raw.StatusMessage ??
    (resolvedCanPlaceOrder === false ? prev?.statusMessage : undefined);

  const remainingPauseMinutes =
    raw.remainingPauseMinutes ??
    raw.RemainingPauseMinutes ??
    (normalizedStatus === 'PAUSED' ? prev?.remainingPauseMinutes : undefined);

  const restaurantId = Number(raw.restaurantId ?? raw.RestaurantId ?? prev?.restaurantId ?? 0) || undefined;

  return {
    ...(prev || {}),
    ...raw,
    ...(restaurantId ? { restaurantId } : {}),
    ...(normalizedStatus ? { status: normalizedStatus, currentOperatingStatus: normalizedStatus } : {}),
    ...(resolvedIsOpen !== undefined ? { isOpen: resolvedIsOpen } : {}),
    ...(resolvedCanPlaceOrder !== undefined
      ? { canPlaceOrder: resolvedCanPlaceOrder, isAcceptingOrders: resolvedCanPlaceOrder }
      : {}),
    ...(statusMessage !== undefined ? { statusMessage } : {}),
    ...(remainingPauseMinutes !== undefined ? { remainingPauseMinutes } : {}),
  };
}

/**
 * Single source of truth for whether a restaurant is currently open and accepting orders.
 * Returns true when status is still unknown/loading so we never falsely block before data loads.
 */
export function isStoreAcceptingOrders(status: any): boolean {
  if (!status || typeof status !== 'object') return true;

  if (status.canPlaceOrder === false || status.CanPlaceOrder === false) return false;
  if (status.isOpen === false || status.IsOpen === false) return false;
  if (status.isAcceptingOrders === false || status.IsAcceptingOrders === false) return false;

  const rawState = String(
    status.status ?? status.Status ?? status.currentOperatingStatus ?? status.CurrentOperatingStatus ?? ''
  )
    .trim()
    .toUpperCase();
  if (rawState && CLOSED_STATUSES.has(rawState)) return false;

  return true;
}

/**
 * Human-readable label for closed/paused status badges.
 */
export function getStoreStatusLabel(status: any, compact = false): string {
  if (isStoreAcceptingOrders(status)) return compact ? 'Open' : 'Open Now';
  const rawState = String(
    status?.status ?? status?.Status ?? status?.currentOperatingStatus ?? ''
  )
    .trim()
    .toUpperCase();
  if (rawState === 'PAUSED') return 'Paused';
  if (rawState === 'WALLET_EXHAUSTED') return compact ? 'Closed' : 'Temporarily Closed';
  return compact ? 'Closed' : 'Currently Closed';
}

/**
 * Human-readable banner/toast message when ordering is unavailable.
 */
export function getStoreClosedMessage(status: any): string {
  const customMsg = String(status?.statusMessage ?? status?.StatusMessage ?? '').trim();
  if (customMsg) return customMsg;

  const rawState = String(
    status?.status ?? status?.Status ?? status?.currentOperatingStatus ?? ''
  )
    .trim()
    .toUpperCase();
  if (rawState === 'PAUSED') {
    const mins = Number(status?.remainingPauseMinutes ?? status?.RemainingPauseMinutes ?? 0);
    return mins > 0
      ? `Kitchen is temporarily paused (${mins}m left). Please tap refresh to check again.`
      : 'Kitchen is temporarily paused and not accepting new orders right now.';
  }
  return 'This restaurant is currently closed and not accepting orders right now.';
}
