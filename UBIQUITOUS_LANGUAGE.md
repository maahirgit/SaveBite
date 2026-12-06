# Ubiquitous Language — Save Bite

Every domain term below maps directly to a first-class type or module in `src/domain/`. Generic wrapper names (`Manager`, `Handler`, `Helper`, `Util`) are intentionally avoided.

| Term | Definition | Aliases to avoid | Named in code at |
| :--- | :--- | :--- | :--- |
| **Vendor** | A participating food business (Bakery, Restaurant, Cafe, Supermarket, or CloudKitchen) that lists surplus food and verifies customer pickups. | Store, Merchant, Donor, Seller | `src/domain/types.ts:15` |
| **SurplusLot** | A priced, time-bounded batch of excess food listed by a Vendor with integer-cent pricing, unit weight, pickup window, and lifecycle state. | Item, Donation, Post, Product, Deal | `src/domain/types.ts:41` |
| **PickupWindow** | The valid collection interval (`startsAtIso` to `endsAtIso`) bounded by `expiresAtIso` during which a Customer may collect a SurplusLot. | Slot, TimeRange, Schedule | `src/domain/types.ts:25` |
| **ListingState** | Tagged lifecycle state of a SurplusLot: `Available` (with remaining units), `SoldOut`, `Donated` (with NGO name), or `Expired`. | StatusFlag, IsActive, Availability | `src/domain/types.ts:35` |
| **Reservation** | A Customer's claim on one or more units of a SurplusLot, holding paid cents, savings, QR payload, and lifecycle state. | Order, Booking, Request, Claim | `src/domain/types.ts:65` |
| **ReservationState** | Tagged lifecycle state of a Reservation: `PendingPickup`, `Collected`, `Cancelled`, or `Expired`. | OrderStatus, PickupFlag | `src/domain/types.ts:59` |
| **CustomerProfile** | A consumer account storing preferred food categories, loyalty points balance, meals rescued, CO₂ avoided, and ledger entries. | User, Buyer, Consumer | `src/domain/types.ts:89` |
| **LoyaltyEntry** | An immutable credit/debit line item explaining how a Customer earned or spent rescue points. | RewardLog, PointsRow | `src/domain/types.ts:82` |
| **ForecastAdvice** | Surplus prediction, recommended dynamic discount, best selling window, production batch suggestion, and Sell-vs-Donate action for a SurplusLot. | PredictionResult, AIHint | `src/domain/types.ts:117` |
| **SellVsDonateAction** | Recommended disposition for remaining stock: `SellAtDiscount`, `FlashMarkdown`, or `DonateToPartner`. | Disposition, RecommendationType | `src/domain/types.ts:112` |
| **ExpiryAlert** | Warning or Urgent notification raised when an `Available` SurplusLot is within 3 hours of expiry. | ExpiryWarning, Notification | `src/domain/types.ts:129` |
| **MarketplaceStore** | Persistence port owned by the domain for reading and saving Vendors, SurplusLots, Reservations, Customers, and SalesHistory. | DatabaseManager, DBHelper, DAO | `src/domain/ports.ts:21` |

## Flagged Ambiguities

1. **"Booking / Order / Request" vs. `Reservation`:** In early drafts and in the reference mobile app, customer claims were called "requests" or "orders". **Winner: `Reservation`**, because customers reserve surplus inventory for counter pickup rather than shipping an e-commerce cart.
2. **"Expiry time" vs. "Pickup end time":** Two timestamps govern the end of a lot's life. **Winner:** `PickupWindow` separates `endsAtIso` (when counter collection stops) from `expiresAtIso` (when food safety expires), enforcing `startsAt < endsAt <= expiresAt` at `src/domain/marketplaceRules.ts:27-33`.
3. **"Price" in dollars vs. integer cents:** UI forms accept decimal dollars (`15.00`), whereas domain logic uses integer cents (`originalPriceCents`, `discountedPriceCents`). **Winner:** Domain rules exclusively use integer cents (`src/domain/types.ts:51-52`); UI/HTTP adapters convert at the boundary (`src/components/BusinessDashboard.tsx`).
