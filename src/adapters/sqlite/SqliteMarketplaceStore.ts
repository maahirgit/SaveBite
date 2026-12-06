import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import type { MarketplaceStore } from '../../domain/ports';
import type {
  CustomerProfile,
  HistoricalSalesRecord,
  Reservation,
  SurplusLot,
  Vendor,
} from '../../domain/types';

interface SqliteStatement {
  run(...params: unknown[]): unknown;
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Array<Record<string, unknown>>;
}

interface SqliteDb {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
}

const require = createRequire(import.meta.url);

/**
 * SQLite persistence adapter implementing the domain MarketplaceStore interface.
 * Uses Node 22 built-in `node:sqlite` with JSON document columns for clean schema evolution.
 */
export class SqliteMarketplaceStore implements MarketplaceStore {
  private readonly db: SqliteDb;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    const { DatabaseSync } = require('node:sqlite') as {
      DatabaseSync: new (filename: string) => SqliteDb;
    };
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS vendors (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS surplus_lots (
        id TEXT PRIMARY KEY,
        vendor_id TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS reservations (
        id TEXT PRIMARY KEY,
        pickup_code TEXT,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sales_history (
        id TEXT PRIMARY KEY,
        vendor_id TEXT NOT NULL,
        payload TEXT NOT NULL
      );
    `);
  }

  listVendors(): Vendor[] {
    const rows = this.db.prepare('SELECT payload FROM vendors').all();
    return rows.map(r => JSON.parse(String(r.payload)) as Vendor);
  }

  getVendor(vendorId: string): Vendor | undefined {
    const row = this.db.prepare('SELECT payload FROM vendors WHERE id = ?').get(vendorId);
    return row ? (JSON.parse(String(row.payload)) as Vendor) : undefined;
  }

  saveVendor(vendor: Vendor): void {
    this.db
      .prepare('INSERT OR REPLACE INTO vendors (id, payload) VALUES (?, ?)')
      .run(vendor.id, JSON.stringify(vendor));
  }

  listLots(): SurplusLot[] {
    const rows = this.db.prepare('SELECT payload FROM surplus_lots').all();
    return rows.map(r => JSON.parse(String(r.payload)) as SurplusLot);
  }

  getLot(lotId: string): SurplusLot | undefined {
    const row = this.db.prepare('SELECT payload FROM surplus_lots WHERE id = ?').get(lotId);
    return row ? (JSON.parse(String(row.payload)) as SurplusLot) : undefined;
  }

  saveLot(lot: SurplusLot): void {
    this.db
      .prepare('INSERT OR REPLACE INTO surplus_lots (id, vendor_id, payload) VALUES (?, ?, ?)')
      .run(lot.id, lot.vendorId, JSON.stringify(lot));
  }

  listReservations(): Reservation[] {
    const rows = this.db.prepare('SELECT payload FROM reservations').all();
    return rows
      .map(r => JSON.parse(String(r.payload)) as Reservation)
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }

  getReservation(reservationId: string): Reservation | undefined {
    const row = this.db
      .prepare('SELECT payload FROM reservations WHERE id = ?')
      .get(reservationId);
    return row ? (JSON.parse(String(row.payload)) as Reservation) : undefined;
  }

  getReservationByPickupCode(pickupCode: string): Reservation | undefined {
    const row = this.db
      .prepare('SELECT payload FROM reservations WHERE UPPER(pickup_code) = UPPER(?)')
      .get(pickupCode);
    return row ? (JSON.parse(String(row.payload)) as Reservation) : undefined;
  }

  saveReservation(reservation: Reservation): void {
    const code =
      reservation.state.kind === 'PendingPickup' || reservation.state.kind === 'Collected'
        ? reservation.state.pickupCode
        : null;
    this.db
      .prepare('INSERT OR REPLACE INTO reservations (id, pickup_code, payload) VALUES (?, ?, ?)')
      .run(reservation.id, code, JSON.stringify(reservation));
  }

  getCustomer(customerId: string): CustomerProfile | undefined {
    const row = this.db
      .prepare('SELECT payload FROM customers WHERE id = ?')
      .get(customerId);
    return row ? (JSON.parse(String(row.payload)) as CustomerProfile) : undefined;
  }

  saveCustomer(customer: CustomerProfile): void {
    this.db
      .prepare('INSERT OR REPLACE INTO customers (id, payload) VALUES (?, ?)')
      .run(customer.id, JSON.stringify(customer));
  }

  listSalesHistory(vendorId?: string): HistoricalSalesRecord[] {
    const rows = vendorId
      ? this.db
          .prepare('SELECT payload FROM sales_history WHERE vendor_id = ?')
          .all(vendorId)
      : this.db.prepare('SELECT payload FROM sales_history').all();
    return rows.map(r => JSON.parse(String(r.payload)) as HistoricalSalesRecord);
  }

  saveSalesRecord(record: HistoricalSalesRecord): void {
    this.db
      .prepare('INSERT OR REPLACE INTO sales_history (id, vendor_id, payload) VALUES (?, ?, ?)')
      .run(record.id, record.vendorId, JSON.stringify(record));
  }
}
