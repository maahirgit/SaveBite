import {
  CO2_KG_PER_KG_FOOD_SAVED,
  cancelReservationAndRestoreLot,
  createSurplusLot,
  donateLotToPartner,
  reserveFromLot,
  syncLotExpiry,
  verifyPickupReservation,
} from '../domain/marketplaceRules';
import type { Clock, MarketplaceStore } from '../domain/ports';
import {
  buildExpiryAlert,
  estimateHourlyDemandRate,
  evaluateSellVsDonate,
  scorePersonalizedLot,
} from '../domain/pricingAndForecast';
import {
  fail,
  ok,
  type CustomerProfile,
  type DomainResult,
  type ExpiryAlert,
  type FoodCategory,
  type ForecastAdvice,
  type PickupWindow,
  type PlatformMetrics,
  type Reservation,
  type SurplusLot,
  type Vendor,
} from '../domain/types';

export interface MarketplaceSnapshot {
  readonly serverTimeIso: string;
  readonly vendors: readonly Vendor[];
  readonly lots: ReadonlyArray<
    SurplusLot & {
      readonly forecast: ForecastAdvice;
      readonly personalScore: number;
    }
  >;
  readonly reservations: readonly Reservation[];
  readonly customer: CustomerProfile;
  readonly alerts: readonly ExpiryAlert[];
  readonly metrics: PlatformMetrics;
}

export class MarketplaceOperations {
  constructor(
    private readonly store: MarketplaceStore,
    private readonly clock: Clock,
  ) {}

  getSnapshot(customerId = 'cust_maya'): MarketplaceSnapshot {
    const now = this.clock.now();
    const vendors = this.store.listVendors();
    const vendorMap = new Map(vendors.map(v => [v.id, v]));
    const customer =
      this.store.getCustomer(customerId) ??
      ({
        id: customerId,
        name: 'Maya Patel',
        preferredCategories: ['Pastries', 'Meals'],
        maxDistanceKm: 5,
        pointsBalance: 0,
        mealsRescued: 0,
        co2SavedKg: 0,
        ledger: [],
      } satisfies CustomerProfile);

    const rawLots = this.store.listLots();
    const syncedLots = rawLots.map(lot => {
      const synced = syncLotExpiry(lot, now);
      if (synced.state.kind !== lot.state.kind) {
        this.store.saveLot(synced);
      }
      return synced;
    });

    const alerts: ExpiryAlert[] = [];
    const enrichedLots = syncedLots.map(lot => {
      const vendor = vendorMap.get(lot.vendorId);
      const history = this.store
        .listSalesHistory(lot.vendorId)
        .filter(h => h.foodCategory === lot.foodCategory);
      const rate = estimateHourlyDemandRate(history, vendor?.avgHourlyDemand ?? 2);
      const forecast = evaluateSellVsDonate(lot, now, rate, history);
      const alert = buildExpiryAlert(lot, now, rate);
      if (alert) {
        alerts.push(alert);
      }
      const personalScore = scorePersonalizedLot(lot, customer, now);
      return { ...lot, forecast, personalScore };
    });

    enrichedLots.sort((a, b) => b.personalScore - a.personalScore);

    const reservations = this.store.listReservations();
    const lotMap = new Map(syncedLots.map(l => [l.id, l]));

    let totalRevenueRecoveredCents = 0;
    let totalFoodSavedKg = 0;
    let totalMealsRescued = 0;
    for (const res of reservations) {
      if (res.state.kind === 'Collected' || res.state.kind === 'PendingPickup') {
        totalRevenueRecoveredCents += res.totalPaidCents;
        totalMealsRescued += res.units;
        const lot = lotMap.get(res.lotId);
        totalFoodSavedKg += (lot?.weightKgPerUnit ?? 0.6) * res.units;
      }
    }

    let totalDonatedUnits = 0;
    let activeAvailableLots = 0;
    for (const lot of syncedLots) {
      if (lot.state.kind === 'Available') {
        activeAvailableLots += 1;
      } else if (lot.state.kind === 'Donated') {
        totalDonatedUnits += lot.initialUnits;
        totalFoodSavedKg += lot.weightKgPerUnit * lot.initialUnits;
      }
    }

    const metrics: PlatformMetrics = {
      totalRevenueRecoveredCents,
      totalFoodSavedKg: Number(totalFoodSavedKg.toFixed(1)),
      totalMealsRescued,
      totalDonatedUnits,
      activeAvailableLots,
      co2AvoidedKg: Number((totalFoodSavedKg * CO2_KG_PER_KG_FOOD_SAVED).toFixed(1)),
    };

    return {
      serverTimeIso: now.toISOString(),
      vendors,
      lots: enrichedLots,
      reservations,
      customer,
      alerts,
      metrics,
    };
  }

  publishLot(input: {
    vendorId: string;
    title: string;
    description: string;
    foodCategory: FoodCategory;
    weightKgPerUnit: number;
    originalPriceCents: number;
    discountedPriceCents: number;
    initialUnits: number;
    pickupWindow: PickupWindow;
  }): DomainResult<SurplusLot> {
    const vendor = this.store.getVendor(input.vendorId);
    if (!vendor) {
      return fail('LOT_NOT_AVAILABLE', `Unknown vendor ${input.vendorId}.`);
    }
    const now = this.clock.now();
    const id = `lot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const result = createSurplusLot({
      id,
      vendor,
      title: input.title,
      description: input.description,
      foodCategory: input.foodCategory,
      weightKgPerUnit: input.weightKgPerUnit,
      originalPriceCents: input.originalPriceCents,
      discountedPriceCents: input.discountedPriceCents,
      initialUnits: input.initialUnits,
      pickupWindow: input.pickupWindow,
      createdAtIso: now.toISOString(),
    });
    if (result.ok) {
      this.store.saveLot(result.value);
    }
    return result;
  }

  applyRecommendedPrice(lotId: string): DomainResult<SurplusLot> {
    const lot = this.store.getLot(lotId);
    if (!lot) {
      return fail('LOT_NOT_AVAILABLE', 'Surplus lot not found.');
    }
    if (lot.state.kind !== 'Available') {
      return fail('LOT_NOT_AVAILABLE', 'Only Available lots can be repriced.');
    }
    const vendor = this.store.getVendor(lot.vendorId);
    const history = this.store
      .listSalesHistory(lot.vendorId)
      .filter(h => h.foodCategory === lot.foodCategory);
    const rate = estimateHourlyDemandRate(history, vendor?.avgHourlyDemand ?? 2);
    const advice = evaluateSellVsDonate(lot, this.clock.now(), rate, history);
    const updated: SurplusLot = {
      ...lot,
      discountedPriceCents: advice.recommendedPriceCents,
    };
    this.store.saveLot(updated);
    return ok(updated);
  }

  reserveLot(input: {
    lotId: string;
    customerId: string;
    units: number;
  }): DomainResult<Reservation> {
    const lot = this.store.getLot(input.lotId);
    if (!lot) {
      return fail('LOT_NOT_AVAILABLE', 'Surplus lot not found.');
    }
    const customer = this.store.getCustomer(input.customerId);
    if (!customer) {
      return fail('LOT_NOT_AVAILABLE', 'Customer profile not found.');
    }

    const reservationId = `res_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const pickupCode = `CT-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const result = reserveFromLot({
      lot,
      customer,
      units: input.units,
      reservationId,
      pickupCode,
      now: this.clock.now(),
    });

    if (!result.ok) {
      return result;
    }

    this.store.saveLot(result.value.updatedLot);
    this.store.saveReservation(result.value.reservation);
    return ok(result.value.reservation);
  }

  verifyPickupByCode(pickupCode: string): DomainResult<{
    reservation: Reservation;
    awardedPoints: number;
  }> {
    const reservation = this.store.getReservationByPickupCode(pickupCode.trim().toUpperCase());
    if (!reservation) {
      return fail('RESERVATION_NOT_PENDING', `No reservation found for code ${pickupCode}.`);
    }
    const lot = this.store.getLot(reservation.lotId);
    const customer = this.store.getCustomer(reservation.customerId);
    if (!lot || !customer) {
      return fail('LOT_NOT_AVAILABLE', 'Associated lot or customer missing.');
    }

    const result = verifyPickupReservation({
      reservation,
      lot,
      customer,
      now: this.clock.now(),
    });
    if (!result.ok) {
      return result;
    }

    this.store.saveReservation(result.value.updatedReservation);
    this.store.saveCustomer(result.value.updatedCustomer);
    return ok({
      reservation: result.value.updatedReservation,
      awardedPoints: result.value.awardedPoints,
    });
  }

  cancelReservation(reservationId: string): DomainResult<Reservation> {
    const reservation = this.store.getReservation(reservationId);
    if (!reservation) {
      return fail('RESERVATION_NOT_PENDING', 'Reservation not found.');
    }
    const lot = this.store.getLot(reservation.lotId);
    if (!lot) {
      return fail('LOT_NOT_AVAILABLE', 'Associated lot not found.');
    }
    const result = cancelReservationAndRestoreLot({
      reservation,
      lot,
      now: this.clock.now(),
    });
    if (!result.ok) {
      return result;
    }
    this.store.saveLot(result.value.updatedLot);
    this.store.saveReservation(result.value.updatedReservation);
    return ok(result.value.updatedReservation);
  }

  donateLot(lotId: string, ngoName: string): DomainResult<SurplusLot> {
    const lot = this.store.getLot(lotId);
    if (!lot) {
      return fail('LOT_NOT_AVAILABLE', 'Surplus lot not found.');
    }
    const result = donateLotToPartner({ lot, ngoName, now: this.clock.now() });
    if (result.ok) {
      this.store.saveLot(result.value);
    }
    return result;
  }
}
