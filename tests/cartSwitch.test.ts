import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getCartRestaurantId,
  resolveCartRestaurantSwitch,
  checkCartStoreConflict,
  calculateCartPricingSummary,
} from '../shared/cartUtils.ts';

describe('getCartRestaurantId', () => {
  it('returns null for null/undefined/empty carts', () => {
    assert.equal(getCartRestaurantId(null), null);
    assert.equal(getCartRestaurantId(undefined), null);
    assert.equal(getCartRestaurantId({}), null);
    assert.equal(getCartRestaurantId({ restaurantId: null, items: [] }), null);
    assert.equal(getCartRestaurantId({ restaurantId: 0, items: [] }), null);
  });

  it('prefers direct cart.restaurantId when valid', () => {
    assert.equal(
      getCartRestaurantId({
        restaurantId: 12,
        items: [{ itemId: 101, restaurantId: 99 }],
      }),
      12
    );
  });

  it('falls back to first item with positive restaurantId for legacy carts', () => {
    assert.equal(
      getCartRestaurantId({
        restaurantId: null,
        items: [
          { itemId: 1, restaurantId: 0 },
          { itemId: 2, restaurantId: 7, restaurantName: 'Spice Garden' },
        ],
      }),
      7
    );
  });
});

describe('resolveCartRestaurantSwitch', () => {
  it('preserves cart when switching/re-scanning the same restaurant with items', () => {
    const cartA = {
      restaurantId: 1,
      restaurantName: 'Restaurant A',
      items: [
        { itemId: 10, restaurantId: 1, restaurantName: 'Restaurant A', quantity: 2, price: 200 },
        { itemId: 11, restaurantId: 1, restaurantName: 'Restaurant A', quantity: 1, price: 150 },
      ],
      gstNumber: '23ABCDE1234F1Z5',
      discountAmount: 50,
      deliveryFee: 30,
      totalAmount: 530,
    };

    const result = resolveCartRestaurantSwitch(cartA, 1);
    assert.equal(result.shouldReset, false);
    assert.equal(result.existingRestaurantId, 1);
    assert.equal(result.targetRestaurantId, 1);
  });

  it('resets cart when switching from Restaurant A to Restaurant B with items', () => {
    const cartA = {
      restaurantId: 1,
      restaurantName: 'Restaurant A',
      items: [
        { itemId: 10, restaurantId: 1, restaurantName: 'Restaurant A', quantity: 2, price: 250 },
      ],
      gstNumber: '23ABCDE1234F1Z5',
      discountAmount: 40,
      deliveryFee: 25,
      platformFee: 5,
      totalAmount: 515,
    };

    const result = resolveCartRestaurantSwitch(cartA, 2);
    assert.equal(result.shouldReset, true);
    assert.equal(result.existingRestaurantId, 1);
    assert.equal(result.existingRestaurantName, 'Restaurant A');
    assert.equal(result.targetRestaurantId, 2);
  });

  it('resets empty cart when stale Restaurant A metadata remains (GST, discount, deliveryFee, platformFee)', () => {
    const staleEmptyCart = {
      restaurantId: 1,
      restaurantName: 'Restaurant A',
      items: [],
      gstNumber: '23ABCDE1234F1Z5',
      discountAmount: 25,
      deliveryFee: 30,
      platformFee: 10,
      totalAmount: 40,
    };

    const result = resolveCartRestaurantSwitch(staleEmptyCart, 2);
    assert.equal(result.shouldReset, true);
    assert.equal(result.existingRestaurantId, 1);
    assert.equal(result.existingRestaurantName, 'Restaurant A');
    assert.equal(result.targetRestaurantId, 2);
  });

  it('resets legacy cart missing top-level restaurantId when items belong to another restaurant', () => {
    const legacyCart = {
      restaurantId: null,
      items: [
        { itemId: 50, restaurantId: 3, restaurantName: 'Legacy Cafe', quantity: 1, price: 180 },
      ],
    };

    const result = resolveCartRestaurantSwitch(legacyCart, 4);
    assert.equal(result.shouldReset, true);
    assert.equal(result.existingRestaurantId, 3);
    assert.equal(result.existingRestaurantName, 'Legacy Cafe');
    assert.equal(result.targetRestaurantId, 4);
  });

  it('resets legacy empty cart with stale calculated amounts and no restaurantId', () => {
    const legacyEmptyStale = {
      restaurantId: null,
      restaurantName: '',
      items: [],
      gstNumber: '23OLDGST1234F1Z1',
      deliveryFee: 20,
      discountAmount: 0,
      platformFee: 0,
      totalAmount: 20,
    };

    const result = resolveCartRestaurantSwitch(legacyEmptyStale, 5);
    assert.equal(result.shouldReset, true);
    assert.equal(result.existingRestaurantId, null);
    assert.equal(result.targetRestaurantId, 5);
  });

  it('does not reset clean empty cart when binding first restaurant', () => {
    const cleanEmpty = {
      restaurantId: null,
      restaurantName: '',
      items: [],
      gstNumber: null,
      discountAmount: 0,
      deliveryFee: 0,
      platformFee: 0,
      totalAmount: 0,
    };

    const result = resolveCartRestaurantSwitch(cleanEmpty, 2);
    assert.equal(result.shouldReset, false);
    assert.equal(result.existingRestaurantId, null);
    assert.equal(result.targetRestaurantId, 2);
  });

  it('handles invalid or missing targetRestaurantId safely without resetting', () => {
    const cartA = {
      restaurantId: 1,
      restaurantName: 'Restaurant A',
      items: [{ itemId: 1, restaurantId: 1, quantity: 1, price: 100 }],
    };

    assert.equal(resolveCartRestaurantSwitch(cartA, 0).shouldReset, false);
    assert.equal(resolveCartRestaurantSwitch(cartA, null).shouldReset, false);
    assert.equal(resolveCartRestaurantSwitch(cartA, undefined).shouldReset, false);
    assert.equal(resolveCartRestaurantSwitch(cartA, NaN).shouldReset, false);
  });

  it('handles repeated A -> B -> A switching decisions consistently', () => {
    const afterA = {
      restaurantId: 1,
      restaurantName: 'Restaurant A',
      items: [{ itemId: 10, restaurantId: 1, restaurantName: 'Restaurant A', quantity: 1, price: 120 }],
    };
    assert.equal(resolveCartRestaurantSwitch(afterA, 1).shouldReset, false);
    assert.equal(resolveCartRestaurantSwitch(afterA, 2).shouldReset, true);

    const afterResetToB = {
      restaurantId: 2,
      restaurantName: 'Restaurant B',
      items: [],
      gstNumber: null,
      discountAmount: 0,
      deliveryFee: 0,
      platformFee: 0,
      totalAmount: 0,
    };
    assert.equal(resolveCartRestaurantSwitch(afterResetToB, 2).shouldReset, false);
    assert.equal(resolveCartRestaurantSwitch(afterResetToB, 1).shouldReset, true);
  });
});

describe('checkCartStoreConflict compatibility', () => {
  it('detects conflict when cart items belong to a different restaurant', () => {
    const conflict = checkCartStoreConflict(
      [{ itemId: 1, restaurantId: 1, restaurantName: 'Rest A' }],
      2
    );
    assert.equal(conflict.hasConflict, true);
    assert.equal(conflict.existingRestaurantId, 1);
    assert.equal(conflict.existingRestaurantName, 'Rest A');
  });

  it('reports no conflict for same restaurant or empty items', () => {
    assert.equal(
      checkCartStoreConflict([{ itemId: 1, restaurantId: 2 }], 2).hasConflict,
      false
    );
    assert.equal(checkCartStoreConflict([], 2).hasConflict, false);
  });
});

describe('calculateCartPricingSummary after reset', () => {
  it('produces zeroed itemCount, subTotal, taxes, deliveryFee, and grandTotal for empty cart', () => {
    const summary = calculateCartPricingSummary(
      [],
      { restaurantId: 2, gstNumber: '23NEWGST1234F1Z2', deliveryFee: 40 },
      3,
      false,
      0
    );
    assert.equal(summary.itemCount, 0);
    assert.equal(summary.subTotal, 0);
    assert.equal(summary.taxAmount, 0);
    assert.equal(summary.deliveryFee, 0);
    assert.equal(summary.discountAmount, 0);
    assert.equal(summary.grandTotal, 0);
  });
});
