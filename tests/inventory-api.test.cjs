const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function api(query) {
  const routes = {};
  const app = { use() {}, get(path, ...handlers) { routes[`GET ${path}`] = handlers.at(-1); }, patch(path, ...handlers) { routes[`PATCH ${path}`] = handlers.at(-1); }, post() {}, delete() {}, listen() {} };
  const express = Object.assign(() => app, { static() {}, json() {} });
  vm.runInNewContext(fs.readFileSync(require.resolve('../index.js'), 'utf8'), {
    require(name) {
      if (name === 'express') return express;
      if (name === 'pg') return { Pool: function () { this.query = query; } };
      if (name === 'dotenv') return { config() {} };
      return require(name.startsWith('./') ? `.${name}` : name);
    },
    process: { env: {}, on() {} }, __dirname: __dirname, console: { error() {} }
  });
  return routes;
}
function response() {
  return { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
}

test('inventory GET returns database stock and thresholds', async () => {
  const rows = [{ inventory_id: 1, quantity_on_hand: 12, reorder_threshold: 20 }];
  const routes = api(async (sql) => { assert.match(sql, /reorder_threshold/); return { rows }; });
  const res = response();
  await routes['GET /api/inventory']({}, res);
  assert.equal(res.body.inventory, rows);
});

test('PATCH rejects invalid quantities without querying the database', async () => {
  const routes = api(() => { throw new Error('Must not query'); });
  for (const quantity of [-1, 1.5, '12', null, 2147483648]) {
    const res = response();
    await routes['PATCH /api/inventory/:id']({ params: { id: '1' }, body: { quantity_on_hand: quantity, expected_quantity: 10 } }, res);
    assert.equal(res.code, 400);
  }
});

test('PATCH supports zero stock and uses optimistic concurrency', async () => {
  const routes = api(async (sql, values) => {
    assert.match(sql, /AND quantity_on_hand = \$3/);
    assert.deepEqual(Array.from(values), [0, 1, 10]);
    return { rows: [{ inventory_id: 1, quantity_on_hand: 0 }] };
  });
  const res = response();
  await routes['PATCH /api/inventory/:id']({ params: { id: '1' }, body: { quantity_on_hand: 0, expected_quantity: 10 } }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.item.quantity_on_hand, 0);
});

test('PATCH reports concurrent changes and database failures', async () => {
  for (const [query, code] of [[async () => ({ rows: [] }), 409], [async () => { throw new Error('Database unavailable'); }, 500]]) {
    const routes = api(query);
    const res = response();
    await routes['PATCH /api/inventory/:id']({ params: { id: '1' }, body: { quantity_on_hand: 5, expected_quantity: 10 } }, res);
    assert.equal(res.code, code);
  }
});

test('inventory items can be renamed, but not to a duplicate or empty name', async () => {
  const calls = [];
  const routes = api(async (sql, values) => {
    calls.push(sql);
    if (sql.startsWith('SELECT inventory_id, item_name, category FROM inventory')) return { rows: [{ inventory_id: 1, item_name: 'Oat Milk', category: 'Milk' }] };
    if (sql.startsWith('SELECT 1 FROM inventory')) return { rows: values[0] === 'Fresh Milk' ? [{}] : [] };
    if (sql.startsWith('UPDATE inventory SET item_name')) return { rows: [{ inventory_id: 1, item_name: values[0] }] };
    return { rows: [] };
  });
  const rename = async (item_name) => {
    const res = response();
    await routes['PATCH /api/inventory/:id/name']({ params: { id: '1' }, body: { item_name } }, res);
    return res;
  };
  const ok = await rename('  Barista   Oat Milk ');
  assert.equal(ok.code, 200);
  assert.equal(ok.body.item.item_name, 'Barista Oat Milk');
  assert.equal((await rename('Fresh Milk')).code, 409);
  assert.equal((await rename('   ')).code, 400);
  assert.equal((await rename('x'.repeat(61))).code, 400);
});

test('a priced topping cannot be renamed to a name with no price', async () => {
  const routes = api(async (sql) => {
    if (sql.startsWith('SELECT inventory_id, item_name, category FROM inventory')) return { rows: [{ inventory_id: 15, item_name: 'Cheese Foam', category: 'Topping' }] };
    throw new Error('Must not update');
  });
  const res = response();
  await routes['PATCH /api/inventory/:id/name']({ params: { id: '15' }, body: { item_name: 'Cream Cloud' } }, res);
  assert.equal(res.code, 409);
  assert.match(res.body.error, /priced by its name/);
});
