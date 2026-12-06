import type { MarketplaceStore } from '../../domain/ports';
import type {
  CustomerProfile,
  HistoricalSalesRecord,
  Reservation,
  SurplusLot,
  Vendor,
} from '../../domain/types';

/**
 * Deterministic in-memory test double implementing MarketplaceStore
 * for isolated unit testing without SQLite I/O.
 */
export class InMemoryMarketplaceStore implements MarketplaceStore {
  private vendors = new Map<string, Vendor>();
  private lots = new Map<string, SurplusLot>();
  private reservations = new Map<string, Reservation>();
  private customers = new Map<string, CustomerProfile>();
  private history: HistoricalSalesRecord[] = [];

  listVendors(): Vendor[] {
    return [...this.vendors.values()];
  }

  getVendor(vendorId: string): Vendor | undefined {
    return this.vendors.get(vendorId);
  }

  saveVendor(vendor: Vendor): void {
    this.vendors.set(vendor.id, vendor);
  }

  listLots(): SurplusLot[] {
    return [...this.lots.values()];
  }

  getLot(lotId: string): SurplusLot | undefined {
    return this.lots.get(lotId);
  }

  saveLot(lot: SurplusLot): void {
    this.lots.set(lot.id, lot);
  }

  listReservations(): Reservation[] {
    return [...this.reservations.values()];
  }

  getReservation(reservationId: string): Reservation | undefined {
    return this.reservations.get(reservationId);
  }

  getReservationByPickupCode(pickupCode: string): Reservation | undefined {
    for (const res of this.reservations.values()) {
      if (
        (res.state.kind === 'PendingPickup' || res.state.kind === 'Collected') &&
        res.state.pickupCode.toUpperCase() === pickupCode.toUpperCase()
      ) {
        return res;
      }
    }
    return undefined;
  }

  saveReservation(reservation: Reservation): void {
    this.reservations.set(reservation.id, reservation);
  }

  getCustomer(customerId: string): CustomerProfile | undefined {
    return this.customers.get(customerId);
  }

  saveCustomer(customer: CustomerProfile): void {
    this.customers.set(customer.id, customer);
  }

  listSalesHistory(vendorId?: string): HistoricalSalesRecord[] {
    if (!vendorId) {
      return [...this.history];
    }
    return this.history.filter(h => h.vendorId === vendorId);
  }

  saveSalesRecord(record: HistoricalSalesRecord): void {
    this.history.push(record);
  }
}
