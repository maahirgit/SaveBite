import { fromDomainResult, parseJsonBody } from '@/adapters/http/respond';
import { getMarketplaceOperations } from '@/adapters/sqlite/runtime';
import { lotIdInputSchema } from '@/adapters/zod/parsers';

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request, lotIdInputSchema);
  if (!parsed.ok) return parsed.response;

  const ops = getMarketplaceOperations();
  return fromDomainResult(ops.applyRecommendedPrice(parsed.data.lotId));
}
