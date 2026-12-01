const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getSignatureStatus, saveSignature, validateSignature, SIGNATURE_UNLOCK_POINTS } = require('../signatureService');

const drink = { name: '  Sunset   Special ', menu_item_id: 1, sugar_level: '50%', ice_level: 'Less', toppings: [3] };

function pool({ earned = 0, tableMissing = false, toppingCategory = 'Topping' } = {}) {
  const log = [];
  return {
    log,
    async query(sql, values) {
      log.push({ sql, values });
      if (sql.includes('SUM(rt.points_delta)')) return { rows: [{ earned: String(earned) }] };
      if (sql.includes('FROM signature_drinks') && tableMissing) throw Object.assign(new Error('missing'), { code: '42P01' });
      if (sql.includes('FROM signature_drinks')) return { rows: [{ name: 'Sunset Special', base_menu_item_id: 1, sugar_level: '50%', ice_level: 'Less', topping_ids: [3], base_name: 'Milk Tea', price: '5.00', size: 'Large' }] };
      if (sql.startsWith('SELECT inventory_id, item_name, category')) return { rows: [{ inventory_id: 3, item_name: 'Tapioca Pearls', category: toppingCategory }] };
      if (sql.startsWith('SELECT inventory_id, item_name')) return { rows: [{ inventory_id: 3, item_name: 'Tapioca Pearls' }] };
      if (sql.startsWith('SELECT menu_item_id')) return { rows: [{ menu_item_id: 1 }] };
      if (sql.startsWith('INSERT INTO signature_drinks')) return { rows: [{ customer_id: 7 }] };
      return { rows: [] };
    }
  };
}

test('signature drinks unlock from lifetime points earned', async () => {
  const locked = await getSignatureStatus(pool({ earned: SIGNATURE_UNLOCK_POINTS - 1 }), '5551234567');
  assert.equal(locked.signature_unlocked, false);
  assert.equal(locked.signature, null);
  const unlocked = await getSignatureStatus(pool({ earned: SIGNATURE_UNLOCK_POINTS }), '5551234567');
  assert.equal(unlocked.signature_unlocked, true);
  assert.equal(unlocked.signature.name, 'Sunset Special');
  assert.equal(unlocked.signature.size, 'Large');
  assert.equal(unlocked.signature.unit_price_cents, 625);
});

test('a missing signature_drinks table keeps rewards lookups working', async () => {
  const status = await getSignatureStatus(pool({ earned: 500, tableMissing: true }), '5551234567');
  assert.equal(status.signature_unlocked, false);
  assert.equal(status.lifetime_points, 500);
});

test('saving requires the unlock threshold and valid input', async () => {
  await assert.rejects(saveSignature(pool({ earned: 10 }), '5551234567', drink), { statusCode: 403 });
  assert.throws(() => validateSignature({ ...drink, name: '   ' }), /name/);
  assert.throws(() => validateSignature({ ...drink, name: 'x'.repeat(31) }), /name/);
  assert.throws(() => validateSignature({ ...drink, sugar_level: '10%' }), /sugar/);
  assert.throws(() => validateSignature({ ...drink, toppings: [1, 1] }), /toppings/);
  assert.throws(() => validateSignature({ ...drink, menu_item_id: '1' }), /base drink/);
});

test('saving normalizes the name and rejects non-topping inventory', async () => {
  const ok = pool({ earned: 300 });
  const saved = await saveSignature(ok, '(555) 123-4567', drink);
  assert.equal(saved.name, 'Sunset Special');
  const insert = ok.log.find((entry) => entry.sql.startsWith('INSERT INTO signature_drinks'));
  assert.deepEqual(insert.values, ['5551234567', 'Sunset Special', 1, '50%', 'Less', [3]]);
  await assert.rejects(saveSignature(pool({ earned: 300, toppingCategory: 'Dairy' }), '5551234567', drink), /not available/);
});

test('a signature drink can be hot', () => {
  assert.equal(validateSignature({ ...drink, ice_level: 'Hot' }).ice, 'Hot');
  assert.throws(() => validateSignature({ ...drink, ice_level: 'Boiling' }), /sugar and ice/);
});
