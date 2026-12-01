// Drink sizes and their price change in cents relative to the menu price (Medium).
// The server holds the authoritative copy in orderService.js and reprices every order.
export const DEFAULT_SIZE = 'Medium';
export const DRINK_SIZES = [
  { value: 'Small', priceCents: -50 },
  { value: 'Medium', priceCents: 0 },
  { value: 'Large', priceCents: 75 }
];

export function sizePriceCents(size = DEFAULT_SIZE) {
  return DRINK_SIZES.find((entry) => entry.value === size)?.priceCents ?? 0;
}

export function sizeDeltaLabel(priceCents) {
  if (priceCents === 0) return '';
  return `${priceCents < 0 ? '-' : '+'}$${(Math.abs(priceCents) / 100).toFixed(2)}`;
}
