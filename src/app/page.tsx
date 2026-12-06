import { getMarketplaceOperations } from '@/adapters/sqlite/runtime';
import { ClosingTimeApp } from '@/components/ClosingTimeApp';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const snapshot = getMarketplaceOperations().getSnapshot();
  return <ClosingTimeApp initialSnapshot={snapshot} />;
}
