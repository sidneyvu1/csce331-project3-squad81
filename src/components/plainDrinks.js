// Items in these menu categories are served as they are: no size, sugar, ice, temperature,
// toppings or notes. The server enforces the same rule (orderService.js NO_CUSTOMIZATION_CATEGORIES).
const NO_CUSTOMIZATION_CATEGORIES = new Set(['water', 'food']);

export function isPlainDrink(item) {
  return NO_CUSTOMIZATION_CATEGORIES.has(String(item?.category ?? '').toLowerCase());
}

// Blended drinks (slushies, smoothies, ice blended) are always served cold with regular ice.
// The server enforces the same rule (orderService.js isBlendedItem).
export function isBlendedDrink(item) {
  return String(item?.category ?? '').toLowerCase() === 'ice-blended'
    || /ice[ -]?blended|smoothie|slush/i.test(String(item?.name ?? ''));
}

// A cart line for a plain drink, added straight to the cart without the customization screen.
export function plainCartItem(item) {
  return {
    menu_item_id: item.menu_item_id,
    name: item.name,
    quantity: 1,
    unit_price: Number(item.price),
    toppings: [],
    notes: '',
    plain: true
  };
}

// What the server needs for one cart line. Plain drinks send no customizations at all.
export function orderLine(item) {
  const line = {
    menu_item_id: item.menu_item_id,
    quantity: item.quantity,
    ...(item.options && Object.keys(item.options).length > 0 && { options: item.options })
  };
  if (item.plain) return line;
  return {
    ...line,
    size: item.size,
    sugar_level: item.sugar_level,
    ice_level: item.ice_level,
    toppings: item.toppings.map((topping) => topping.inventory_id),
    notes: item.notes
  };
}
