import type {
  CustomerProfile,
  HistoricalSalesRecord,
  Reservation,
  SurplusLot,
  Vendor,
} from './types';

/**
 * Clock abstraction owned by the domain so time-dependent expiry, pricing,
 * and cancellation rules are deterministic under unit tests.
 */
export interface Clock {
  now(): Date;
}

/**
 * Persistence boundary owned by the domain (Dependency Inversion Principle).
 * Production uses SQLite; unit tests swap in an InMemoryMarketplaceStore.
 */
export interface MarketplaceStore {
  listVendors(): Vendor[];
  getVendor(vendorId: string): Vendor | undefined;
  saveVendor(vendor: Vendor): void;

  listLots(): SurplusLot[];
  getLot(lotId: string): SurplusLot | undefined;
  saveLot(lot: SurplusLot): void;

  listReservations(): Reservation[];
  getReservation(reservationId: string): Reservation | undefined;
  getReservationByPickupCode(pickupCode: string): Reservation | undefined;
  saveReservation(reservation: Reservation): void;

  getCustomer(customerId: string): CustomerProfile | undefined;
  saveCustomer(customer: CustomerProfile): void;

  listSalesHistory(vendorId?: string): HistoricalSalesRecord[];
  saveSalesRecord(record: HistoricalSalesRecord): void;
}
