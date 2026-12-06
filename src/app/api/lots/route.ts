import { fromDomainResult, parseJsonBody } from '@/adapters/http/respond';
import { getMarketplaceOperations } from '@/adapters/sqlite/runtime';
import { publishLotInputSchema } from '@/adapters/zod/parsers';

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request, publishLotInputSchema);
  if (!parsed.ok) return parsed.response;

  const d = parsed.data;
  const now = Date.now();
  const startsAt = new Date(now + d.pickupStartOffsetMins * 60_000);
  const endsAt = new Date(startsAt.getTime() + d.pickupDurationMins * 60_000);
  const expiresAt = new Date(endsAt.getTime() + d.expiryBufferMins * 60_000);

  const ops = getMarketplaceOperations();
  const result = ops.publishLot({
    vendorId: d.vendorId,
    title: d.title,
    description: d.description,
    foodCategory: d.foodCategory,
    weightKgPerUnit: d.weightKgPerUnit,
    originalPriceCents: d.originalPriceCents,
    discountedPriceCents: d.discountedPriceCents,
    initialUnits: d.initialUnits,
    pickupWindow: {
      startsAtIso: startsAt.toISOString(),
      endsAtIso: endsAt.toISOString(),
      expiresAtIso: expiresAt.toISOString(),
    },
  });

  return fromDomainResult(result, 201);
}
