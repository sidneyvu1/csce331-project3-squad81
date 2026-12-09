// Customization options and the rules for which combinations are allowed.
// The option lists and prices live in menuOptions.json, which the kiosk and cashier screens also read.
const config = require('./menuOptions.json');

const MILK = config.milk;
const SWEETENER = config.sweetener;
const MAX_TOPPINGS = config.maxToppings;
const DRINK_OPTION_KEYS = new Set(['milk', 'sweetener']);

// Food items get option groups by name, for example "flavor" for mochi or "sauce" for chicken poppers.
function foodGroupsFor(name) {
    const lower = String(name ?? '').toLowerCase();
    return config.food.find((entry) => lower.includes(entry.match))?.groups ?? [];
}

// Lemonades, coolers and the Fruity Beverage category are only served cold.
function isFruitDrink(name, category) {
    return String(category ?? '').toLowerCase() === 'fruity beverage' || /lemonade|cooler/i.test(String(name ?? ''));
}

function findChoice(group, value) {
    return group.choices.find((choice) => choice.value === value) ?? null;
}

// The recipe decides which drinks can change milk or sweetener: only those that contain one.
function recipeUses(recipeNames, group) {
    return group.recipeIngredients.some((ingredient) => recipeNames.has(ingredient));
}

module.exports = { MILK, SWEETENER, MAX_TOPPINGS, DRINK_OPTION_KEYS, foodGroupsFor, isFruitDrink, findChoice, recipeUses };
