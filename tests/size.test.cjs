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
