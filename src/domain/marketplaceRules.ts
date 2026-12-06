import {
  fail,
  ok,
  type CustomerProfile,
  type DomainResult,
  type FoodCategory,
  type PickupWindow,
  type Reservation,
  type SurplusLot,
  type Vendor,
} from './types';

export const CO2_KG_PER_KG_FOOD_SAVED = 2.5;

export function createPickupWindow(
  startsAtIso: string,
  endsAtIso: string,
  expiresAtIso: string,
): DomainResult<PickupWindow> {
  const startsAt = Date.parse(startsAtIso);
  const endsAt = Date.parse(endsAtIso);
  const expiresAt = Date.parse(expiresAtIso);

  if (Number.isNaN(startsAt) || Number.isNaN(endsAt) || Number.isNaN(expiresAt)) {
    return fail('INVALID_PICKUP_WINDOW', 'Pickup window timestamps must be valid ISO dates.');
  }
  if (startsAt >= endsAt) {
    return fail('INVALID_PICKUP_WINDOW', 'Pickup window start must be strictly before its end.');
  }
  if (endsAt > expiresAt) {
    return fail('INVALID_PICKUP_WINDOW', 'Pickup window must close on or before product expiry.');
  }
  return ok({ startsAtIso, endsAtIso, expiresAtIso });
}

export interface CreateSurplusLotInput {
  readonly id: string;
  readonly vendor: Vendor;
  readonly title: string;
  readonly description: string;
  readonly foodCategory: FoodCategory;
  readonly weightKgPerUnit: number;
  readonly originalPriceCents: number;
  readonly discountedPriceCents: number;
  readonly initialUnits: number;
  readonly pickupWindow: PickupWindow;
  readonly createdAtIso: string;
}

/**
 * Rule 1: Valid Pickup & Expiry Window + Discounted Price Bounds (10% - 85% off).
 */
export function createSurplusLot(input: CreateSurplusLotInput): DomainResult<SurplusLot> {
  if (!Number.isInteger(input.initialUnits) || input.initialUnits <= 0) {
    return fail('INVALID_QUANTITY', 'Initial units must be a positive integer.');
  }
  if (
    !Number.isInteger(input.originalPriceCents) ||
    !Number.isInteger(input.discountedPriceCents) ||
    input.originalPriceCents <= 0 ||
    input.discountedPriceCents <= 0
  ) {
    return fail('INVALID_PRICE', 'Prices must be positive integer cents.');
  }

  const discountRatio =
    (input.originalPriceCents - input.discountedPriceCents) / input.originalPriceCents;
  if (discountRatio < 0.1 || discountRatio > 0.85) {
    return fail(
      'INVALID_PRICE',
      'Discounted price must be between 10% and 85% off the original price.',
    );
  }

  const windowCheck = createPickupWindow(
    input.pickupWindow.startsAtIso,
    input.pickupWindow.endsAtIso,
    input.pickupWindow.expiresAtIso,
  );
  if (!windowCheck.ok) {
    return windowCheck;
  }

  return ok({
    id: input.id,
    vendorId: input.vendor.id,
    vendorName: input.vendor.name,
    vendorCategory: input.vendor.category,
    title: input.title.trim(),
    description: input.description.trim(),
    foodCategory: input.foodCategory,
    neighborhood: input.vendor.neighborhood,
    weightKgPerUnit: Math.max(0.1, Number(input.weightKgPerUnit.toFixed(2))),
    originalPriceCents: input.originalPriceCents,
    discountedPriceCents: input.discountedPriceCents,
    initialUnits: input.initialUnits,
    pickupWindow: windowCheck.value,
    state: { kind: 'Available', remainingUnits: input.initialUnits },
    createdAtIso: input.createdAtIso,
  });
}

/**
 * Transitions an Available lot to Expired if current time has passed expiresAtIso.
 */
export function syncLotExpiry(lot: SurplusLot, now: Date): SurplusLot {
  if (lot.state.kind !== 'Available') {
    return lot;
  }
  if (now.getTime() >= Date.parse(lot.pickupWindow.expiresAtIso)) {
    return {
      ...lot,
      state: { kind: 'Expired', expiredAtIso: now.toISOString() },
    };
  }
  return lot;
}

/**
 * Rule 2: Atomic Quantity & State Transition on Reservation.
 */
export function reserveFromLot(params: {
  lot: SurplusLot;
  customer: CustomerProfile;
  units: number;
  reservationId: string;
  pickupCode: string;
  now: Date;
}): DomainResult<{ updatedLot: SurplusLot; reservation: Reservation }> {
  const { units, reservationId, pickupCode, now, customer } = params;
  const lot = syncLotExpiry(params.lot, now);

  if (!Number.isInteger(units) || units <= 0) {
    return fail('INVALID_QUANTITY', 'Reservation units must be a positive integer.');
  }
  if (lot.state.kind !== 'Available') {
    return fail(
      'LOT_NOT_AVAILABLE',
      `Lot cannot be reserved because its current state is ${lot.state.kind}.`,
    );
  }
  if (units > lot.state.remainingUnits) {
    return fail(
      'INSUFFICIENT_UNITS',
      `Requested ${units} units, but only ${lot.state.remainingUnits} remain.`,
    );
  }

  const nextRemaining = lot.state.remainingUnits - units;
  const updatedLot: SurplusLot = {
    ...lot,
    state:
      nextRemaining === 0
        ? { kind: 'SoldOut' }
        : { kind: 'Available', remainingUnits: nextRemaining },
  };

  const totalPaidCents = lot.discountedPriceCents * units;
  const savedCents = (lot.originalPriceCents - lot.discountedPriceCents) * units;
  const qrPayload = JSON.stringify({
    app: 'SaveBite',
    reservationId,
    lotId: lot.id,
    vendorId: lot.vendorId,
    pickupCode,
    units,
  });

  const reservation: Reservation = {
    id: reservationId,
    lotId: lot.id,
    lotTitle: lot.title,
    vendorId: lot.vendorId,
    vendorName: lot.vendorName,
    customerId: customer.id,
    customerName: customer.name,
    units,
    unitPriceCents: lot.discountedPriceCents,
    totalPaidCents,
    savedCents,
    qrPayload,
    state: { kind: 'PendingPickup', pickupCode },
    createdAtIso: now.toISOString(),
  };

  return ok({ updatedLot, reservation });
}

/**
 * Rule 4: Single-Use QR Pickup Pass Verification & Loyalty Award.
 */
export function verifyPickupReservation(params: {
  reservation: Reservation;
  lot: SurplusLot;
  customer: CustomerProfile;
  now: Date;
}): DomainResult<{ updatedReservation: Reservation; updatedCustomer: CustomerProfile; awardedPoints: number }> {
  const { reservation, lot, customer, now } = params;
  if (reservation.state.kind !== 'PendingPickup') {
    return fail(
      'RESERVATION_NOT_PENDING',
      `Pickup pass already ${reservation.state.kind} and cannot be verified again.`,
    );
  }

  const nowIso = now.toISOString();
  const dollarsSaved = Math.floor(reservation.savedCents / 100);
  const awardedPoints = dollarsSaved * 10 + 25 * reservation.units;
  const savedKg = Number((lot.weightKgPerUnit * reservation.units).toFixed(2));
  const co2Kg = Number((savedKg * CO2_KG_PER_KG_FOOD_SAVED).toFixed(2));

  const updatedReservation: Reservation = {
    ...reservation,
    state: {
      kind: 'Collected',
      collectedAtIso: nowIso,
      pickupCode: reservation.state.pickupCode,
    },
  };

  const updatedCustomer: CustomerProfile = {
    ...customer,
    pointsBalance: customer.pointsBalance + awardedPoints,
    mealsRescued: customer.mealsRescued + reservation.units,
    co2SavedKg: Number((customer.co2SavedKg + co2Kg).toFixed(2)),
    ledger: [
      {
        id: `lty_${reservation.id}`,
        reason: `Rescued ${reservation.units}x ${reservation.lotTitle}`,
        pointsDelta: awardedPoints,
        createdAtIso: nowIso,
      },
      ...customer.ledger,
    ],
  };

  return ok({ updatedReservation, updatedCustomer, awardedPoints });
}

/**
 * Rule 5: Cancellation Restores Stock & Reopens Lot before pickup window closes.
 */
export function cancelReservationAndRestoreLot(params: {
  reservation: Reservation;
  lot: SurplusLot;
  now: Date;
}): DomainResult<{ updatedReservation: Reservation; updatedLot: SurplusLot }> {
  const { reservation, lot, now } = params;
  if (reservation.state.kind !== 'PendingPickup') {
    return fail(
      'RESERVATION_NOT_PENDING',
      `Only PendingPickup reservations can be cancelled (current: ${reservation.state.kind}).`,
    );
  }
  if (now.getTime() > Date.parse(lot.pickupWindow.endsAtIso)) {
    return fail(
      'CANCELLATION_WINDOW_CLOSED',
      'Cannot cancel after the pickup window has closed.',
    );
  }

  const syncedLot = syncLotExpiry(lot, now);
  let updatedLot = syncedLot;
  if (syncedLot.state.kind === 'Available') {
    updatedLot = {
      ...syncedLot,
      state: {
        kind: 'Available',
        remainingUnits: syncedLot.state.remainingUnits + reservation.units,
      },
    };
  } else if (
    syncedLot.state.kind === 'SoldOut' &&
    now.getTime() < Date.parse(syncedLot.pickupWindow.expiresAtIso)
  ) {
    updatedLot = {
      ...syncedLot,
      state: {
        kind: 'Available',
        remainingUnits: reservation.units,
      },
    };
  }

  const updatedReservation: Reservation = {
    ...reservation,
    state: { kind: 'Cancelled', cancelledAtIso: now.toISOString() },
  };

  return ok({ updatedReservation, updatedLot });
}

export function donateLotToPartner(params: {
  lot: SurplusLot;
  ngoName: string;
  now: Date;
}): DomainResult<SurplusLot> {
  const synced = syncLotExpiry(params.lot, params.now);
  if (synced.state.kind !== 'Available') {
    return fail(
      'ALREADY_DONATED_OR_SOLD',
      `Only Available lots can be donated (current: ${synced.state.kind}).`,
    );
  }
  return ok({
    ...synced,
    state: {
      kind: 'Donated',
      ngoName: params.ngoName.trim() || 'Community Food Bank',
      donatedAtIso: params.now.toISOString(),
    },
  });
}
