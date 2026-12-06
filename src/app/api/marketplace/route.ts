import { NextResponse } from 'next/server';
import { getMarketplaceOperations } from '@/adapters/sqlite/runtime';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ops = getMarketplaceOperations();
  return NextResponse.json(ops.getSnapshot());
}
