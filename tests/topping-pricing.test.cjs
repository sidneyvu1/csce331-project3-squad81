const { test } = require('node:test');
const assert = require('node:assert/strict');
const { submitOrder } = require('../orderService');
const { toppingPriceCents } = require('../toppingPrices');

const names = ['Coffee Jelly', 'Crystal Boba', 'Halo Halo Topping Mix', 'Honey Jelly', 'Lychee Jelly', 'Oreo Cookie Crumbs', 'Pudding', 'Tapioca Pearls'];
test('recommended topping prices are configured in cents', () => {
  assert.deepEqual(names.map(toppingPriceCents), [75, 75, 100, 75, 75, 50, 75, 50]);
  assert.equal(toppingPriceCents('Unknown topping'), null);
});

function database(toppingNames) {
  const insertedItems = [];
  const commands = [];
  const client = {
    release() {},
    async query(sql, values) {
      commands.push(sql);
      if (sql.startsWith('SELECT menu_item_id')) return { rows: [{ menu_item_id: 1, price: '5.00' }] };
      if (sql.startsWith('SELECT inventory_id, menu_item_id')) return { rows: [] };
      if (sql.startsWith('SELECT inventory_id, item_name')) return { rows: toppingNames.map((name, index) => ({ inventory_id: index + 1, item_name: name, category: 'Topping', quantity_on_hand: 100 })).filter((row) => values[0].includes(row.inventory_id)) };
      if (sql.startsWith('INSERT INTO orders')) return { rows: [{ order_id: 42 }] };
      if (sql.startsWith('INSERT INTO order_items')) insertedItems.push(values);
      return { rows: [] };
    }
  };
  return { pool: { connect: async () => client }, insertedItems, commands };
}

test('charges all toppings per drink, taxes the subtotal, and saves inclusive unit prices', async () => {
  const db = database(names);
  const order = await submitOrder(db.pool, [
    // Six toppings, the most a drink may have.
    { menu_item_id: 1, quantity: 2, toppings: [1, 2, 3, 4, 5, 6], unit_price: 0 },
    { menu_item_id: 1, quantity: 1, toppings: [] }
  ]);
  // The first six toppings cost $4.50 per drink: 2 × $9.50 + $5 = $24.00.
  assert.equal(order.subtotal, '24.00');
  assert.equal(order.tax, '1.98');
  assert.equal(order.total, '25.98');
  assert.equal(db.insertedItems[0][3], '9.50');
  assert.equal(db.insertedItems[1][3], '5.00');
  assert.equal(JSON.parse(db.insertedItems[0][4])[0].price_cents, 75);
  assert.ok(db.commands.includes('COMMIT'));
});

test('unpriced toppings fail without creating an order', async () => {
  const db = database(['Unknown topping']);
  await assert.rejects(submitOrder(db.pool, [{ menu_item_id: 1, quantity: 1, toppings: [1] }]), /not currently available/);
  assert.ok(db.commands.includes('ROLLBACK'));
  assert.ok(!db.commands.some((sql) => sql.startsWith('INSERT INTO orders')));
});
