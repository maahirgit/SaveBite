import { describe, expect, it } from 'vitest';
import {
  cancelReservationAndRestoreLot,
  createPickupWindow,
  createSurplusLot,
  donateLotToPartner,
  reserveFromLot,
  verifyPickupReservation,
} from '@/domain/marketplaceRules';
import type { CustomerProfile, Vendor } from '@/domain/types';

const sampleVendor: Vendor = {
  id: 'vnd_test',
  name: 'Morning Loaf Bakery',
  category: 'Bakery',
  neighborhood: 'Navrangpura',
  latitude: 23.03,
  longitude: 72.56,
  avgHourlyDemand: 2,
};

const sampleCustomer: CustomerProfile = {
  id: 'cust_test',
  name: 'Aarav Shah',
  preferredCategories: ['Pastries'],
  maxDistanceKm: 5,
  pointsBalance: 100,
  mealsRescued: 1,
  co2SavedKg: 1.5,
  ledger: [],
};

describe('Rule 1: Valid Pickup Window & Discounted Price Bounds', () => {
  it('rejects a pickup window where end exceeds expiry', () => {
    // Arrange
    const startsAt = '2026-12-06T18:00:00.000Z';
    const endsAt = '2026-12-06T21:30:00.000Z';
    const expiresAt = '2026-12-06T21:00:00.000Z';

    // Act
    const result = createPickupWindow(startsAt, endsAt, expiresAt);

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('INVALID_PICKUP_WINDOW');
    }
  });

  it('rejects a surplus lot with less than 10% discount', () => {
    // Arrange
    const window = createPickupWindow(
      '2026-12-06T18:00:00.000Z',
      '2026-12-06T20:00:00.000Z',
      '2026-12-06T20:30:00.000Z',
    );
    if (!window.ok) throw new Error('Expected valid window');

    // Act
    const result = createSurplusLot({
      id: 'lot_1',
      vendor: sampleVendor,
      title: 'Brioche Pack',
      description: 'Fresh brioche',
      foodCategory: 'Pastries',
      weightKgPerUnit: 0.8,
      originalPriceCents: 1000,
      discountedPriceCents: 950,
      initialUnits: 4,
      pickupWindow: window.value,
      createdAtIso: '2026-12-06T17:30:00.000Z',
    });

    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('INVALID_PRICE');
    }
  });
});

describe('Rule 2 & Rule 5: Reservation Stock Transitions & Cancellation Restore', () => {
  it('decrements remaining units and transitions to SoldOut when last unit is reserved', () => {
    // Arrange
    const window = createPickupWindow(
      '2026-12-06T18:00:00.000Z',
      '2026-12-06T20:00:00.000Z',
      '2026-12-06T21:00:00.000Z',
    );
    if (!window.ok) throw new Error('Expected valid window');

    const lotRes = createSurplusLot({
      id: 'lot_2',
      vendor: sampleVendor,
      title: 'Croissant Duo',
      description: 'Two butter croissants',
      foodCategory: 'Pastries',
      weightKgPerUnit: 0.5,
      originalPriceCents: 1000,
      discountedPriceCents: 500,
      initialUnits: 2,
      pickupWindow: window.value,
      createdAtIso: '2026-12-06T17:30:00.000Z',
    });
    if (!lotRes.ok) throw new Error('Expected valid lot');
    const now = new Date('2026-12-06T18:15:00.000Z');

    // Act
    const reserveRes = reserveFromLot({
      lot: lotRes.value,
      customer: sampleCustomer,
      units: 2,
      reservationId: 'res_1',
      pickupCode: 'CT-1111',
      now,
    });

    // Assert
    expect(reserveRes.ok).toBe(true);
    if (reserveRes.ok) {
      expect(reserveRes.value.updatedLot.state.kind).toBe('SoldOut');
      expect(reserveRes.value.reservation.totalPaidCents).toBe(1000);
      expect(reserveRes.value.reservation.savedCents).toBe(1000);
    }
  });

  it('restores stock and reopens a SoldOut lot when cancelled before pickup closes', () => {
    // Arrange
    const window = createPickupWindow(
      '2026-12-06T18:00:00.000Z',
      '2026-12-06T20:00:00.000Z',
      '2026-12-06T21:00:00.000Z',
    );
    if (!window.ok) throw new Error('Expected valid window');
    const lotRes = createSurplusLot({
      id: 'lot_3',
      vendor: sampleVendor,
      title: 'Bagel Box',
      description: 'Assorted bagels',
      foodCategory: 'Pastries',
      weightKgPerUnit: 0.6,
      originalPriceCents: 1200,
      discountedPriceCents: 600,
      initialUnits: 3,
      pickupWindow: window.value,
      createdAtIso: '2026-12-06T17:30:00.000Z',
    });
    if (!lotRes.ok) throw new Error('Expected valid lot');

    const reserved = reserveFromLot({
      lot: lotRes.value,
      customer: sampleCustomer,
      units: 3,
      reservationId: 'res_2',
      pickupCode: 'CT-2222',
      now: new Date('2026-12-06T18:10:00.000Z'),
    });
    if (!reserved.ok) throw new Error('Expected reservation to succeed');

    // Act
    const cancelled = cancelReservationAndRestoreLot({
      reservation: reserved.value.reservation,
      lot: reserved.value.updatedLot,
      now: new Date('2026-12-06T19:00:00.000Z'),
    });

    // Assert
    expect(cancelled.ok).toBe(true);
    if (cancelled.ok) {
      expect(cancelled.value.updatedReservation.state.kind).toBe('Cancelled');
      expect(cancelled.value.updatedLot.state).toEqual({
        kind: 'Available',
        remainingUnits: 3,
      });
    }
  });
});

describe('Rule 4: Single-Use QR Pickup Pass Verification & Loyalty', () => {
  it('marks PendingPickup as Collected, awards loyalty points, and rejects replay scans', () => {
    // Arrange
    const window = createPickupWindow(
      '2026-12-06T18:00:00.000Z',
      '2026-12-06T20:00:00.000Z',
      '2026-12-06T21:00:00.000Z',
    );
    if (!window.ok) throw new Error('Expected valid window');
    const lotRes = createSurplusLot({
      id: 'lot_4',
      vendor: sampleVendor,
      title: 'Rye Loaf Bundle',
      description: 'Two dark rye loaves',
      foodCategory: 'Pastries',
      weightKgPerUnit: 1.0,
      originalPriceCents: 1500,
      discountedPriceCents: 700,
      initialUnits: 4,
      pickupWindow: window.value,
      createdAtIso: '2026-12-06T17:30:00.000Z',
    });
    if (!lotRes.ok) throw new Error('Expected valid lot');

    const reserved = reserveFromLot({
      lot: lotRes.value,
      customer: sampleCustomer,
      units: 2,
      reservationId: 'res_3',
      pickupCode: 'CT-3333',
      now: new Date('2026-12-06T18:10:00.000Z'),
    });
    if (!reserved.ok) throw new Error('Expected reservation');

    // Act: first scan
    const verified = verifyPickupReservation({
      reservation: reserved.value.reservation,
      lot: reserved.value.updatedLot,
      customer: sampleCustomer,
      now: new Date('2026-12-06T18:45:00.000Z'),
    });

    // Assert first scan succeeds and awards ($16 saved -> 160 + 2*25 = 210 pts)
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;
    expect(verified.value.awardedPoints).toBe(210);
    expect(verified.value.updatedCustomer.pointsBalance).toBe(310);

    // Act: replay scan
    const replay = verifyPickupReservation({
      reservation: verified.value.updatedReservation,
      lot: reserved.value.updatedLot,
      customer: verified.value.updatedCustomer,
      now: new Date('2026-12-06T18:46:00.000Z'),
    });

    // Assert replay fails
    expect(replay.ok).toBe(false);
    if (!replay.ok) {
      expect(replay.error.code).toBe('RESERVATION_NOT_PENDING');
    }
  });

  it('prevents donating a lot that is already SoldOut', () => {
    // Arrange
    const window = createPickupWindow(
      '2026-12-06T18:00:00.000Z',
      '2026-12-06T20:00:00.000Z',
      '2026-12-06T21:00:00.000Z',
    );
    if (!window.ok) throw new Error('Expected valid window');
    const lotRes = createSurplusLot({
      id: 'lot_5',
      vendor: sampleVendor,
      title: 'Muffin Tray',
      description: 'Assorted muffins',
      foodCategory: 'Pastries',
      weightKgPerUnit: 0.7,
      originalPriceCents: 1000,
      discountedPriceCents: 500,
      initialUnits: 1,
      pickupWindow: window.value,
      createdAtIso: '2026-12-06T17:30:00.000Z',
    });
    if (!lotRes.ok) throw new Error('Expected valid lot');
    const reserved = reserveFromLot({
      lot: lotRes.value,
      customer: sampleCustomer,
      units: 1,
      reservationId: 'res_4',
      pickupCode: 'CT-4444',
      now: new Date('2026-12-06T18:05:00.000Z'),
    });
    if (!reserved.ok) throw new Error('Expected reservation');

    // Act
    const donateRes = donateLotToPartner({
      lot: reserved.value.updatedLot,
      ngoName: 'City Pantry',
      now: new Date('2026-12-06T18:30:00.000Z'),
    });

    // Assert
    expect(donateRes.ok).toBe(false);
    if (!donateRes.ok) {
      expect(donateRes.error.code).toBe('ALREADY_DONATED_OR_SOLD');
    }
  });
});
