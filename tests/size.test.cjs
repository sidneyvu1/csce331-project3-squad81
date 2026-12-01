const { test } = require('node:test');
const assert = require('node:assert/strict');
const { submitOrder } = require('../orderService');

// Menu item 1 costs $5.00. `withColumn` simulates whether migration 003 (order_items.size) has been applied.
function database(withColumn) {
  const inserted = [];
  const client = {
    release() {},
    async query(sql, values) {
      if (sql.includes('information_schema.columns')) return { rows: withColumn ? [{}] : [] };
      if (sql.startsWith('SELECT menu_item_id')) return { rows: [{ menu_item_id: 1, price: '5.00' }] };
      if (sql.startsWith('INSERT INTO orders')) return { rows: [{ order_id: 1 }] };
      if (sql.startsWith('INSERT INTO order_items')) inserted.push({ sql, values });
      return { rows: [] };
    }
  };
  return { pool: { connect: async () => client, query: client.query }, inserted };
}

// Each test needs a fresh module because the column check is cached per process.
function freshSubmit() {
  delete require.cache[require.resolve('../orderService')];
  return require('../orderService').submitOrder;
}

test('sizes change the unit price: Small -$0.50, Medium unchanged, Large +$0.75', async () => {
  for (const [size, expected] of [['Small', '4.50'], ['Medium', '5.00'], ['Large', '5.75'], [undefined, '5.00']]) {
    const db = database(true);
    await freshSubmit()(db.pool, [{ menu_item_id: 1, quantity: 1, size }]);
    assert.equal(db.inserted[0].values[3], expected, `${size} price`);
  }
});

test('an unknown size is rejected', async () => {
  await assert.rejects(submitOrder(database(true).pool, [{ menu_item_id: 1, quantity: 1, size: 'Huge' }]), /invalid customizations/);
  await assert.rejects(submitOrder(database(true).pool, [{ menu_item_id: 1, quantity: 1, size: '__proto__' }]), /invalid customizations/);
});

test('the size is stored in its own column once the migration is applied', async () => {
  const db = database(true);
  await freshSubmit()(db.pool, [{ menu_item_id: 1, quantity: 1, size: 'Large', notes: 'no straw' }]);
  assert.match(db.inserted[0].sql, /, size\)/);
  assert.equal(db.inserted[0].values.at(-1), 'Large');
  assert.equal(db.inserted[0].values[7], 'no straw');
});

test('before the migration, a non-Medium size is kept in the item notes so orders still work', async () => {
  const db = database(false);
  await freshSubmit()(db.pool, [{ menu_item_id: 1, quantity: 1, size: 'Large', notes: 'no straw' }, { menu_item_id: 1, quantity: 1 }]);
  assert.doesNotMatch(db.inserted[0].sql, /size\)/);
  assert.equal(db.inserted[0].values[7], 'Size: Large. no straw');
  assert.equal(db.inserted[1].values[7], '');
});

// Recipe: menu item 1 uses 4 servings of inventory item 5 per drink.
function inventoryDatabase(onHand) {
  const updates = [];
  const client = {
    release() {},
    async query(sql, values) {
      if (sql.includes('information_schema.columns')) return { rows: [{}] };
      if (sql.startsWith('SELECT menu_item_id')) return { rows: [{ menu_item_id: 1, price: '5.00' }] };
      if (sql.startsWith('SELECT inventory_id, menu_item_id')) return { rows: [{ inventory_id: 5, menu_item_id: 1, servings_used: '4.00' }] };
      if (sql.startsWith('SELECT inventory_id, item_name')) return { rows: [{ inventory_id: 5, item_name: 'Black Tea Leaves', category: 'Tea', quantity_on_hand: onHand }] };
      if (sql.startsWith('INSERT INTO orders')) return { rows: [{ order_id: 1 }] };
      if (sql.startsWith('UPDATE inventory')) updates.push(values);
      return { rows: [] };
    }
  };
  return { pool: { connect: async () => client }, updates };
}

test('a drink uses less or more of each ingredient by size: Small 0.75x, Large 1.25x', async () => {
  for (const [size, quantity, used] of [['Small', 1, 3], ['Medium', 1, 4], ['Large', 1, 5], ['Large', 2, 10], ['Small', 3, 9]]) {
    const db = inventoryDatabase(100);
    await submitOrder(db.pool, [{ menu_item_id: 1, quantity, size }]);
    assert.deepEqual(db.updates, [[5, used]], `${quantity} x ${size}`);
  }
});

test('sizes of the same drink in one order add up before rounding up to whole units', async () => {
  const db = inventoryDatabase(100);
  // 4 x (0.75 + 1 + 1.25) = 12 exactly; floating point noise must not round this up to 13.
  await submitOrder(db.pool, [
    { menu_item_id: 1, quantity: 1, size: 'Small' }, { menu_item_id: 1, quantity: 1 }, { menu_item_id: 1, quantity: 1, size: 'Large' }
  ]);
  assert.deepEqual(db.updates, [[5, 12]]);
});

test('a Large drink can be refused for stock that would cover a Medium', async () => {
  await submitOrder(inventoryDatabase(4).pool, [{ menu_item_id: 1, quantity: 1 }]);
  await assert.rejects(submitOrder(inventoryDatabase(4).pool, [{ menu_item_id: 1, quantity: 1, size: 'Large' }]), { statusCode: 409 });
});

test('a hot drink is stored as the ice level Hot at the same price, and unknown ice levels are still rejected', async () => {
  const db = database(true);
  await freshSubmit()(db.pool, [{ menu_item_id: 1, quantity: 1, ice_level: 'Hot' }]);
  assert.equal(db.inserted[0].values[3], '5.00');
  assert.equal(db.inserted[0].values[6], 'Hot');
  await assert.rejects(submitOrder(database(true).pool, [{ menu_item_id: 1, quantity: 1, ice_level: 'Boiling' }]), /invalid customizations/);
});
