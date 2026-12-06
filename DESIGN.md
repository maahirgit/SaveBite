# Design Document — Save Bite

All terms follow [UBIQUITOUS_LANGUAGE.md](./UBIQUITOUS_LANGUAGE.md).

## Five Product Rules Enforced in Code

1. **Valid Pickup & Expiry Window + Discount Bounds:** A `SurplusLot` must have `startsAt < endsAt <= expiresAt`, positive integer units, and a `discountedPriceCents` between 10% and 85% below `originalPriceCents` (`src/domain/marketplaceRules.ts:15-101`).
2. **Atomic Stock Decrement & State Transition on Reservation:** A `Reservation` succeeds only while `lot.state.kind === 'Available'` and `units <= remainingUnits`; reserving the last unit automatically transitions the `SurplusLot` to `SoldOut` (`src/domain/marketplaceRules.ts:122-187`).
3. **Dynamic Pricing & Sell-vs-Donate Guidance:** Using hours to expiry, remaining stock ratio, and historical hourly demand rate, the advisor sets a dynamic discount (`20%`–`75%`) and recommends `DonateToPartner` when `<= 1.25h` remain (or `<= 2.0h` with >= 60% projected unsold surplus), plus `Urgent`/`Warning` `ExpiryAlert`s within 3 hours of expiry (`src/domain/pricingAndForecast.ts:88-184`).
4. **Single-Use QR Pickup Pass Verification & Loyalty Award:** Verifying a `PendingPickup` `Reservation` transitions it to `Collected`, awards `10 pts` per `$1` saved plus `25` rescue bonus points per unit, and rejects any replay scan (`src/domain/marketplaceRules.ts:192-238`).
5. **Cancellation Restores Stock & Reopens Lot:** Cancelling a `PendingPickup` `Reservation` before `pickupWindow.endsAtIso` transitions it to `Cancelled`, restores `units` to the `SurplusLot`, and reopens a `SoldOut` lot back to `Available` if not yet expired (`src/domain/marketplaceRules.ts:243-294`).

## Three Design Decisions

### 1. Make Illegal States Unrepresentable (`ListingState` & `ReservationState` Unions)
- **Principle:** Types as Design (Lecture 24)
- **Location:** `src/domain/types.ts:35-40` and `src/domain/types.ts:59-63`
- **Before & Why Changed:** In the reference mobile prototype (`D:\foodManagementApp`), status was represented with loose strings and separate boolean flags (`authenticated`, `status`, `active`), which allows contradictory combinations (e.g. `SoldOut` with `remainingUnits = 5`, or `Donated` with no NGO name). Replacing flags with tagged unions (`ListingState`, `ReservationState`) makes `remainingUnits` exist **only** on `Available` and `ngoName` exist **only** on `Donated`, enforced by TypeScript `strict: true`.

### 2. Dependency Inversion via `MarketplaceStore` and `Clock` Ports
- **Principle:** Dependency Inversion Principle & Architectural Boundaries (Lectures 17–18, 23)
- **Location:** `src/domain/ports.ts:13-40`
- **Before & Why Changed:** In the reference app, UI screens called Firebase `database()` directly (`Login.tsx`, `Home.tsx`), making it impossible to unit-test business rules without a live database or real wall-clock time. Defining `MarketplaceStore` and `Clock` interfaces inside `src/domain/` lets `MarketplaceOperations` (`src/application/marketplaceService.ts`) run identically against `SqliteMarketplaceStore` in production and `InMemoryMarketplaceStore` + `FixedClock` in Vitest.

### 3. Parse, Don't Validate at the HTTP Edge
- **Principle:** Parse at the Boundary (Lecture 24) & Single Responsibility (Lecture 17–18)
- **Location:** `src/adapters/zod/parsers.ts:12-52` and `src/adapters/http/respond.ts:5-27`
- **Before & Why Changed:** Repeating manual `if (!x)` checks inside every API route handler mixes transport validation with domain rules. `parseJsonBody` parses untrusted JSON through Zod schemas at the API boundary into strongly typed inputs before calling `MarketplaceOperations`, while domain functions return typed `DomainResult<T>` values (`src/domain/types.ts:166-175`).

## Architectural Boundary

- **Inside the boundary (`src/domain/` and `src/application/`):** Pure TypeScript business rules, forecasting, pricing, loyalty calculation, and port interfaces (`MarketplaceStore`, `Clock`). Zero imports from Next.js, React, SQLite, HTTP, or Zod.
- **Outside the boundary (`src/adapters/` and `src/app/`):**
  - `src/adapters/sqlite/SqliteMarketplaceStore.ts` protects core logic from Node `node:sqlite` SQL details.
  - `src/adapters/zod/parsers.ts` and `src/adapters/http/respond.ts` protect core logic from untrusted HTTP JSON payloads.
  - `src/adapters/memory/InMemoryMarketplaceStore.ts` and `FixedClock.ts` provide fast deterministic test doubles.

## AI Use

- **Tools used:** Antigravity coding agent (Gemini 4 Hydrogen) for architectural scaffolding, TypeScript domain modeling, Next.js dashboard implementation, Vitest test creation, and IT643 documentation drafting.
- **One AI suggestion rejected & why:** Earlier setup used the cloned React Native (`foodManagementApp`) + Firebase Realtime Database Android stack. We rejected continuing with React Native + Firebase RTDB because: (1) the original Firebase endpoint returned `404 NotFound`, (2) Android-only builds cannot be shared via a live URL for external users (capping the IT643 ceiling), and (3) mixing Firebase calls directly in UI components violated Lecture 23 boundaries. We replaced it with a layered Next.js + strict TypeScript + SQLite web app.
