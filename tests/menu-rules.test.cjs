const { test } = require('node:test');
const assert = require('node:assert/strict');
const { submitOrder } = require('../orderService');
const { toppingPriceCents } = require('../toppingPrices');

// Menu: 1 = a milk tea, 2 = Water, 3 = a blended drink, 4 = Bubble Waffle (Food).
const MENU = [
  { menu_item_id: 1, name: 'Thai Pearl Milk Tea', category: 'Milky Series', price: '6.00' },
  { menu_item_id: 2, name: 'Water', category: 'Water', price: '0.10' },
  { menu_item_id: 3, name: 'Mango Ice Blended W/ Ice Cream', category: 'Ice-Blended', price: '6.50' },
  { menu_item_id: 4, name: 'Bubble Waffle', category: 'Food', price: '5.00' },
  { menu_item_id: 5, name: 'Matcha Ice Blended', category: 'New Matcha', price: '6.50' }
];

function database() {
  const inserted = [];
  const client = {
    release() {},
    async query(sql, values) {
      if (sql.startsWith('SELECT menu_item_id')) return { rows: MENU.filter((row) => values[0].includes(row.menu_item_id)) };
      if (sql.startsWith('SELECT inventory_id, item_name')) return { rows: [{ inventory_id: 9, item_name: 'Pudding', category: 'Topping', quantity_on_hand: 100 }, { inventory_id: 15, item_name: 'Cheese Foam', category: 'Topping', quantity_on_hand: 100 }].filter((row) => values[0].includes(row.inventory_id)) };
      if (sql.startsWith('INSERT INTO orders')) return { rows: [{ order_id: 1 }] };
      if (sql.startsWith('INSERT INTO order_items')) inserted.push(values);
      return { rows: [] };
    }
  };
  return { pool: { connect: async () => client }, inserted };
}

test('2C: water and food are ordered plain, and any customization is refused', async () => {
  const db = database();
  await submitOrder(db.pool, [{ menu_item_id: 2, quantity: 1 }, { menu_item_id: 4, quantity: 2 }]);
  assert.equal(db.inserted.length, 2);
  for (const extra of [{ size: 'Large' }, { sugar_level: '50%' }, { ice_level: 'Less' }, { toppings: [9] }, { notes: 'lemon' }, { ice_level: 'Hot' }]) {
    await assert.rejects(submitOrder(database().pool, [{ menu_item_id: 2, quantity: 1, ...extra }]), /Water cannot be customized/);
    await assert.rejects(submitOrder(database().pool, [{ menu_item_id: 4, quantity: 1, ...extra }]), /Bubble Waffle cannot be customized/);
  }
});

test('4A, 4B: blended drinks cannot be hot or have less or no ice, in any category', async () => {
  for (const id of [3, 5]) {
    for (const ice of ['Hot', 'Less', 'No Ice']) {
      await assert.rejects(submitOrder(database().pool, [{ menu_item_id: id, quantity: 1, ice_level: ice }]), /blended, so it is always served cold with regular ice/);
    }
  }
});

test('1B: a blended drink with less sugar and pudding is fine', async () => {
  const db = database();
  await submitOrder(db.pool, [{ menu_item_id: 3, quantity: 1, sugar_level: '50%', toppings: [9] }]);
  assert.equal(db.inserted[0][3], '7.25');
});

test('2A, 2B: a large Thai milk tea with extra sugar and four toppings, including cheese foam', async () => {
  assert.equal(toppingPriceCents('Cheese Foam'), 100);
  const db = database();
  await submitOrder(db.pool, [{ menu_item_id: 1, quantity: 1, size: 'Large', sugar_level: '120%', toppings: [15, 9] }]);
  // $6.00 + Large $0.75 + Cheese Foam $1.00 + Pudding $0.75
  assert.equal(db.inserted[0][3], '8.50');
  assert.equal(db.inserted[0][5], '120%');
});

test('1C: six hot drinks with no sugar', async () => {
  const db = database();
  await submitOrder(db.pool, [{ menu_item_id: 1, quantity: 6, sugar_level: '0%', ice_level: 'Hot' }]);
  assert.deepEqual([db.inserted[0][2], db.inserted[0][5], db.inserted[0][6]], [6, '0%', 'Hot']);
});
