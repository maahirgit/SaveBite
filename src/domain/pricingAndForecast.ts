import type {
  CustomerProfile,
  ExpiryAlert,
  ForecastAdvice,
  HistoricalSalesRecord,
  SellVsDonateAction,
  SurplusLot,
} from './types';

const HOURS_MS = 3_600_000;

export function hoursBetween(earlier: Date, later: Date): number {
  return (later.getTime() - earlier.getTime()) / HOURS_MS;
}

/**
 * Estimates historical hourly demand velocity for a vendor + food category,
 * falling back to the vendor's baseline hourly demand when history is sparse.
 */
export function estimateHourlyDemandRate(
  history: readonly HistoricalSalesRecord[],
  fallbackHourlyRate: number,
): number {
  if (history.length === 0) {
    return Math.max(0.5, fallbackHourlyRate);
  }
  const avgRescuedPerShift =
    history.reduce((sum, rec) => sum + rec.rescuedUnits, 0) / history.length;
  // Assume a typical 3-hour closing rescue window per shift.
  return Math.max(0.5, Number((avgRescuedPerShift / 3).toFixed(2)));
}

/**
 * Computes a dynamic discount percentage (20% - 75%) and resulting integer cents price
 * based on time remaining to expiry, remaining stock ratio, and expected demand velocity.
 */
export function computeDynamicPriceCents(params: {
  originalPriceCents: number;
  hoursToExpiry: number;
  remainingUnits: number;
  initialUnits: number;
  hourlyDemandRate: number;
}): { discountedPriceCents: number; discountPercent: number } {
  const { originalPriceCents, hoursToExpiry, remainingUnits, initialUnits, hourlyDemandRate } =
    params;

  const remainingRatio = initialUnits > 0 ? remainingUnits / initialUnits : 1;
  const projectedClearanceRatio =
    remainingUnits > 0
      ? Math.min(1, (Math.max(0.25, hoursToExpiry) * hourlyDemandRate) / remainingUnits)
      : 1;

  let discountPercent = 30;
  if (hoursToExpiry <= 1.5) {
    discountPercent = 65;
  } else if (hoursToExpiry <= 3) {
    discountPercent = 50;
  } else if (hoursToExpiry <= 5) {
    discountPercent = 35;
  } else {
    discountPercent = 25;
  }

  // Deepen markdown when unsold stock is high relative to projected demand.
  if (projectedClearanceRatio < 0.65 && remainingRatio > 0.4) {
    discountPercent += 10;
  }
  discountPercent = Math.min(75, Math.max(20, discountPercent));

  const rawPrice = Math.round((originalPriceCents * (100 - discountPercent)) / 100);
  const discountedPriceCents = Math.max(100, Math.min(originalPriceCents - 10, rawPrice));
  const effectivePercent = Math.round(
    ((originalPriceCents - discountedPriceCents) / originalPriceCents) * 100,
  );

  return { discountedPriceCents, discountPercent: effectivePercent };
}

function formatWindowClock(iso: string): string {
  const d = new Date(iso);
  return d.toISOString().slice(11, 16);
}

/**
 * Produces surplus forecasting, dynamic pricing, production guidance,
 * and a Sell-vs-Donate recommendation for a SurplusLot.
 */
export function evaluateSellVsDonate(
  lot: SurplusLot,
  now: Date,
  hourlyDemandRate: number,
  history: readonly HistoricalSalesRecord[] = [],
): ForecastAdvice {
  const remainingUnits = lot.state.kind === 'Available' ? lot.state.remainingUnits : 0;
  const expiresAt = new Date(lot.pickupWindow.expiresAtIso);
  const hoursToExpiry = Math.max(0, hoursBetween(now, expiresAt));

  const predictedDemandUnits = Math.max(
    0,
    Math.round(hoursToExpiry * hourlyDemandRate * 10) / 10,
  );
  const predictedSurplusUnits = Math.max(0, Math.round(remainingUnits - predictedDemandUnits));

  const pricing = computeDynamicPriceCents({
    originalPriceCents: lot.originalPriceCents,
    hoursToExpiry,
    remainingUnits,
    initialUnits: lot.initialUnits,
    hourlyDemandRate,
  });

  let action: SellVsDonateAction = 'SellAtDiscount';
  let reasoning = `Projected demand (${predictedDemandUnits} units) can absorb the remaining ${remainingUnits} units at ${pricing.discountPercent}% off.`;

  if (lot.state.kind === 'Donated') {
    action = 'DonateToPartner';
    reasoning = `Already routed to partner NGO (${lot.state.ngoName}).`;
  } else if (
    remainingUnits > 0 &&
    (hoursToExpiry <= 1.25 || (hoursToExpiry <= 2.0 && predictedSurplusUnits >= Math.ceil(remainingUnits * 0.6)))
  ) {
    action = 'DonateToPartner';
    reasoning = `Only ${hoursToExpiry.toFixed(1)}h left before expiry with ${remainingUnits} units remaining; projected demand (${predictedDemandUnits}) leaves ~${predictedSurplusUnits} unsold units — donate to avoid spoilage.`;
  } else if (remainingUnits > 0 && (hoursToExpiry <= 2.5 || predictedSurplusUnits >= 2)) {
    action = 'FlashMarkdown';
    reasoning = `Surplus risk of ~${predictedSurplusUnits} units in the next ${hoursToExpiry.toFixed(1)}h; apply a ${pricing.discountPercent}% flash markdown to accelerate clearance.`;
  }

  const avgWasteRatio =
    history.length > 0
      ? history.reduce((sum, r) => sum + r.wastedUnits / Math.max(1, r.preparedUnits), 0) /
        history.length
      : 0.15;

  let productionSuggestion = 'Maintain current prep batch size for this category.';
  if (avgWasteRatio >= 0.18) {
    const cutPct = Math.min(30, Math.round(avgWasteRatio * 100));
    productionSuggestion = `Reduce next prep batch by ~${cutPct}% based on recurring end-of-day surplus.`;
  } else if (avgWasteRatio <= 0.05 && history.length > 0) {
    productionSuggestion = 'Sell-through is >95%; consider +10% buffer during peak evening hours.';
  }

  return {
    lotId: lot.id,
    predictedDemandUnits,
    predictedSurplusUnits,
    recommendedDiscountPercent: pricing.discountPercent,
    recommendedPriceCents: pricing.discountedPriceCents,
    bestSellingWindow: `${formatWindowClock(lot.pickupWindow.startsAtIso)}–${formatWindowClock(lot.pickupWindow.endsAtIso)} UTC`,
    action,
    productionSuggestion,
    reasoning,
  };
}

export function buildExpiryAlert(
  lot: SurplusLot,
  now: Date,
  hourlyDemandRate: number,
): ExpiryAlert | null {
  if (lot.state.kind !== 'Available' || lot.state.remainingUnits <= 0) {
    return null;
  }

  const expiresAt = new Date(lot.pickupWindow.expiresAtIso);
  const hoursRemaining = hoursBetween(now, expiresAt);
  if (hoursRemaining < 0 || hoursRemaining > 3) {
    return null;
  }

  const advice = evaluateSellVsDonate(lot, now, hourlyDemandRate);
  const severity: 'Warning' | 'Urgent' = hoursRemaining <= 1.5 ? 'Urgent' : 'Warning';

  return {
    lotId: lot.id,
    vendorId: lot.vendorId,
    vendorName: lot.vendorName,
    title: lot.title,
    remainingUnits: lot.state.remainingUnits,
    hoursRemaining: Number(hoursRemaining.toFixed(2)),
    severity,
    recommendedAction: advice.action,
    message:
      severity === 'Urgent'
        ? `${lot.title} expires in ${hoursRemaining.toFixed(1)}h with ${lot.state.remainingUnits} units left — ${advice.action}.`
        : `${lot.title} closes in ${hoursRemaining.toFixed(1)}h (${lot.state.remainingUnits} units left).`,
  };
}

export function scorePersonalizedLot(
  lot: SurplusLot,
  customer: CustomerProfile,
  now: Date,
): number {
  if (lot.state.kind !== 'Available') {
    return -1;
  }
  const discountRatio =
    (lot.originalPriceCents - lot.discountedPriceCents) / Math.max(1, lot.originalPriceCents);
  const categoryBoost = customer.preferredCategories.includes(lot.foodCategory) ? 35 : 0;
  const hoursLeft = Math.max(0.1, hoursBetween(now, new Date(lot.pickupWindow.expiresAtIso)));
  const urgencyBoost = hoursLeft <= 3 ? 20 : 5;
  return Math.round(categoryBoost + discountRatio * 50 + urgencyBoost);
}
