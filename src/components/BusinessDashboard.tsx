'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HeartHandshake,
  PlusCircle,
  QrCode,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import type { MarketplaceSnapshot } from '@/application/marketplaceService';
import type { FoodCategory } from '@/domain/types';
import { LocalTime } from './LocalTime';
import { discountPct, formatMoney } from './format';

export function BusinessDashboard({
  snapshot,
  busy,
  onPublishLot,
  onApplyRecommendedPrice,
  onDonateLot,
  onVerifyPickupCode,
}: {
  snapshot: MarketplaceSnapshot;
  busy: boolean;
  onPublishLot: (input: {
    vendorId: string;
    title: string;
    description: string;
    foodCategory: FoodCategory;
    weightKgPerUnit: number;
    originalPriceCents: number;
    discountedPriceCents: number;
    initialUnits: number;
    pickupDurationMins: number;
    expiryBufferMins: number;
  }) => Promise<void>;
  onApplyRecommendedPrice: (lotId: string) => Promise<void>;
  onDonateLot: (lotId: string, ngoName: string) => Promise<void>;
  onVerifyPickupCode: (code: string) => Promise<void>;
}) {
  const [selectedVendorId, setSelectedVendorId] = React.useState(
    snapshot.vendors[0]?.id ?? 'vnd_hearth',
  );
  const [pickupCodeInput, setPickupCodeInput] = React.useState('');

  // Publish form state
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [foodCategory, setFoodCategory] = React.useState<FoodCategory>('Pastries');
  const [originalDollars, setOriginalDollars] = React.useState('15.00');
  const [discountedDollars, setDiscountedDollars] = React.useState('7.50');
  const [initialUnits, setInitialUnits] = React.useState('6');
  const [weightKg, setWeightKg] = React.useState('0.9');
  const [pickupDurationMins, setPickupDurationMins] = React.useState('120');
  const [expiryBufferMins, setExpiryBufferMins] = React.useState('30');

  const vendorLots = snapshot.lots.filter(l => l.vendorId === selectedVendorId);
  const vendorAlerts = snapshot.alerts.filter(a => a.vendorId === selectedVendorId);
  const vendorPendingPickups = snapshot.reservations.filter(
    r => r.vendorId === selectedVendorId && r.state.kind === 'PendingPickup',
  );

  const vendorRevenueCents = snapshot.reservations
    .filter(
      r =>
        r.vendorId === selectedVendorId &&
        (r.state.kind === 'Collected' || r.state.kind === 'PendingPickup'),
    )
    .reduce((sum, r) => sum + r.totalPaidCents, 0);

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    await onPublishLot({
      vendorId: selectedVendorId,
      title,
      description,
      foodCategory,
      weightKgPerUnit: Number(weightKg) || 0.8,
      originalPriceCents: Math.round(Number(originalDollars) * 100),
      discountedPriceCents: Math.round(Number(discountedDollars) * 100),
      initialUnits: Number(initialUnits) || 1,
      pickupDurationMins: Number(pickupDurationMins) || 120,
      expiryBufferMins: Number(expiryBufferMins) || 30,
    });
    setTitle('');
    setDescription('');
  }

  return (
    <div className="space-y-8">
      {/* Vendor Selector + Business KPIs */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <label htmlFor="vendor-select" className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Active Business Partner
          </label>
          <select
            id="vendor-select"
            value={selectedVendorId}
            onChange={e => setSelectedVendorId(e.target.value)}
            className="mt-1 block rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm font-semibold text-zinc-900"
          >
            {snapshot.vendors.map(v => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.category} • {v.neighborhood})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-6">
          <div>
            <div className="text-xs text-zinc-500">Revenue Recovered</div>
            <div className="text-2xl font-bold text-emerald-800">{formatMoney(vendorRevenueCents)}</div>
          </div>
          <div>
            <div className="text-xs text-zinc-500">Pending QR Pickups</div>
            <div className="text-2xl font-bold text-zinc-900">{vendorPendingPickups.length}</div>
          </div>
          <div>
            <div className="text-xs text-zinc-500">Active Expiry Alerts</div>
            <div className="text-2xl font-bold text-amber-600">{vendorAlerts.length}</div>
          </div>
        </div>
      </section>

      {/* Expiry Alerts */}
      {vendorAlerts.length > 0 && (
        <section className="space-y-2">
          {vendorAlerts.map(alert => (
            <div
              key={alert.lotId}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                alert.severity === 'Urgent'
                  ? 'border-rose-200 bg-rose-50 text-rose-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  <strong>{alert.severity} Expiry Alert:</strong> {alert.message}
                </span>
              </div>
              <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-semibold">
                AI Action: {alert.recommendedAction}
              </span>
            </div>
          ))}
        </section>
      )}

      {/* QR Pickup Counter Verification + Publish Surplus Lot */}
      <section className="grid gap-6 lg:grid-cols-5">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-2">
          <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
            <QrCode className="h-4 w-4 text-emerald-700" /> Counter QR Pickup Verification
          </h3>
          <p className="mt-1 text-xs text-zinc-500">
            Enter or click a pending pickup pass code to complete handoff and award customer loyalty points.
          </p>
          <div className="mt-4 flex gap-2">
            <input
              type="text"
              value={pickupCodeInput}
              onChange={e => setPickupCodeInput(e.target.value)}
              placeholder="e.g. CT-7492"
              className="flex-1 rounded-xl border border-zinc-200 px-3 py-2 font-mono text-sm uppercase outline-none focus:border-emerald-700"
            />
            <button
              disabled={busy || !pickupCodeInput.trim()}
              onClick={async () => {
                await onVerifyPickupCode(pickupCodeInput);
                setPickupCodeInput('');
              }}
              className="rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              Verify
            </button>
          </div>

          <div className="mt-4 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Pending Passes for This Store
            </div>
            {vendorPendingPickups.length === 0 ? (
              <p className="text-xs text-zinc-500">No pending pickups right now.</p>
            ) : (
              vendorPendingPickups.map(p => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-zinc-900">
                      {p.customerName} • {p.units}x {p.lotTitle}
                    </div>
                    <div className="font-mono text-emerald-800">
                      {p.state.kind === 'PendingPickup' ? p.state.pickupCode : ''}
                    </div>
                  </div>
                  {p.state.kind === 'PendingPickup' && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        onVerifyPickupCode(
                          p.state.kind === 'PendingPickup' ? p.state.pickupCode : '',
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-1 font-semibold text-emerald-900 hover:bg-emerald-200"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Scan
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <form
          onSubmit={handlePublish}
          className="rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-3"
        >
          <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
            <PlusCircle className="h-4 w-4 text-emerald-700" /> List New Surplus Lot
          </h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <input
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Lot title (e.g. Evening Pastry Box)"
              className="rounded-xl border border-zinc-200 px-3 py-2 text-sm sm:col-span-2"
            />
            <input
              required
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Short description of contents"
              className="rounded-xl border border-zinc-200 px-3 py-2 text-sm sm:col-span-2"
            />
            <div>
              <label className="text-xs font-medium text-zinc-600">Food Category</label>
              <select
                value={foodCategory}
                onChange={e => setFoodCategory(e.target.value as FoodCategory)}
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              >
                <option value="Pastries">Pastries</option>
                <option value="Meals">Meals</option>
                <option value="Produce">Produce</option>
                <option value="Beverages">Beverages</option>
                <option value="Groceries">Groceries</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-zinc-600">Units & Weight (kg/unit)</label>
              <div className="mt-1 flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={initialUnits}
                  onChange={e => setInitialUnits(e.target.value)}
                  className="w-1/2 rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={weightKg}
                  onChange={e => setWeightKg(e.target.value)}
                  className="w-1/2 rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-zinc-600">Original Price ($)</label>
              <input
                type="number"
                step="0.01"
                value={originalDollars}
                onChange={e => setOriginalDollars(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-zinc-600">Discounted Price ($)</label>
              <input
                type="number"
                step="0.01"
                value={discountedDollars}
                onChange={e => setDiscountedDollars(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-zinc-600">Pickup Duration (mins)</label>
              <input
                type="number"
                min={30}
                value={pickupDurationMins}
                onChange={e => setPickupDurationMins(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-zinc-600">Expiry Buffer After Pickup (mins)</label>
              <input
                type="number"
                min={0}
                value={expiryBufferMins}
                onChange={e => setExpiryBufferMins(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              Publish Surplus Lot
            </button>
          </div>
        </form>
      </section>

      {/* AI Demand Forecast, Dynamic Pricing, Sell-vs-Donate & Production Advice */}
      <section className="space-y-4">
        <h3 className="flex items-center gap-2 text-lg font-semibold text-zinc-900">
          <Sparkles className="h-5 w-5 text-amber-600" /> AI Surplus Forecast, Dynamic Pricing & Sell-vs-Donate Advisor
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          {vendorLots.map(lot => {
            const pct = discountPct(lot.originalPriceCents, lot.discountedPriceCents);
            const isAvailable = lot.state.kind === 'Available';
            const remaining = lot.state.kind === 'Available' ? lot.state.remainingUnits : 0;

            return (
              <div key={lot.id} className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-base font-semibold text-zinc-900">{lot.title}</h4>
                    <div className="text-xs text-zinc-500">
                      State: <strong>{lot.state.kind}</strong>
                      {isAvailable ? ` (${remaining}/${lot.initialUnits} units left)` : ''} • Current:{' '}
                      {formatMoney(lot.discountedPriceCents)} (-{pct}%)
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      lot.forecast.action === 'DonateToPartner'
                        ? 'bg-rose-100 text-rose-800'
                        : lot.forecast.action === 'FlashMarkdown'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-100 text-emerald-900'
                    }`}
                  >
                    {lot.forecast.action}
                  </span>
                </div>

                <div className="rounded-xl bg-zinc-50 p-3 text-xs text-zinc-700 space-y-1">
                  <div>
                    <strong>Demand vs Surplus Forecast:</strong> Est. {lot.forecast.predictedDemandUnits} units
                    demand before expiry • {lot.forecast.predictedSurplusUnits} predicted unsold
                  </div>
                  <div>
                    <strong>Optimal Discount & Window:</strong> {lot.forecast.recommendedDiscountPercent}% off (
                    {formatMoney(lot.forecast.recommendedPriceCents)}) • Best window:{' '}
                    <LocalTime iso={lot.pickupWindow.startsAtIso} />–<LocalTime iso={lot.pickupWindow.endsAtIso} />
                  </div>
                  <div>
                    <strong>Reasoning:</strong> {lot.forecast.reasoning}
                  </div>
                  <div>
                    <strong>Production Suggestion:</strong> {lot.forecast.productionSuggestion}
                  </div>
                </div>

                {isAvailable && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      disabled={busy || lot.discountedPriceCents === lot.forecast.recommendedPriceCents}
                      onClick={() => onApplyRecommendedPrice(lot.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-40"
                    >
                      <TrendingDown className="h-3.5 w-3.5" /> Apply AI Price (
                      {formatMoney(lot.forecast.recommendedPriceCents)})
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => onDonateLot(lot.id, 'City Harvest Pantry')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                    >
                      <HeartHandshake className="h-3.5 w-3.5" /> Donate to NGO
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
