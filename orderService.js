const SUGAR_LEVELS = new Set(['120%', '100%', '70%', '50%', '30%', '0%']);
// 'Hot' means the drink is served hot with no ice. It lives in the ice level so no schema change is needed.
const ICE_LEVELS = new Set(['Extra', 'Regular', 'Less', 'No Ice', 'Hot']);
// Drink sizes: price change in cents relative to the menu price (Medium).
const SIZE_PRICE_CENTS = { Small: -50, Medium: 0, Large: 75 };
const DEFAULT_SIZE = 'Medium';
// Drink recipes use more or less of every ingredient by size. Toppings are one scoop per drink at every size.
const SIZE_INGREDIENT_FACTOR = { Small: 0.75, Medium: 1, Large: 1.25 };
// Staff-only tools on the cashier screen: employee discounts (percent off the order) and manual drink prices.
const EMPLOYEE_DISCOUNT_PERCENTS = [10, 20, 30, 50, 100];
const MAX_PRICE_OVERRIDE_CENTS = 100000;
// Drinks in these menu categories cannot be customized (no size, sugar, ice, toppings or notes).
const NO_CUSTOMIZATION_CATEGORIES = new Set(['water', 'food']);
const isPlainCategory = (category) => NO_CUSTOMIZATION_CATEGORIES.has(String(category ?? '').toLowerCase());
// Blended drinks (slushies, smoothies, ice blended) are always served cold with regular ice.
const isBlendedItem = (name, category) => String(category ?? '').toLowerCase() === 'ice-blended'
    || /ice[ -]?blended|smoothie|slush/i.test(String(name ?? ''));
// Discount codes customers can type at the kiosk: percent off the order before tax.
const PROMO_CODES = new Map([['WELCOME10', 10], ['BOBA15', 15], ['STUDENT20', 20]]);
function findPromoCode(raw) {
    const code = String(raw ?? '').trim().toUpperCase();
    return PROMO_CODES.has(code) ? { code, percent: PROMO_CODES.get(code) } : null;
}
const TAX_RATE = 0.0825;
// Rewards: 1 point per whole dollar spent before tax. 100 points make the cheapest drink free.
const POINTS_PER_DOLLAR = 1;
const REDEEM_POINTS = 100;
const { toppingPriceCents } = require('./toppingPrices');
const { MILK, SWEETENER, MAX_TOPPINGS, DRINK_OPTION_KEYS, foodGroupsFor, isFruitDrink, findChoice, recipeUses } = require('./menuRules');

// The price from the menu, size and toppings, before any manual change by staff.
function listPriceCents(item, menuPrices, inventoryById) {
    return menuPrices.get(item.menuItemId) + SIZE_PRICE_CENTS[item.size ?? DEFAULT_SIZE] + (item.optionsPriceCents ?? 0) + item.toppings.reduce((total, id) => {
        const price = toppingPriceCents(inventoryById.get(id).item_name);
        if (price === null) throw new OrderRequestError('A selected topping is not currently available for purchase.');
        return total + price;
    }, 0);
}

// A manual price from staff replaces the whole price of one drink.
function itemPriceCents(item, menuPrices, inventoryById) {
    const listed = listPriceCents(item, menuPrices, inventoryById);
    return item.priceOverrideCents ?? listed;
}

class OrderRequestError extends Error {
    constructor(message, statusCode = 400) {
        super(message);
        this.statusCode = statusCode;
    }
}

function normalizePhone(raw) {
    const digits = String(raw ?? '').replace(/\D/g, '');
    const normalized = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
    if (normalized.length !== 10) throw new OrderRequestError('Enter a 10-digit phone number, including the area code.');
    return normalized;
}

function validateEmployeeDiscount(percent) {
    if (percent === undefined || percent === null || percent === 0) return 0;
    if (!EMPLOYEE_DISCOUNT_PERCENTS.includes(percent)) {
        throw new OrderRequestError('Choose a valid employee discount.');
    }
    return percent;
}

function validateRewardsRequest(rewards) {
    if (!rewards || (!rewards.phone && !rewards.redeem)) return null;
    if (rewards.redeem && !rewards.phone) throw new OrderRequestError('A rewards phone number is required to redeem points.');
    return { phone: normalizePhone(rewards.phone), redeem: rewards.redeem === true };
}

const PAYMENT_METHODS = ['card', 'counter', 'rewards'];

// The kiosk reports how the customer chose to pay. Card details never reach the server
// (payment is a clearly labelled demo), so the server only records the method and decides
// the paid status itself instead of trusting the browser.
function validatePaymentRequest(payment) {
    if (!payment) return null;
    if (!PAYMENT_METHODS.includes(payment.method)) {
        throw new OrderRequestError('Choose a valid payment method.');
    }
    return { method: payment.method };
}

function resolvePayment(payment, totalCents) {
    if (!payment) return null;
    if (totalCents === 0) return { paymentType: 'Rewards', isPaid: true };
    if (payment.method === 'rewards') {
        throw new OrderRequestError('Rewards can only cover an order with nothing left to pay.');
    }
    return payment.method === 'card'
        ? { paymentType: 'Card', isPaid: true }
        : { paymentType: 'Counter', isPaid: false };
}

// Extra choices arrive as { key: "value" }: a few short text values, nothing nested.
function validOptionsShape(options) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) return false;
    const entries = Object.entries(options);
    return entries.length <= 6 && entries.every(([key, value]) => (
        /^[a-z]{1,20}$/.test(key) && typeof value === 'string' && value.length > 0 && value.length <= 40
    ));
}

function validateOrderItems(items, allowPriceOverride = false) {
    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
        throw new OrderRequestError('An order must contain between 1 and 100 items.');
    }

    return items.map((item) => {
        if (
            !item ||
            !Number.isSafeInteger(item.menu_item_id) ||
            item.menu_item_id <= 0 ||
            !Number.isSafeInteger(item.quantity) ||
            item.quantity <= 0 ||
            item.quantity > 1000
        ) {
            throw new OrderRequestError('Each item must have a valid menu item ID and quantity.');
        }

        if (
            (item.sugar_level !== undefined && !SUGAR_LEVELS.has(item.sugar_level)) ||
            (item.ice_level !== undefined && !ICE_LEVELS.has(item.ice_level)) ||
            (item.size !== undefined && !Object.hasOwn(SIZE_PRICE_CENTS, item.size)) ||
            (item.options !== undefined && !validOptionsShape(item.options)) ||
            (item.notes !== undefined && typeof item.notes !== 'string') ||
            (item.toppings !== undefined && (
                !Array.isArray(item.toppings) ||
                item.toppings.some((id) => !Number.isSafeInteger(id) || id <= 0) ||
                new Set(item.toppings).size !== item.toppings.length
            ))
        ) {
            throw new OrderRequestError('An item has invalid customizations.');
        }

        let priceOverrideCents = null;
        if (item.price_override_cents !== undefined && item.price_override_cents !== null) {
            if (!allowPriceOverride) throw new OrderRequestError('Only staff can change a drink price.', 403);
            if (!Number.isSafeInteger(item.price_override_cents) || item.price_override_cents < 0
                || item.price_override_cents > MAX_PRICE_OVERRIDE_CENTS) {
                throw new OrderRequestError('Enter a drink price between $0.00 and $1000.00.');
            }
            priceOverrideCents = item.price_override_cents;
        }

        return {
            menuItemId: item.menu_item_id,
            quantity: item.quantity,
            priceOverrideCents,
            options: item.options || {},
            customized: item.size !== undefined || item.sugar_level !== undefined || item.ice_level !== undefined
                || (Array.isArray(item.toppings) && item.toppings.length > 0)
                || (typeof item.notes === 'string' && item.notes.trim() !== ''),
            sugarLevel: item.sugar_level || '100%',
            iceLevel: item.ice_level || 'Regular',
            size: item.size || DEFAULT_SIZE,
            toppings: item.toppings || [],
            notes: item.notes || ''
        };
    });
}

async function loadMenu(client, items) {
    const menuItemIds = [...new Set(items.map((item) => item.menuItemId))];
    const { rows } = await client.query(
        'SELECT menu_item_id, name, category, price FROM menu_items WHERE menu_item_id = ANY($1::int[]);',
        [menuItemIds]
    );
    const menuPrices = new Map(
        rows.map((row) => [row.menu_item_id, Math.round(Number(row.price) * 100)])
    );

    if (menuPrices.size !== menuItemIds.length) {
        throw new OrderRequestError('The order contains a menu item that does not exist.');
    }

    return { menuPrices, menuById: new Map(rows.map((row) => [row.menu_item_id, row])) };
}

// Recipes, with ingredient names so milk and sweetener can be swapped and included toppings recognised.
async function loadRecipes(client, items) {
    const menuItemIds = [...new Set(items.map((item) => item.menuItemId))];
    const { rows } = await client.query(
        'SELECT inventory_id, menu_item_id, servings_used, (SELECT item_name FROM inventory i WHERE i.inventory_id = menu_item_ingredients.inventory_id) AS item_name FROM menu_item_ingredients WHERE menu_item_id = ANY($1::int[]);',
        [menuItemIds]
    );
    const recipesByMenu = new Map();
    for (const row of rows) {
        if (!recipesByMenu.has(row.menu_item_id)) recipesByMenu.set(row.menu_item_id, []);
        recipesByMenu.get(row.menu_item_id).push(row);
    }
    return recipesByMenu;
}

// Checks every item's choices against what its menu item allows, works out option prices,
// and notes which recipe ingredients to swap (for example oat milk instead of creamer).
async function applyMenuRules(client, items, menuById, recipesByMenu) {
    const substitutes = new Set();
    for (const item of items) {
        const { name, category } = menuById.get(item.menuItemId);
        const recipeNames = new Set((recipesByMenu.get(item.menuItemId) || []).map((row) => row.item_name).filter(Boolean));
        const options = item.options;
        item.recipeNames = recipeNames;
        item.optionsPriceCents = 0;
        item.resolvedOptions = {};

        if (isPlainCategory(category)) {
            // Water and food: no drink options. Food may have its own option groups (flavor, sauce, portion).
            if (item.customized) throw new OrderRequestError(`${name} cannot be customized.`);
            const groups = foodGroupsFor(name);
            for (const key of Object.keys(options)) {
                const group = groups.find((candidate) => candidate.key === key);
                if (!group) throw new OrderRequestError(`${name} cannot be customized that way.`);
                if (!findChoice(group, options[key])) throw new OrderRequestError(`Choose a valid ${group.label.toLowerCase()} for ${name}.`);
            }
            for (const group of groups) {
                const choice = findChoice(group, options[group.key] ?? group.default);
                item.resolvedOptions[group.key] = choice.value;
                item.optionsPriceCents += choice.priceCents;
            }
            item.sugarLevel = '0%';
            continue;
        }

        if (isBlendedItem(name, category) && item.iceLevel !== 'Regular') {
            throw new OrderRequestError(`${name} is blended, so it is always served cold with regular ice.`);
        }
        if (isFruitDrink(name, category) && item.iceLevel === 'Hot') {
            throw new OrderRequestError(`${name} is a fruit drink, so it is only served cold.`);
        }
        if (item.toppings.length > MAX_TOPPINGS) {
            throw new OrderRequestError(`Choose up to ${MAX_TOPPINGS} toppings per drink.`);
        }
        for (const key of Object.keys(options)) {
            if (!DRINK_OPTION_KEYS.has(key)) throw new OrderRequestError(`${name} cannot be customized that way.`);
        }
        if (options.milk !== undefined) {
            if (!recipeUses(recipeNames, MILK)) throw new OrderRequestError(`${name} has no milk to change.`);
            const choice = findChoice(MILK, options.milk);
            if (!choice) throw new OrderRequestError('Choose a valid milk.');
            if (choice.value !== MILK.default) {
                item.resolvedOptions.milk = choice.value;
                item.optionsPriceCents += choice.priceCents;
                item.milkSubstitute = choice.inventory;
                substitutes.add(choice.inventory);
            }
        }
        if (options.sweetener !== undefined) {
            if (!recipeUses(recipeNames, SWEETENER)) throw new OrderRequestError(`${name} has no sweetener to change.`);
            const choice = findChoice(SWEETENER, options.sweetener);
            if (!choice) throw new OrderRequestError('Choose a valid sweetener.');
            if (choice.value !== SWEETENER.default) {
                if (item.sugarLevel === '0%') throw new OrderRequestError('With no sugar, there is no sweetener to change.');
                item.resolvedOptions.sweetener = choice.value;
                item.optionsPriceCents += choice.priceCents;
                item.sweetenerSubstitute = choice.inventory;
                substitutes.add(choice.inventory);
            }
        }
    }

    if (substitutes.size > 0) {
        const { rows } = await client.query('SELECT inventory_id, item_name FROM inventory WHERE item_name = ANY($1);', [[...substitutes]]);
        const idByName = new Map(rows.map((row) => [row.item_name, row.inventory_id]));
        for (const item of items) {
            if (item.milkSubstitute) item.milkInventoryId = idByName.get(item.milkSubstitute);
            if (item.sweetenerSubstitute) item.sweetenerInventoryId = idByName.get(item.sweetenerSubstitute);
            if ((item.milkSubstitute && !item.milkInventoryId) || (item.sweetenerSubstitute && !item.sweetenerInventoryId)) {
                throw new OrderRequestError('That ingredient is not available right now.', 409);
            }
        }
    }
}

// Runs after toppings are loaded: a drink that already comes with cheese foam cannot add it again.
function checkIncludedToppings(items, inventoryById, menuById) {
    for (const item of items) {
        for (const toppingId of item.toppings) {
            const toppingName = inventoryById.get(toppingId)?.item_name;
            if (toppingName && item.recipeNames?.has(toppingName) && toppingName.toLowerCase() === 'cheese foam') {
                throw new OrderRequestError(`${menuById.get(item.menuItemId).name} already comes with cheese foam.`);
            }
        }
    }
}

async function loadAndLockInventory(client, items, recipesByMenu) {
    const inventoryRequirements = new Map();
    const add = (inventoryId, quantity) => inventoryRequirements.set(inventoryId, (inventoryRequirements.get(inventoryId) || 0) + quantity);

    for (const item of items) {
        const factor = item.quantity * SIZE_INGREDIENT_FACTOR[item.size ?? DEFAULT_SIZE];
        for (const recipe of recipesByMenu.get(item.menuItemId) || []) {
            let inventoryId = recipe.inventory_id;
            if (item.milkInventoryId && MILK.recipeIngredients.includes(recipe.item_name)) inventoryId = item.milkInventoryId;
            if (item.sweetenerInventoryId && SWEETENER.recipeIngredients.includes(recipe.item_name)) inventoryId = item.sweetenerInventoryId;
            add(inventoryId, Number(recipe.servings_used) * factor);
        }
        for (const toppingId of item.toppings) add(toppingId, item.quantity);
    }

    const inventoryIds = [...inventoryRequirements.keys()];
    if (inventoryIds.length === 0) {
        return { inventoryById: new Map(), inventoryRequirements };
    }

    const { rows: inventoryRows } = await client.query(
        'SELECT inventory_id, item_name, category, quantity_on_hand FROM inventory WHERE inventory_id = ANY($1::int[]) ORDER BY inventory_id FOR UPDATE;',
        [inventoryIds]
    );
    const inventoryById = new Map(
        inventoryRows.map((row) => [row.inventory_id, row])
    );

    if (inventoryById.size !== inventoryIds.length) {
        throw new Error('A recipe references an inventory item that does not exist.');
    }

    const selectedToppingIds = new Set(items.flatMap((item) => item.toppings));
    for (const toppingId of selectedToppingIds) {
        if (inventoryById.get(toppingId).category !== 'Topping') {
            throw new OrderRequestError('The order contains an invalid topping.');
        }
    }

    for (const inventoryId of inventoryIds) {
        const exactRequired = inventoryRequirements.get(inventoryId);
        if (!Number.isFinite(exactRequired) || exactRequired <= 0) {
            throw new Error('A recipe has an invalid inventory quantity.');
        }

        // Round off floating point noise (for example 2.0000000000000004) before rounding up to whole units.
        const quantityRequired = Math.ceil(Number(exactRequired.toFixed(6)));
        const inventoryItem = inventoryById.get(inventoryId);
        if (inventoryItem.quantity_on_hand < quantityRequired) {
            throw new OrderRequestError(
                `Not enough ${inventoryItem.item_name} in stock to complete this order.`,
                409
            );
        }
        inventoryRequirements.set(inventoryId, quantityRequired);
    }

    return { inventoryById, inventoryRequirements };
}

async function deductInventory(client, inventoryRequirements) {
    for (const [inventoryId, quantity] of inventoryRequirements) {
        await client.query(
            'UPDATE inventory SET quantity_on_hand = quantity_on_hand - $2 WHERE inventory_id = $1;',
            [inventoryId, quantity]
        );
    }
}

function calculateOrderTotals(items, menuPrices, inventoryById, redeemReward = false, employeeDiscountPercent = 0, promoPercent = 0) {
    const subtotalCents = items.reduce(
        (total, item) => total + itemPriceCents(item, menuPrices, inventoryById) * item.quantity,
        0
    );
    if (subtotalCents > 99999999) {
        throw new OrderRequestError('The order total exceeds the supported limit.');
    }

    // Redeeming makes one unit of the cheapest drink (toppings included) free.
    const discountCents = redeemReward
        ? Math.min(...items.map((item) => itemPriceCents(item, menuPrices, inventoryById)))
        : 0;
    // An employee discount takes a percentage off what is left after any reward.
    const employeeDiscountCents = Math.round((subtotalCents - discountCents) * employeeDiscountPercent / 100);
    // A kiosk discount code takes its percentage off what is left after any reward.
    const promoDiscountCents = Math.round((subtotalCents - discountCents - employeeDiscountCents) * promoPercent / 100);
    const taxableCents = subtotalCents - discountCents - employeeDiscountCents - promoDiscountCents;
    const taxCents = Math.round(taxableCents * TAX_RATE);
    return {
        subtotalCents,
        discountCents,
        employeeDiscountCents,
        promoDiscountCents,
        taxCents,
        totalCents: taxableCents + taxCents,
        pointsEarned: Math.floor(taxableCents / 100) * POINTS_PER_DOLLAR,
        numberOfDrinks: items.reduce((total, item) => total + item.quantity, 0)
    };
}

// Finds or creates the customer and locks the row so concurrent orders cannot double-spend points.
async function lockCustomer(client, phone) {
    await client.query('INSERT INTO customers (phone, points) VALUES ($1, 0) ON CONFLICT (phone) DO NOTHING;', [phone]);
    const { rows } = await client.query('SELECT customer_id, points FROM customers WHERE phone = $1 FOR UPDATE;', [phone]);
    return rows[0];
}

async function applyRewards(client, customer, orderId, totals, redeem) {
    const redeemed = redeem ? REDEEM_POINTS : 0;
    const balance = customer.points - redeemed + totals.pointsEarned;
    await client.query('UPDATE customers SET points = $2 WHERE customer_id = $1;', [customer.customer_id, balance]);
    if (redeemed > 0) {
        await client.query(
            "INSERT INTO reward_transactions (customer_id, order_id, points_delta, reason) VALUES ($1, $2, $3, 'redeem');",
            [customer.customer_id, orderId, -redeemed]
        );
    }
    if (totals.pointsEarned > 0) {
        await client.query(
            "INSERT INTO reward_transactions (customer_id, order_id, points_delta, reason) VALUES ($1, $2, $3, 'earn');",
            [customer.customer_id, orderId, totals.pointsEarned]
        );
    }
    return { redeemed, balance };
}

async function getRewardsBalance(pool, rawPhone) {
    const phone = normalizePhone(rawPhone);
    const { rows } = await pool.query('SELECT points FROM customers WHERE phone = $1;', [phone]);
    const points = rows[0]?.points ?? 0;
    return { points, redeem_points: REDEEM_POINTS, can_redeem: points >= REDEEM_POINTS };
}

async function insertOrder(client, totals, employeeId, customerId = null, payment = null) {
    // The discount column comes from migrations/005_order_employee_discount.sql.
    const discountColumn = await hasColumn(client, 'orders', 'employee_discount');
    // Without payment info (staff orders) the column defaults apply: Card, paid.
    const { rows } = await client.query(
        `INSERT INTO orders (order_time, employee_id, total, number_of_drinks, tax, kitchen_status, customer_id, payment_type, is_paid${discountColumn ? ', employee_discount' : ''}) VALUES (CURRENT_TIMESTAMP, $4, $1, $2, $3, 'pending', $5, COALESCE($6, 'Card'), COALESCE($7, TRUE)${discountColumn ? ', $8' : ''}) RETURNING order_id;`,
        [
            (totals.totalCents / 100).toFixed(2),
            totals.numberOfDrinks,
            (totals.taxCents / 100).toFixed(2),
            employeeId,
            customerId,
            payment?.paymentType ?? null,
            payment?.isPaid ?? null,
            ...(discountColumn ? [(totals.employeeDiscountCents / 100).toFixed(2)] : [])
        ]
    );
    return rows[0].order_id;
}

// Optional columns come from later migrations. A positive answer is cached for the life of the process;
// a negative one is rechecked every 30 seconds so applying a migration needs no restart.
const columnCache = new Map();
async function hasColumn(db, table, column) {
    const key = `${table}.${column}`;
    const cached = columnCache.get(key);
    if (cached && (cached.value || Date.now() - cached.checkedAt < 30_000)) return cached.value;
    const { rows } = await db.query(
        'SELECT 1 FROM information_schema.columns WHERE table_name = $1 AND column_name = $2 LIMIT 1;',
        [table, column]
    );
    columnCache.set(key, { value: rows.length > 0, checkedAt: Date.now() });
    return rows.length > 0;
}

// order_items.size comes from migrations/003_order_item_size.sql.
const hasSizeColumn = (db) => hasColumn(db, 'order_items', 'size');

async function insertOrderItems(client, orderId, items, menuPrices, inventoryById) {
    const sizeColumn = await hasSizeColumn(client);
    // order_items.options comes from migrations/008_order_item_options.sql.
    const optionsColumn = await hasColumn(client, 'order_items', 'options');
    for (const item of items) {
        const toppingList = item.toppings.map((id) => {
            const topping = inventoryById.get(id);
            return { inventory_id: topping.inventory_id, name: topping.item_name, price_cents: toppingPriceCents(topping.item_name) };
        });

        // Without the size column, keep the size visible to the kitchen by putting it in the notes.
        let notes = sizeColumn || item.size === DEFAULT_SIZE ? item.notes : `Size: ${item.size}. ${item.notes}`.trim();
        if (item.priceOverrideCents !== null) {
            const listed = listPriceCents(item, menuPrices, inventoryById);
            notes = `${notes} [Price changed from $${(listed / 100).toFixed(2)} to $${(item.priceOverrideCents / 100).toFixed(2)}]`.trim();
        }
        const optionEntries = Object.entries(item.resolvedOptions || {});
        // Without the options column, the kitchen still sees the choices in the notes.
        if (!optionsColumn && optionEntries.length > 0) {
            notes = `${optionEntries.map(([key, value]) => `${key[0].toUpperCase()}${key.slice(1)}: ${value}.`).join(' ')} ${notes}`.trim();
        }
        const columns = ['order_id', 'menu_item_id', 'quantity', 'unit_price', 'toppings', 'sugar_level', 'ice_level', 'notes'];
        const values = [
            orderId,
            item.menuItemId,
            item.quantity,
            (itemPriceCents(item, menuPrices, inventoryById) / 100).toFixed(2),
            JSON.stringify(toppingList),
            item.sugarLevel,
            item.iceLevel,
            notes
        ];
        if (optionsColumn) { columns.push('options'); values.push(optionEntries.length > 0 ? JSON.stringify(item.resolvedOptions) : null); }
        if (sizeColumn) { columns.push('size'); values.push(item.size); }
        await client.query(
            `INSERT INTO order_items (${columns.join(', ')}) VALUES (${values.map((_, index) => `$${index + 1}`).join(', ')});`,
            values
        );
    }
}

// staffOptions is set only for orders from a signed-in staff member: { employeeDiscountPercent }.
// rawPromoCode is a discount code typed at the kiosk; it is checked here, never trusted from the browser.
async function submitOrder(pool, rawItems, employeeId = null, rawRewards = null, rawPayment = null, staffOptions = null, rawPromoCode = null) {
    const items = validateOrderItems(rawItems, Boolean(staffOptions));
    const employeeDiscountPercent = validateEmployeeDiscount(staffOptions?.employeeDiscountPercent);
    const promo = rawPromoCode ? findPromoCode(rawPromoCode) : null;
    if (rawPromoCode && !promo) throw new OrderRequestError('That discount code is not valid.');
    const rewards = validateRewardsRequest(rawRewards);
    const paymentRequest = validatePaymentRequest(rawPayment);
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        const { menuPrices, menuById } = await loadMenu(client, items);
        const recipesByMenu = await loadRecipes(client, items);
        await applyMenuRules(client, items, menuById, recipesByMenu);
        const { inventoryById, inventoryRequirements } = await loadAndLockInventory(client, items, recipesByMenu);
        checkIncludedToppings(items, inventoryById, menuById);
        const customer = rewards ? await lockCustomer(client, rewards.phone) : null;
        if (rewards?.redeem && customer.points < REDEEM_POINTS) {
            throw new OrderRequestError(`You need ${REDEEM_POINTS} points to redeem a free drink.`, 409);
        }
        const totals = calculateOrderTotals(items, menuPrices, inventoryById, Boolean(rewards?.redeem), employeeDiscountPercent, promo?.percent ?? 0);
        const payment = resolvePayment(paymentRequest, totals.totalCents);
        const orderId = await insertOrder(client, totals, employeeId, customer?.customer_id ?? null, payment);
        await insertOrderItems(client, orderId, items, menuPrices, inventoryById);
        await deductInventory(client, inventoryRequirements);
        const rewardResult = customer ? await applyRewards(client, customer, orderId, totals, rewards.redeem) : null;
        await client.query('COMMIT');

        return {
            order_id: orderId,
            subtotal: (totals.subtotalCents / 100).toFixed(2),
            reward_discount: (totals.discountCents / 100).toFixed(2),
            employee_discount: (totals.employeeDiscountCents / 100).toFixed(2),
            promo_discount: (totals.promoDiscountCents / 100).toFixed(2),
            ...(promo && { promo_code: promo.code }),
            tax: (totals.taxCents / 100).toFixed(2),
            total: (totals.totalCents / 100).toFixed(2),
            number_of_drinks: totals.numberOfDrinks,
            ...(payment && { payment_type: payment.paymentType, is_paid: payment.isPaid }),
            ...(rewardResult && {
                points_earned: totals.pointsEarned,
                points_redeemed: rewardResult.redeemed,
                points_balance: rewardResult.balance
            })
        };
    } catch (error) {
        try {
            await client.query('ROLLBACK');
        } catch (rollbackError) {
            console.error('Unable to roll back order transaction:', rollbackError);
        }
        throw error;
    } finally {
        client.release();
    }
}

module.exports = { submitOrder, getRewardsBalance, OrderRequestError, REDEEM_POINTS, normalizePhone, SUGAR_LEVELS, ICE_LEVELS, SIZE_PRICE_CENTS, SIZE_INGREDIENT_FACTOR, DEFAULT_SIZE, EMPLOYEE_DISCOUNT_PERCENTS, hasSizeColumn, hasColumn, isPlainCategory, isBlendedItem, findPromoCode };
