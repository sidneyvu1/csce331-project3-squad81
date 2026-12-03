export const CAFFEINATED_CATEGORY = 'Caffeinated';

export function isCoffeeDrink(item) {
  return item.name.toLowerCase().includes('coffee') || item.category.toLowerCase().includes('coffee');
}

export function getMenuCategories(menuItems) {
  const categories = [...new Set(menuItems.map((item) => item.category))];
  return menuItems.some(isCoffeeDrink) && !categories.includes(CAFFEINATED_CATEGORY)
    ? [...categories, CAFFEINATED_CATEGORY]
    : categories;
}
