'use client';

import React from 'react';
import { Clock3, RefreshCw, Shield, ShoppingBag, Store } from 'lucide-react';
import type { MarketplaceSnapshot } from '@/application/marketplaceService';
import type { FoodCategory } from '@/domain/types';
import { AdminDashboard } from './AdminDashboard';
import { BusinessDashboard } from './BusinessDashboard';
import { CustomerDashboard } from './CustomerDashboard';
import { formatMoney } from './format';

type RoleTab = 'customer' | 'business' | 'admin';

export function ClosingTimeApp({ initialSnapshot }: { initialSnapshot: MarketplaceSnapshot }) {
  const [snapshot, setSnapshot] = React.useState<MarketplaceSnapshot>(initialSnapshot);
  const [role, setRole] = React.useState<RoleTab>('customer');
  const [busy, setBusy] = React.useState(false);
  const [banner, setBanner] = React.useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function refreshSnapshot() {
    const res = await fetch('/api/marketplace', { cache: 'no-store' });
    if (res.ok) {
      setSnapshot((await res.json()) as MarketplaceSnapshot);
    }
  }

  async function runAction(url: string, body: unknown, successText: string) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { error?: string; awardedPoints?: number };
      if (!res.ok) {
        setBanner({ kind: 'err', text: json.error ?? 'Action could not be completed.' });
      } else {
        const extra =
          typeof json.awardedPoints === 'number' ? ` (+${json.awardedPoints} loyalty pts)` : '';
        setBanner({ kind: 'ok', text: `${successText}${extra}` });
        await refreshSnapshot();
      }
    } catch {
      setBanner({ kind: 'err', text: 'Network error while communicating with Save Bite API.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#faf9f6]">
      <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-800 text-white">
              <Clock3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-zinc-900">Save Bite</h1>
              <p className="text-xs text-zinc-500">Smart Surplus-Food Marketplace</p>
            </div>
          </div>

          <nav className="flex items-center gap-1.5 rounded-xl bg-zinc-100 p-1">
            <button
              onClick={() => setRole('customer')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                role === 'customer' ? 'bg-white text-emerald-900 shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" /> Customer
            </button>
            <button
              onClick={() => setRole('business')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                role === 'business' ? 'bg-white text-emerald-900 shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Store className="h-3.5 w-3.5" /> Business
            </button>
            <button
              onClick={() => setRole('admin')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                role === 'admin' ? 'bg-white text-emerald-900 shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Shield className="h-3.5 w-3.5" /> Admin
            </button>
          </nav>

          <div className="flex items-center gap-3 text-xs">
            <span className="hidden rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-800 sm:inline-flex">
              {snapshot.metrics.totalFoodSavedKg} kg saved • {formatMoney(snapshot.metrics.totalRevenueRecoveredCents)} recovered
            </span>
            <button
              onClick={() => refreshSnapshot()}
              title="Refresh data"
              className="rounded-lg border border-zinc-200 p-2 text-zinc-600 hover:bg-zinc-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {banner && (
          <div
            className={`mb-5 flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
              banner.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            <span>{banner.text}</span>
            <button onClick={() => setBanner(null)} className="text-xs font-semibold underline">
              Dismiss
            </button>
          </div>
        )}

        {role === 'customer' && (
          <CustomerDashboard
            snapshot={snapshot}
            busy={busy}
            onReserve={(lotId, units) =>
              runAction('/api/reservations', { lotId, customerId: snapshot.customer.id, units }, 'Reservation confirmed & QR pass generated!')
            }
            onCancel={reservationId =>
              runAction('/api/reservations/cancel', { reservationId }, 'Reservation cancelled and units restored.')
            }
          />
        )}

        {role === 'business' && (
          <BusinessDashboard
            snapshot={snapshot}
            busy={busy}
            onPublishLot={(input: {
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
            }) => runAction('/api/lots', input, 'Surplus lot published to marketplace!')}
            onApplyRecommendedPrice={lotId =>
              runAction('/api/lots/reprice', { lotId }, 'Applied AI dynamic markdown price.')
            }
            onDonateLot={(lotId, ngoName) =>
              runAction('/api/lots/donate', { lotId, ngoName }, `Lot routed to ${ngoName}.`)
            }
            onVerifyPickupCode={pickupCode =>
              runAction('/api/reservations/verify', { pickupCode }, 'QR pickup pass verified!')
            }
          />
        )}

        {role === 'admin' && <AdminDashboard snapshot={snapshot} />}
      </main>
    </div>
  );
}
