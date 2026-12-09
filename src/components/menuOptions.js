// Extra customization options for the kiosk and cashier screens, read from the same menuOptions.json the
// server uses. The screens only grey out invalid choices; the server checks every rule again (menuRules.js).
import config from '../../menuOptions.json';

export const MILK = config.milk;
export const SWEETENER = config.sweetener;
export const MAX_TOPPINGS = config.maxToppings;

// Option groups for a food item, for example flavor for mochi or sauce and portion for chicken poppers.
export function foodGroupsFor(item) {
  const name = String(item?.name ?? '').toLowerCase();
  return config.food.find((entry) => name.includes(entry.match))?.groups ?? [];
}

// Lemonades, coolers and the Fruity Beverage category are only served cold.
export function isFruitDrink(item) {
  return String(item?.category ?? '').toLowerCase() === 'fruity beverage' || /lemonade|cooler/i.test(String(item?.name ?? ''));
}

// Toppings a drink already comes with. Cheese foam cannot be doubled; others are offered as "Extra".
export function includedToppings(item) {
  return new Set(item?.recipe_toppings ?? []);
}
export const CANNOT_DOUBLE = new Set(['Cheese Foam']);

export function choicePriceCents(group, value) {
  return group.choices.find((choice) => choice.value === value)?.priceCents ?? 0;
}

export function priceLabel(priceCents) {
  return priceCents > 0 ? ` (+$${(priceCents / 100).toFixed(2)})` : '';
}

const OPTION_LABELS = { milk: 'Milk', sweetener: 'Sweetener', flavor: 'Flavor', portion: 'Portion', sauce: 'Sauce', seasoning: 'Seasoning', addon: 'Add-on' };

// "Milk: Oat milk", "Sauce: Spicy mayo" ... for carts, receipts and kitchen tickets.
export function describeOptions(options) {
  return Object.entries(options ?? {}).map(([key, value]) => [OPTION_LABELS[key] ?? key, value]);
}
