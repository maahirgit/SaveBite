export type VendorCategory =
  | 'Bakery'
  | 'Restaurant'
  | 'Cafe'
  | 'Supermarket'
  | 'CloudKitchen';

export type FoodCategory =
  | 'Pastries'
  | 'Meals'
  | 'Produce'
  | 'Groceries'
  | 'Beverages';

export interface Vendor {
  readonly id: string;
  readonly name: string;
  readonly category: VendorCategory;
  readonly neighborhood: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly avgHourlyDemand: number;
}

export interface PickupWindow {
  readonly startsAtIso: string;
  readonly endsAtIso: string;
  readonly expiresAtIso: string;
}

/**
 * Discriminated union making illegal lot states unrepresentable:
 * remainingUnits exists only while Available; ngoName exists only when Donated.
 */
export type ListingState =
  | { readonly kind: 'Available'; readonly remainingUnits: number }
  | { readonly kind: 'SoldOut' }
  | { readonly kind: 'Donated'; readonly ngoName: string; readonly donatedAtIso: string }
  | { readonly kind: 'Expired'; readonly expiredAtIso: string };

export interface SurplusLot {
  readonly id: string;
  readonly vendorId: string;
  readonly vendorName: string;
  readonly vendorCategory: VendorCategory;
  readonly title: string;
  readonly description: string;
  readonly foodCategory: FoodCategory;
  readonly neighborhood: string;
  readonly weightKgPerUnit: number;
  readonly originalPriceCents: number;
  readonly discountedPriceCents: number;
  readonly initialUnits: number;
  readonly pickupWindow: PickupWindow;
  readonly state: ListingState;
  readonly createdAtIso: string;
}

export type ReservationState =
  | { readonly kind: 'PendingPickup'; readonly pickupCode: string }
  | { readonly kind: 'Collected'; readonly collectedAtIso: string; readonly pickupCode: string }
  | { readonly kind: 'Cancelled'; readonly cancelledAtIso: string }
  | { readonly kind: 'Expired' };

export interface Reservation {
  readonly id: string;
  readonly lotId: string;
  readonly lotTitle: string;
  readonly vendorId: string;
  readonly vendorName: string;
  readonly customerId: string;
  readonly customerName: string;
  readonly units: number;
  readonly unitPriceCents: number;
  readonly totalPaidCents: number;
  readonly savedCents: number;
  readonly qrPayload: string;
  readonly state: ReservationState;
  readonly createdAtIso: string;
}

export interface LoyaltyEntry {
  readonly id: string;
  readonly reason: string;
  readonly pointsDelta: number;
  readonly createdAtIso: string;
}

export interface CustomerProfile {
  readonly id: string;
  readonly name: string;
  readonly preferredCategories: readonly FoodCategory[];
  readonly maxDistanceKm: number;
  readonly pointsBalance: number;
  readonly mealsRescued: number;
  readonly co2SavedKg: number;
  readonly ledger: readonly LoyaltyEntry[];
}

export interface HistoricalSalesRecord {
  readonly id: string;
  readonly vendorId: string;
  readonly foodCategory: FoodCategory;
  readonly dayOfWeek: number;
  readonly preparedUnits: number;
  readonly soldAtFullPriceUnits: number;
  readonly rescuedUnits: number;
  readonly wastedUnits: number;
  readonly recordedAtIso: string;
}

export type SellVsDonateAction =
  | 'SellAtDiscount'
  | 'FlashMarkdown'
  | 'DonateToPartner';

export interface ForecastAdvice {
  readonly lotId: string;
  readonly predictedDemandUnits: number;
  readonly predictedSurplusUnits: number;
  readonly recommendedDiscountPercent: number;
  readonly recommendedPriceCents: number;
  readonly bestSellingWindow: string;
  readonly action: SellVsDonateAction;
  readonly productionSuggestion: string;
  readonly reasoning: string;
}

export interface ExpiryAlert {
  readonly lotId: string;
  readonly vendorId: string;
  readonly vendorName: string;
  readonly title: string;
  readonly remainingUnits: number;
  readonly hoursRemaining: number;
  readonly severity: 'Warning' | 'Urgent';
  readonly recommendedAction: SellVsDonateAction;
  readonly message: string;
}

export interface PlatformMetrics {
  readonly totalRevenueRecoveredCents: number;
  readonly totalFoodSavedKg: number;
  readonly totalMealsRescued: number;
  readonly totalDonatedUnits: number;
  readonly activeAvailableLots: number;
  readonly co2AvoidedKg: number;
}

export type DomainErrorCode =
  | 'INVALID_PICKUP_WINDOW'
  | 'INVALID_PRICE'
  | 'INVALID_QUANTITY'
  | 'LOT_NOT_AVAILABLE'
  | 'INSUFFICIENT_UNITS'
  | 'RESERVATION_NOT_PENDING'
  | 'CANCELLATION_WINDOW_CLOSED'
  | 'ALREADY_DONATED_OR_SOLD';

export interface DomainError {
  readonly code: DomainErrorCode;
  readonly message: string;
}

export type DomainResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: DomainError };

export function ok<T>(value: T): DomainResult<T> {
  return { ok: true, value };
}

export function fail<T>(code: DomainErrorCode, message: string): DomainResult<T> {
  return { ok: false, error: { code, message } };
}
