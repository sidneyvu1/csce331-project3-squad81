const { test } = require('node:test');
const assert = require('node:assert/strict');

// A small menu with real recipes so milk and sweetener swaps and included toppings can be checked.
const INVENTORY = {
  2: 'Green Tea Leaves', 3: 'Oolong Tea Leaves', 5: 'Black Tea Leaves', 10: 'Non-Dairy Creamer', 14: 'Oat Milk',
  15: 'Cheese Foam', 17: 'Cane Sugar Syrup', 19: 'Honey', 23: 'Peach Syrup', 29: 'Tapioca Pearls', 30: 'Crystal Boba',
  31: 'Honey Jelly', 32: 'Coffee Jelly', 33: 'Lychee Jelly', 34: 'Pudding', 35: 'Halo Halo Topping Mix', 39: 'Napkins'
};
const TOPPINGS = new Set([15, 29, 30, 31, 32, 33, 34, 35]);
const MENU = [
  { menu_item_id: 1, name: 'Classic Pearl Black Milk Tea', category: 'Milky Series', price: '6.00', recipe: [5, 10, 17, 29] },
  { menu_item_id: 2, name: 'Peach Green Tea', category: 'Fruity Beverage', price: '5.50', recipe: [2, 23, 17] },
  { menu_item_id: 3, name: 'Cheese Foam Oolong Tea', category: 'Specialty Drinks', price: '6.50', recipe: [3, 15, 17] },
  { menu_item_id: 4, name: 'Chicken Poppers', category: 'Food', price: '5.95', recipe: [39] },
  { menu_item_id: 5, name: 'Mango Passion Coconut Cooler', category: 'Specialty Drinks', price: '6.75', recipe: [17] }
];

function database({ optionsColumn = true } = {}) {
  const inserted = [];
  const deducted = new Map();
  const client = {
    release() {},
    async query(sql, values) {
      if (sql.includes('information_schema.columns')) return { rows: optionsColumn || values?.[1] !== 'options' ? [{}] : [] };
      if (sql.startsWith('SELECT menu_item_id')) return { rows: MENU.filter((row) => values[0].includes(row.menu_item_id)) };
      if (sql.startsWith('SELECT inventory_id, menu_item_id')) {
        return { rows: MENU.filter((row) => values[0].includes(row.menu_item_id)).flatMap((row) => row.recipe.map((id) => ({ inventory_id: id, menu_item_id: row.menu_item_id, servings_used: '1.00', item_name: INVENTORY[id] }))) };
      }
      if (sql.includes('item_name = ANY')) return { rows: Object.entries(INVENTORY).filter(([, name]) => values[0].includes(name)).map(([id, name]) => ({ inventory_id: Number(id), item_name: name })) };
      if (sql.startsWith('SELECT inventory_id, item_name')) return { rows: values[0].map((id) => ({ inventory_id: id, item_name: INVENTORY[id], category: TOPPINGS.has(id) ? 'Topping' : 'Other', quantity_on_hand: 1000 })) };
      if (sql.startsWith('INSERT INTO orders')) return { rows: [{ order_id: 1 }] };
      if (sql.startsWith('INSERT INTO order_items')) inserted.push({ sql, values });
      if (sql.startsWith('UPDATE inventory')) deducted.set(values[0], values[1]);
      return { rows: [] };
    }
  };
  return { pool: { connect: async () => client }, inserted, deducted };
}

function fresh() {
  delete require.cache[require.resolve('../orderService')];
  return require('../orderService').submitOrder;
}

test('oat milk costs $0.50 more and uses oat milk stock instead of creamer', async () => {
  const db = database();
  await fresh()(db.pool, [{ menu_item_id: 1, quantity: 1, options: { milk: 'Oat milk' } }]);
  assert.equal(db.inserted[0].values[3], '6.50');
  assert.equal(db.deducted.get(14), 1);
  assert.equal(db.deducted.has(10), false);
  assert.match(db.inserted[0].sql, /options/);
  assert.deepEqual(JSON.parse(db.inserted[0].values[8]), { milk: 'Oat milk' });
});

test('milk can only be changed on drinks that contain milk', async () => {
  await assert.rejects(fresh()(database().pool, [{ menu_item_id: 2, quantity: 1, options: { milk: 'Oat milk' } }]), /has no milk to change/);
  await assert.rejects(fresh()(database().pool, [{ menu_item_id: 1, quantity: 1, options: { milk: 'Goat milk' } }]), /valid milk/);
});

test('honey replaces cane sugar, but there is no sweetener to change with 0% sugar', async () => {
  const db = database();
  await fresh()(db.pool, [{ menu_item_id: 2, quantity: 1, options: { sweetener: 'Honey' } }]);
  assert.equal(db.deducted.get(19), 1);
  assert.equal(db.deducted.has(17), false);
  await assert.rejects(fresh()(database().pool, [{ menu_item_id: 2, quantity: 1, sugar_level: '0%', options: { sweetener: 'Honey' } }]), /no sweetener to change/);
});

test('Extra ice is a normal option, but fruit drinks and coolers cannot be hot', async () => {
  const db = database();
  await fresh()(db.pool, [{ menu_item_id: 1, quantity: 1, ice_level: 'Extra' }]);
  assert.equal(db.inserted[0].values[6], 'Extra');
  for (const id of [2, 5]) {
    await assert.rejects(fresh()(database().pool, [{ menu_item_id: id, quantity: 1, ice_level: 'Hot' }]), /only served cold/);
  }
});

test('a drink that already has cheese foam cannot add it again; other drinks can', async () => {
  await assert.rejects(fresh()(database().pool, [{ menu_item_id: 3, quantity: 1, toppings: [15] }]), /already comes with cheese foam/);
  const db = database();
  await fresh()(db.pool, [{ menu_item_id: 1, quantity: 1, toppings: [15] }]);
  assert.equal(db.inserted.length, 1);
});

test('a drink can have at most six toppings', async () => {
  await assert.rejects(fresh()(database().pool, [{ menu_item_id: 1, quantity: 1, toppings: [15, 29, 30, 31, 32, 33, 34] }]), /up to 6 toppings/);
});

test('food has its own options with prices, and nothing else', async () => {
  const db = database();
  await fresh()(db.pool, [{ menu_item_id: 4, quantity: 1, options: { portion: '10 pieces', sauce: 'Spicy mayo' } }]);
  assert.equal(db.inserted[0].values[3], '8.45');
  assert.deepEqual(JSON.parse(db.inserted[0].values[8]), { portion: '10 pieces', sauce: 'Spicy mayo' });
  await assert.rejects(fresh()(database().pool, [{ menu_item_id: 4, quantity: 1, options: { sauce: 'Ketchup' } }]), /valid dipping sauce/);
  await assert.rejects(fresh()(database().pool, [{ menu_item_id: 4, quantity: 1, options: { milk: 'Oat milk' } }]), /cannot be customized that way/);
  await assert.rejects(fresh()(database().pool, [{ menu_item_id: 4, quantity: 1, ice_level: 'Less' }]), /cannot be customized/);
});

test('without the options column, the kitchen still sees the choices in the notes', async () => {
  const db = database({ optionsColumn: false });
  await fresh()(db.pool, [{ menu_item_id: 4, quantity: 1, options: { sauce: 'Honey mustard' } }]);
  assert.doesNotMatch(db.inserted[0].sql, /options/);
  assert.equal(db.inserted[0].values[7], 'Portion: 6 pieces. Sauce: Honey mustard.');
});
