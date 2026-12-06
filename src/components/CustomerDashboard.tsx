'use client';

import React from 'react';
import { Award, Clock, MapPin, Search, ShoppingBag, Sparkles, XCircle } from 'lucide-react';
import type { MarketplaceSnapshot } from '@/application/marketplaceService';
import type { FoodCategory } from '@/domain/types';
import { LocalTime } from './LocalTime';
import { QrCodeBadge } from './QrCodeBadge';
import { discountPct, formatMoney } from './format';

const CATEGORIES: Array<'All' | FoodCategory> = [
  'All',
  'Pastries',
  'Meals',
  'Produce',
  'Beverages',
  'Groceries',
];

export function CustomerDashboard({
  snapshot,
  busy,
  onReserve,
  onCancel,
}: {
  snapshot: MarketplaceSnapshot;
  busy: boolean;
  onReserve: (lotId: string, units: number) => Promise<void>;
  onCancel: (reservationId: string) => Promise<void>;
}) {
  const [query, setQuery] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState<'All' | FoodCategory>('All');
  const [unitsByLot, setUnitsByLot] = React.useState<Record<string, number>>({});

  const filteredLots = snapshot.lots.filter(lot => {
    if (selectedCategory !== 'All' && lot.foodCategory !== selectedCategory) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        lot.title.toLowerCase().includes(q) ||
        lot.vendorName.toLowerCase().includes(q) ||
        lot.neighborhood.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activePasses = snapshot.reservations.filter(r => r.state.kind === 'PendingPickup');
  const pastPasses = snapshot.reservations.filter(r => r.state.kind !== 'PendingPickup');

  return (
    <div className="space-y-8">
      {/* Customer Loyalty & Personalized Header */}
      <section className="grid gap-4 md:grid-cols-4">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-900 p-5 text-white md:col-span-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-800 px-3 py-1 text-xs font-medium text-emerald-100">
              <Sparkles className="h-3.5 w-3.5" /> Personalized Rescue Feed
            </span>
            <span className="text-xs text-emerald-200">
              Prefers: {snapshot.customer.preferredCategories.join(', ')}
            </span>
          </div>
          <h2 className="mt-3 text-xl font-semibold">Welcome back, {snapshot.customer.name}</h2>
          <p className="mt-1 text-sm text-emerald-100">
            Deals near you are ranked by your food preferences, discount depth, and urgency before closing.
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
            <Award className="h-4 w-4 text-amber-600" /> Loyalty Points
          </div>
          <p className="mt-2 text-3xl font-bold text-zinc-900">{snapshot.customer.pointsBalance}</p>
          <p className="mt-1 text-xs text-zinc-500">10 pts per $1 saved + 25 rescue bonus</p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
            <ShoppingBag className="h-4 w-4 text-emerald-700" /> Personal Impact
          </div>
          <p className="mt-2 text-3xl font-bold text-zinc-900">{snapshot.customer.mealsRescued} meals</p>
          <p className="mt-1 text-xs text-zinc-500">{snapshot.customer.co2SavedKg} kg CO₂ avoided</p>
        </div>
      </section>

      {/* Search & Category Filter */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search bakery, meal pack, neighborhood..."
            className="w-full rounded-xl border border-zinc-200 bg-white py-2.5 pl-9 pr-4 text-sm text-zinc-900 outline-none focus:border-emerald-600"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                selectedCategory === cat
                  ? 'bg-emerald-800 text-white'
                  : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </section>

      {/* Surplus Lots Grid */}
      <section>
        <h3 className="mb-3 text-lg font-semibold text-zinc-900">
          Nearby Surplus Lots ({filteredLots.length})
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          {filteredLots.map(lot => {
            const pct = discountPct(lot.originalPriceCents, lot.discountedPriceCents);
            const isAvailable = lot.state.kind === 'Available';
            const remaining = lot.state.kind === 'Available' ? lot.state.remainingUnits : 0;
            const chosenUnits = unitsByLot[lot.id] ?? 1;

            return (
              <div
                key={lot.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700">
                          {lot.vendorCategory}
                        </span>
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                          -{pct}% OFF
                        </span>
                        {lot.personalScore >= 60 && isAvailable && (
                          <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                            Top Match
                          </span>
                        )}
                      </div>
                      <h4 className="mt-2 text-base font-semibold text-zinc-900">{lot.title}</h4>
                      <p className="text-xs font-medium text-emerald-800">{lot.vendorName}</p>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-zinc-900">
                        {formatMoney(lot.discountedPriceCents)}
                      </div>
                      <div className="text-xs text-zinc-400 line-through">
                        {formatMoney(lot.originalPriceCents)}
                      </div>
                    </div>
                  </div>

                  <p className="mt-2.5 text-sm text-zinc-600">{lot.description}</p>

                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {lot.neighborhood}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> Pickup <LocalTime iso={lot.pickupWindow.startsAtIso} /> –{' '}
                      <LocalTime iso={lot.pickupWindow.endsAtIso} />
                    </span>
                    <span>{lot.weightKgPerUnit} kg / unit</span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3.5">
                  {isAvailable ? (
                    <>
                      <span className="text-xs font-semibold text-emerald-700">
                        {remaining} units left
                      </span>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Quantity for ${lot.title}`}
                          value={chosenUnits}
                          onChange={e =>
                            setUnitsByLot(prev => ({ ...prev, [lot.id]: Number(e.target.value) }))
                          }
                          className="rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs font-medium"
                        >
                          {Array.from({ length: Math.min(5, remaining) }, (_, i) => i + 1).map(n => (
                            <option key={n} value={n}>
                              {n}x
                            </option>
                          ))}
                        </select>
                        <button
                          disabled={busy}
                          onClick={() => onReserve(lot.id, chosenUnits)}
                          className="rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-900 disabled:opacity-50"
                        >
                          Reserve & Get QR
                        </button>
                      </div>
                    </>
                  ) : (
                    <span className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-600">
                      Status: {lot.state.kind}
                      {lot.state.kind === 'Donated' ? ` (${lot.state.ngoName})` : ''}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Active QR Pickup Passes + Loyalty Ledger */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <h3 className="text-base font-semibold text-zinc-900">
            Active QR Pickup Passes ({activePasses.length})
          </h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Show this QR code at the store counter before pickup closes.
          </p>
          <div className="mt-4 space-y-3">
            {activePasses.length === 0 ? (
              <p className="text-sm text-zinc-500">No active pickup passes yet — reserve a surplus lot above.</p>
            ) : (
              activePasses.map(res => (
                <div
                  key={res.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-emerald-100 bg-emerald-50/40 p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-zinc-900">{res.lotTitle}</div>
                    <div className="text-xs text-zinc-600">
                      {res.vendorName} • {res.units} unit(s) • Paid {formatMoney(res.totalPaidCents)} (Saved{' '}
                      {formatMoney(res.savedCents)})
                    </div>
                    <button
                      disabled={busy}
                      onClick={() => onCancel(res.id)}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Cancel & Restore Stock
                    </button>
                  </div>
                  {res.state.kind === 'PendingPickup' && (
                    <QrCodeBadge payload={res.qrPayload} code={res.state.pickupCode} />
                  )}
                </div>
              ))
            )}
          </div>
          {pastPasses.length > 0 && (
            <div className="mt-5 border-t border-zinc-100 pt-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Recent Completed / Cancelled ({pastPasses.length})
              </div>
              <div className="mt-2 space-y-1.5">
                {pastPasses.slice(0, 4).map(r => (
                  <div key={r.id} className="flex items-center justify-between text-xs text-zinc-600">
                    <span>
                      {r.units}x {r.lotTitle}
                    </span>
                    <span className="rounded bg-zinc-100 px-2 py-0.5 font-medium">{r.state.kind}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <h3 className="text-base font-semibold text-zinc-900">Loyalty Rewards Ledger</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Points are awarded automatically when your QR pass is scanned at pickup.
          </p>
          <div className="mt-4 space-y-2.5">
            {snapshot.customer.ledger.map(entry => (
              <div
                key={entry.id}
                className="flex items-center justify-between rounded-xl border border-zinc-100 bg-zinc-50 px-3.5 py-2.5"
              >
                <div>
                  <div className="text-sm font-medium text-zinc-900">{entry.reason}</div>
                  <div className="text-xs text-zinc-500">
                    <LocalTime iso={entry.createdAtIso} mode="datetime" />
                  </div>
                </div>
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                  +{entry.pointsDelta} pts
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
