import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getStoreClosedMessage,
  getStoreStatusLabel,
  isStoreAcceptingOrders,
  normalizeStoreOperatingStatus,
} from '../shared/storeStatusUtils.ts';

describe('storeStatusUtils', () => {
  it('treats missing/null status as open before data loads', () => {
    assert.equal(isStoreAcceptingOrders(null), true);
    assert.equal(isStoreAcceptingOrders(undefined), true);
  });

  it('returns false when canPlaceOrder, isOpen, or isAcceptingOrders is false', () => {
    assert.equal(isStoreAcceptingOrders({ canPlaceOrder: false }), false);
    assert.equal(isStoreAcceptingOrders({ isOpen: false }), false);
    assert.equal(isStoreAcceptingOrders({ isAcceptingOrders: false }), false);
    assert.equal(isStoreAcceptingOrders({ CanPlaceOrder: false }), false);
    assert.equal(isStoreAcceptingOrders({ IsOpen: false }), false);
  });

  it('returns false for CLOSED, PAUSED, and WALLET_EXHAUSTED statuses', () => {
    assert.equal(isStoreAcceptingOrders({ status: 'CLOSED', isOpen: true }), false);
    assert.equal(isStoreAcceptingOrders({ status: 'PAUSED' }), false);
    assert.equal(isStoreAcceptingOrders({ currentOperatingStatus: 'WALLET_EXHAUSTED' }), false);
  });

  it('normalizes PascalCase SignalR payloads and overrides stale open prev state', () => {
    const prev = { restaurantId: 12, isOpen: true, canPlaceOrder: true, status: 'OPEN' };
    const next = normalizeStoreOperatingStatus(
      { RestaurantId: 12, IsOpen: false, CanPlaceOrder: false, Status: 'CLOSED', StatusMessage: 'Closed by owner' },
      prev
    );
    assert.equal(next?.restaurantId, 12);
    assert.equal(next?.isOpen, false);
    assert.equal(next?.canPlaceOrder, false);
    assert.equal(next?.isAcceptingOrders, false);
    assert.equal(next?.status, 'CLOSED');
    assert.equal(next?.statusMessage, 'Closed by owner');
    assert.equal(isStoreAcceptingOrders(next), false);
    assert.equal(getStoreStatusLabel(next, true), 'Closed');
    assert.equal(getStoreClosedMessage(next), 'Closed by owner');
  });

  it('handles PAUSED payloads and clears pause minutes once reopened', () => {
    const paused = normalizeStoreOperatingStatus({
      restaurantId: 5,
      status: 'PAUSED',
      remainingPauseMinutes: 15,
    });
    assert.equal(isStoreAcceptingOrders(paused), false);
    assert.equal(getStoreStatusLabel(paused), 'Paused');
    assert.match(getStoreClosedMessage(paused), /15m left/);

    const reopened = normalizeStoreOperatingStatus(
      { restaurantId: 5, status: 'OPEN', isOpen: true, canPlaceOrder: true },
      paused
    );
    assert.equal(isStoreAcceptingOrders(reopened), true);
    assert.equal(getStoreStatusLabel(reopened), 'Open Now');
  });

  it('normalizes string status responses', () => {
    const closed = normalizeStoreOperatingStatus('CLOSED');
    assert.equal(isStoreAcceptingOrders(closed), false);
    const open = normalizeStoreOperatingStatus('OPEN');
    assert.equal(isStoreAcceptingOrders(open), true);
  });
});
