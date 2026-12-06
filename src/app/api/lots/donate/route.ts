import { fromDomainResult, parseJsonBody } from '@/adapters/http/respond';
import { getMarketplaceOperations } from '@/adapters/sqlite/runtime';
import { donateLotInputSchema } from '@/adapters/zod/parsers';

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request, donateLotInputSchema);
  if (!parsed.ok) return parsed.response;

  const ops = getMarketplaceOperations();
  return fromDomainResult(ops.donateLot(parsed.data.lotId, parsed.data.ngoName));
}
