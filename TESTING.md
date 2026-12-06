# Testing Document — Save Bite

All 9 automated tests follow the **Arrange–Act–Assert (AAA)** structure (Lectures 7–8) and swap external dependencies (`MarketplaceStore`, `Clock`) using `InMemoryMarketplaceStore` and `FixedClock` test doubles (Lectures 11–12).

## Rule-to-Test Matrix

| Product Rule | Test `file:line` | If untested — what stops us / gap |
| :--- | :--- | :--- |
| **Rule 1:** Valid Pickup & Expiry Window + Discount Bounds (`10%`–`85%`) | `tests/marketplaceRules.test.ts:34-79` | Upper bound (`> 85%` discount) and `startsAt >= endsAt` are enforced in code (`src/domain/marketplaceRules.ts:27,68`) but don't have separate cases yet. |
| **Rule 2:** Atomic Stock Decrement & `SoldOut` Transition | `tests/marketplaceRules.test.ts:83-125` | Over-reservation (`units > remainingUnits`) and reserving an `Expired` lot rely on `src/domain/marketplaceRules.ts:136-147` and should get explicit negative test cases. |
| **Rule 3:** Dynamic Pricing, Sell-vs-Donate & Expiry Alerts | `tests/pricingAndOperations.test.ts:10-30` | Tested for the `DonateToPartner` / `Urgent` threshold using `FixedClock`; `FlashMarkdown` and `SellAtDiscount` branches are covered only via live dashboard use. |
| **Rule 4:** Single-Use QR Pickup Verification & Loyalty Award | `tests/marketplaceRules.test.ts:180-240` | Tested end-to-end including replay-scan rejection (`RESERVATION_NOT_PENDING`) and points math. |
| **Rule 5:** Cancellation Restores Stock & Reopens `SoldOut` Lot | `tests/marketplaceRules.test.ts:127-176` | Late cancellation after `pickupWindow.endsAtIso` (`CANCELLATION_WINDOW_CLOSED`) is enforced at `src/domain/marketplaceRules.ts:255` without a dedicated negative test yet. |
| **Boundary / Persistence Smoke:** SQLite Adapter & Full Use-Case Flow | `tests/pricingAndOperations.test.ts:32-75` | Tested with `SqliteMarketplaceStore(':memory:')`; Next.js HTTP route handlers (`src/app/api/*`) are verified via live browser/API requests rather than automated HTTP tests. |

## Summary

- **Rules tested:** **5 of 5** core product rules have automated unit tests in `tests/`.
- **One test I would call weak, and why:** `tests/pricingAndOperations.test.ts:57-75` (`persists and reloads lots and reservations cleanly via SqliteMarketplaceStore (:memory:)`) only asserts `expect(res.ok).toBe(true)` and `expect(reloaded.length).toBe(3)`. It verifies row count rather than asserting that the JSON-serialized `ListingState`, `ReservationState`, and `totalPaidCents` round-trip accurately without field loss or corruption.
