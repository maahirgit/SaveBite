import { fromDomainResult, parseJsonBody } from '@/adapters/http/respond';
import { getMarketplaceOperations } from '@/adapters/sqlite/runtime';
import { verifyPickupInputSchema } from '@/adapters/zod/parsers';

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request, verifyPickupInputSchema);
  if (!parsed.ok) return parsed.response;

  const ops = getMarketplaceOperations();
  return fromDomainResult(ops.verifyPickupByCode(parsed.data.pickupCode));
}
