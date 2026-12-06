export function formatMoney(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function discountPct(originalCents: number, discountedCents: number): number {
  return Math.round(((originalCents - discountedCents) / Math.max(1, originalCents)) * 100);
}
