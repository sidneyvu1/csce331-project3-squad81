const { test } = require('node:test');
const assert = require('node:assert/strict');
const { submitOrder } = require('../orderService');

// Menu item 1 costs $5.00. `withColumns` simulates migrations 003 and 005 being applied.
function database(withColumns = false) {
  const log = [];
  const client = {
    release() {},
    async query(sql, values) {
      log.push({ sql, values });
      if (sql.includes('information_schema.columns')) return { rows: withColumns ? [{}] : [] };
      if (sql.startsWith('SELECT menu_item_id')) return { rows: [{ menu_item_id: 1, price: '5.00' }] };
      if (sql.startsWith('INSERT INTO orders')) return { rows: [{ order_id: 9 }] };
      return { rows: [] };
    }
  };
  const find = (prefix) => log.filter((entry) => entry.sql.startsWith(prefix));
  return { pool: { connect: async () => client }, find };
}

const staff = (percent) => ({ employeeDiscountPercent: percent });

test('staff can set a drink price by hand; the new price is used and the change is noted for the record', async () => {
  const db = database();
  const order = await submitOrder(db.pool, [{ menu_item_id: 1, quantity: 2, price_override_cents: 300, notes: 'extra pearls' }], 4, null, null, staff());
  const item = db.find('INSERT INTO order_items')[0].values;
  assert.equal(item[3], '3.00');
  assert.equal(item[7], 'extra pearls [Price changed from $5.00 to $3.00]');
  assert.equal(order.subtotal, '6.00');
});

test('a price can be set to zero for a free drink, but not below zero or above $1000', async () => {
  const free = await submitOrder(database().pool, [{ menu_item_id: 1, quantity: 1, price_override_cents: 0 }], 4, null, null, staff());
  assert.equal(free.subtotal, '0.00');
  for (const bad of [-1, 1.5, '300', 100001]) {
    await assert.rejects(
      submitOrder(database().pool, [{ menu_item_id: 1, quantity: 1, price_override_cents: bad }], 4, null, null, staff()),
      /price between/
    );
  }
});

test('the public kiosk route cannot change prices', async () => {
  await assert.rejects(
    submitOrder(database().pool, [{ menu_item_id: 1, quantity: 1, price_override_cents: 1 }]),
    { statusCode: 403 }
  );
});

test('cashier and kiosk orders accept and persist extra sugar', async () => {
  const db = database();
  await submitOrder(db.pool, [{ menu_item_id: 1, quantity: 1, sugar_level: '120%' }]);
  assert.equal(db.find('INSERT INTO order_items')[0].values[5], '120%');
});

test('an employee discount takes a percentage off before tax', async () => {
  // 2 x $5.00 = $10.00; 20% off = $2.00; tax 8.25% of $8.00 = $0.66; total $8.66.
  const order = await submitOrder(database().pool, [{ menu_item_id: 1, quantity: 2 }], 4, null, null, staff(20));
  assert.equal(order.subtotal, '10.00');
  assert.equal(order.employee_discount, '2.00');
  assert.equal(order.tax, '0.66');
  assert.equal(order.total, '8.66');
});

test('a 100% employee discount makes the order free, and discounts stack on manual prices', async () => {
  const free = await submitOrder(database().pool, [{ menu_item_id: 1, quantity: 2 }], 4, null, null, staff(100));
  assert.equal(free.total, '0.00');
  const stacked = await submitOrder(database().pool, [{ menu_item_id: 1, quantity: 1, price_override_cents: 400 }], 4, null, null, staff(50));
  assert.equal(stacked.employee_discount, '2.00');
  assert.equal(stacked.subtotal, '4.00');
});

test('only the preset discount percentages are accepted, and none means no discount', async () => {
  for (const bad of [15, -10, 101, '20']) {
    await assert.rejects(submitOrder(database().pool, [{ menu_item_id: 1, quantity: 1 }], 4, null, null, staff(bad)), /valid employee discount/);
  }
  for (const none of [undefined, null, 0]) {
    const order = await submitOrder(database().pool, [{ menu_item_id: 1, quantity: 1 }], 4, null, null, staff(none));
    assert.equal(order.employee_discount, '0.00');
  }
  // Without staff options (the public route) a discount percentage is never applied.
  const publicOrder = await submitOrder(database().pool, [{ menu_item_id: 1, quantity: 1 }]);
  assert.equal(publicOrder.employee_discount, '0.00');
});

test('the discount is recorded on the order once the migration is applied, and orders still work before it', async () => {
  const before = database(false);
  await submitOrder(before.pool, [{ menu_item_id: 1, quantity: 2 }], 4, null, null, staff(20));
  assert.doesNotMatch(before.find('INSERT INTO orders')[0].sql, /employee_discount/);

  const after = database(true);
  delete require.cache[require.resolve('../orderService')];
  await require('../orderService').submitOrder(after.pool, [{ menu_item_id: 1, quantity: 2 }], 4, null, null, staff(20));
  const insert = after.find('INSERT INTO orders')[0];
  assert.match(insert.sql, /employee_discount/);
  assert.equal(insert.values.at(-1), '2.00');
});

test('kiosk discount codes take a percentage off before tax and are checked on the server', async () => {
  const { findPromoCode } = require('../orderService');
  assert.deepEqual(findPromoCode(' boba15 '), { code: 'BOBA15', percent: 15 });
  assert.equal(findPromoCode('FREEBOBA'), null);
  // 2 x $5.00 = $10.00; 15% off = $1.50; tax 8.25% of $8.50 = $0.70; total $9.20.
  const order = await submitOrder(database().pool, [{ menu_item_id: 1, quantity: 2 }], null, null, { method: 'card' }, null, 'boba15');
  assert.equal(order.promo_discount, '1.50');
  assert.equal(order.promo_code, 'BOBA15');
  assert.equal(order.total, '9.20');
  await assert.rejects(
    submitOrder(database().pool, [{ menu_item_id: 1, quantity: 1 }], null, null, { method: 'card' }, null, 'FREEBOBA'),
    /not valid/
  );
});
