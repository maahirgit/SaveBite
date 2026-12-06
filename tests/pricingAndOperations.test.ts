import { describe, expect, it } from 'vitest';
import { FixedClock } from '@/adapters/memory/FixedClock';
import { InMemoryMarketplaceStore } from '@/adapters/memory/InMemoryMarketplaceStore';
import { seedMarketplaceStore } from '@/adapters/sqlite/seedData';
import { SqliteMarketplaceStore } from '@/adapters/sqlite/SqliteMarketplaceStore';
import { MarketplaceOperations } from '@/application/marketplaceService';
import { buildExpiryAlert, evaluateSellVsDonate } from '@/domain/pricingAndForecast';

describe('Rule 3: Dynamic Pricing, Sell-vs-Donate & Expiry Alerts (with Test Doubles)', () => {
  it('recommends DonateToPartner and emits Urgent expiry alert when < 1.25h remain with high stock', () => {
    // Arrange
    const clock = new FixedClock('2026-12-06T18:00:00.000Z');
    const store = new InMemoryMarketplaceStore();
    seedMarketplaceStore(store, clock.now());

    // Advance clock 10 minutes so lot_sourdough (expires at +70m) has exactly 60m (1.0h) remaining
    clock.advanceMinutes(10);
    const lot = store.getLot('lot_sourdough');
    if (!lot) throw new Error('Expected seeded lot_sourdough');

    // Act
    const advice = evaluateSellVsDonate(lot, clock.now(), 2.0, store.listSalesHistory(lot.vendorId));
    const alert = buildExpiryAlert(lot, clock.now(), 2.0);

    // Assert
    expect(advice.action).toBe('DonateToPartner');
    expect(advice.recommendedDiscountPercent).toBeGreaterThanOrEqual(60);
    expect(alert).not.toBeNull();
    expect(alert?.severity).toBe('Urgent');
  });

  it('completes end-to-end reserve -> QR verify -> loyalty update using InMemoryMarketplaceStore', () => {
    // Arrange
    const clock = new FixedClock('2026-12-06T18:00:00.000Z');
    const store = new InMemoryMarketplaceStore();
    seedMarketplaceStore(store, clock.now());
    const ops = new MarketplaceOperations(store, clock);

    // Act
    const reserved = ops.reserveLot({
      lotId: 'lot_produce_crate',
      customerId: 'cust_maya',
      units: 2,
    });
    expect(reserved.ok).toBe(true);
    if (!reserved.ok || reserved.value.state.kind !== 'PendingPickup') return;

    const verified = ops.verifyPickupByCode(reserved.value.state.pickupCode);
    const snapshot = ops.getSnapshot('cust_maya');

    // Assert
    expect(verified.ok).toBe(true);
    expect(snapshot.customer.mealsRescued).toBe(5); // 3 seeded + 2 newly rescued
    expect(snapshot.metrics.totalRevenueRecoveredCents).toBeGreaterThan(2000);
  });

  it('persists and reloads lots and reservations cleanly via SqliteMarketplaceStore (:memory:)', () => {
    // Arrange
    const clock = new FixedClock('2026-12-06T18:00:00.000Z');
    const sqliteStore = new SqliteMarketplaceStore(':memory:');
    seedMarketplaceStore(sqliteStore, clock.now());
    const ops = new MarketplaceOperations(sqliteStore, clock);

    // Act
    const res = ops.reserveLot({
      lotId: 'lot_espresso_sandwiches',
      customerId: 'cust_maya',
      units: 1,
    });
    const reloaded = sqliteStore.listReservations();

    // Assert
    expect(res.ok).toBe(true);
    expect(reloaded.length).toBe(3); // 2 seeded + 1 new
  });
});
