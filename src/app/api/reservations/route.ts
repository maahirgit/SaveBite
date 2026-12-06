import { fromDomainResult, parseJsonBody } from '@/adapters/http/respond';
import { getMarketplaceOperations } from '@/adapters/sqlite/runtime';
import { reserveLotInputSchema } from '@/adapters/zod/parsers';

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request, reserveLotInputSchema);
  if (!parsed.ok) return parsed.response;

  const ops = getMarketplaceOperations();
  return fromDomainResult(ops.reserveLot(parsed.data), 201);
}
