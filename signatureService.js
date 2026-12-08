const { OrderRequestError, normalizePhone, SUGAR_LEVELS, ICE_LEVELS, SIZE_PRICE_CENTS, DEFAULT_SIZE, hasColumn, isPlainCategory, isBlendedItem } = require('./orderService');
const { toppingPriceCents } = require('./toppingPrices');

// A member unlocks a signature drink after earning this many points over their lifetime.
// Redeeming points does not count against it.
const SIGNATURE_UNLOCK_POINTS = 200;
const MAX_NAME_LENGTH = 30;
const MAX_TOPPINGS = 5;
const UNDEFINED_TABLE = '42P01';

async function lifetimePoints(pool, phone) {
    const { rows } = await pool.query(
        'SELECT COALESCE(SUM(rt.points_delta), 0) AS earned FROM reward_transactions rt '
        + 'JOIN customers c ON c.customer_id = rt.customer_id WHERE c.phone = $1 AND rt.points_delta > 0;',
        [phone]
    );
    return Number(rows[0]?.earned ?? 0);
}

// signature_drinks.size comes from migrations/004_signature_drink_size.sql; until then every signature drink is Medium.
const hasSignatureSize = (db) => hasColumn(db, 'signature_drinks', 'size');

async function loadSignature(pool, phone) {
    const sizeColumn = await hasSignatureSize(pool);
    const { rows } = await pool.query(
        `SELECT s.name, s.base_menu_item_id, s.sugar_level, s.ice_level, s.topping_ids, ${sizeColumn ? 's.size' : `'${DEFAULT_SIZE}'`} AS size, m.name AS base_name, m.price `
        + 'FROM signature_drinks s JOIN customers c ON c.customer_id = s.customer_id '
        + 'JOIN menu_items m ON m.menu_item_id = s.base_menu_item_id WHERE c.phone = $1;',
        [phone]
    );
    const row = rows[0];
    if (!row) return null;
    const toppings = [];
    if (row.topping_ids.length > 0) {
        const { rows: found } = await pool.query(
            'SELECT inventory_id, item_name FROM inventory WHERE inventory_id = ANY($1) ORDER BY item_name;',
            [row.topping_ids]
        );
        for (const topping of found) {
            toppings.push({ inventory_id: topping.inventory_id, name: topping.item_name, price_cents: toppingPriceCents(topping.item_name) });
        }
    }
    return {
        name: row.name,
        menu_item_id: row.base_menu_item_id,
        base_name: row.base_name,
        size: row.size ?? DEFAULT_SIZE,
        sugar_level: row.sugar_level,
        ice_level: row.ice_level,
        toppings,
        unit_price_cents: Math.round(Number(row.price) * 100) + SIZE_PRICE_CENTS[row.size ?? DEFAULT_SIZE] + toppings.reduce((total, topping) => total + (topping.price_cents ?? 0), 0)
    };
}

// Never throws for a missing table, so rewards lookups keep working before the migration is applied.
async function getSignatureStatus(pool, rawPhone) {
    const phone = normalizePhone(rawPhone);
    const earned = await lifetimePoints(pool, phone);
    const unlocked = earned >= SIGNATURE_UNLOCK_POINTS;
    let signature = null;
    let available = true;
    let sizeSupported = false;
    if (unlocked) {
        try {
            signature = await loadSignature(pool, phone);
            sizeSupported = await hasSignatureSize(pool);
        } catch (error) {
            if (error.code !== UNDEFINED_TABLE) throw error;
            available = false;
        }
    }
    return {
        lifetime_points: earned,
        signature_unlock_points: SIGNATURE_UNLOCK_POINTS,
        signature_unlocked: unlocked && available,
        signature_size_supported: sizeSupported,
        signature
    };
}

function validateSignature(raw) {
    const name = String(raw?.name ?? '').trim().replace(/\s+/g, ' ');
    if (name.length < 1 || name.length > MAX_NAME_LENGTH) {
        throw new OrderRequestError(`Give your drink a name of 1 to ${MAX_NAME_LENGTH} characters.`);
    }
    const menuItemId = raw?.menu_item_id;
    if (!Number.isSafeInteger(menuItemId) || menuItemId <= 0) throw new OrderRequestError('Choose a base drink.');
    const sugar = raw?.sugar_level ?? '100%';
    const ice = raw?.ice_level ?? 'Regular';
    if (!SUGAR_LEVELS.has(sugar) || !ICE_LEVELS.has(ice)) throw new OrderRequestError('Choose valid sugar and ice levels.');
    const size = raw?.size ?? DEFAULT_SIZE;
    if (!Object.hasOwn(SIZE_PRICE_CENTS, size)) throw new OrderRequestError('Choose a valid size.');
    const toppings = raw?.toppings ?? [];
    if (!Array.isArray(toppings) || toppings.length > MAX_TOPPINGS
        || toppings.some((id) => !Number.isSafeInteger(id) || id <= 0) || new Set(toppings).size !== toppings.length) {
        throw new OrderRequestError(`Choose up to ${MAX_TOPPINGS} different toppings.`);
    }
    return { name, menuItemId, sugar, ice, size, toppings };
}

async function saveSignature(pool, rawPhone, rawDrink) {
    const phone = normalizePhone(rawPhone);
    const drink = validateSignature(rawDrink);
    if (await lifetimePoints(pool, phone) < SIGNATURE_UNLOCK_POINTS) {
        throw new OrderRequestError(`Earn ${SIGNATURE_UNLOCK_POINTS} rewards points to unlock a signature drink.`, 403);
    }
    const { rows: menu } = await pool.query('SELECT menu_item_id, name, category FROM menu_items WHERE menu_item_id = $1;', [drink.menuItemId]);
    if (!menu.length) throw new OrderRequestError('That base drink is not on the menu.');
    if (isPlainCategory(menu[0].category)) throw new OrderRequestError(`${menu[0].name} cannot be a signature drink.`);
    if (isBlendedItem(menu[0].name, menu[0].category) && drink.ice !== 'Regular') {
        throw new OrderRequestError(`${menu[0].name} is blended, so it is always served cold with regular ice.`);
    }
    if (drink.toppings.length > 0) {
        const { rows: found } = await pool.query(
            'SELECT inventory_id, item_name, category FROM inventory WHERE inventory_id = ANY($1);',
            [drink.toppings]
        );
        const valid = found.length === drink.toppings.length
            && found.every((topping) => topping.category === 'Topping' && toppingPriceCents(topping.item_name) !== null);
        if (!valid) throw new OrderRequestError('One of the selected toppings is not available.');
    }
    const sizeColumn = await hasSignatureSize(pool);
    const { rows } = await pool.query(
        `INSERT INTO signature_drinks (customer_id, name, base_menu_item_id, sugar_level, ice_level, topping_ids${sizeColumn ? ', size' : ''}) `
        + `SELECT customer_id, $2, $3, $4, $5, $6${sizeColumn ? ', $7' : ''} FROM customers WHERE phone = $1 `
        + 'ON CONFLICT (customer_id) DO UPDATE SET name = EXCLUDED.name, base_menu_item_id = EXCLUDED.base_menu_item_id, '
        + `sugar_level = EXCLUDED.sugar_level, ice_level = EXCLUDED.ice_level, topping_ids = EXCLUDED.topping_ids${sizeColumn ? ', size = EXCLUDED.size' : ''}, `
        + 'updated_at = CURRENT_TIMESTAMP RETURNING customer_id;',
        [phone, drink.name, drink.menuItemId, drink.sugar, drink.ice, drink.toppings, ...(sizeColumn ? [drink.size] : [])]
    );
    if (!rows.length) throw new OrderRequestError('No rewards account was found for that phone number.', 404);
    return loadSignature(pool, phone);
}

async function deleteSignature(pool, rawPhone) {
    const phone = normalizePhone(rawPhone);
    await pool.query(
        'DELETE FROM signature_drinks WHERE customer_id = (SELECT customer_id FROM customers WHERE phone = $1);',
        [phone]
    );
}

module.exports = { SIGNATURE_UNLOCK_POINTS, getSignatureStatus, saveSignature, deleteSignature, validateSignature };
