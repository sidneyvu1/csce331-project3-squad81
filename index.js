const express = require('express');
const path = require('path');
const { Pool } = require('pg');
const dotenv = require('dotenv').config();
const { submitOrder, getRewardsBalance, OrderRequestError, hasSizeColumn, hasColumn, isPlainCategory, findPromoCode } = require('./orderService');
const { createStaffAuth } = require('./staffAuth');
const { toppingPriceCents } = require('./toppingPrices');
const { getSignatureStatus, saveSignature, deleteSignature } = require('./signatureService');
const { MILK, SWEETENER } = require('./menuRules');
const { runAssistant, createRateLimiter, AssistantRequestError } = require('./assistantService');

// Create express app
const app = express();
const port = process.env.PORT || 3000;

// Create pool
const pool = new Pool({
    user: process.env.PSQL_USER,
    host: process.env.PSQL_HOST,
    database: process.env.PSQL_DATABASE,
    password: process.env.PSQL_PASSWORD,
    port: process.env.PSQL_PORT,
    ssl: {rejectUnauthorized: false}
});

// Add process hook to shutdown pool
process.on('SIGINT', function() {
    pool.end();
    console.log('Application successfully shutdown');
    process.exit(0);
});

// Serve static files
app.use(express.static(path.join(__dirname, 'dist')));
app.use(express.json({ limit: '100kb' }));

const { requireRoles } = createStaffAuth(pool);
app.get('/api/auth/me', ...requireRoles('manager', 'cashier', 'kitchen'), (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ staff: req.staff });
});

// API Routes
//manager reports
function isValidDate(str) {
    return (/^\d{4}-\d{2}-\d{2}$/.test(str) && !isNaN(Date.parse(str)));
}

app.get('/api/reports/topdrinks', ...requireRoles('manager'), async (req, res) => {
    const date_begin = req.query.date_begin;
    const date_end = req.query.date_end;
    const beginDate = new Date(date_begin);
    const endDate = new Date(date_end);
    const maxDays = 366;
    
    if (!date_begin || !date_end || !isValidDate(date_begin) || !isValidDate(date_end)) {
        return res.status(400).json({ error: 'Provide a valid beginning and end date' });
    }

    if (beginDate > endDate){
        return res.status(400).json({ error: 'Provide a beginning date that is before an ending date'});
    }

    if ((endDate - beginDate)/ (1000*60*60*24) > 366){
        return res.status(400).json({ error: 'date range is too big'});
    }

    try {
        const { rows } = await pool.query(
        "SELECT m.name, SUM(oi.quantity) AS sold FROM order_items oi JOIN menu_items m ON m.menu_item_id = oi.menu_item_id "
        + "JOIN orders o ON o.order_id = oi.order_id WHERE o.order_time::date BETWEEN $1 AND $2 GROUP BY m.name ORDER BY sold DESC LIMIT 10;",
        [date_begin, date_end]
        );
        res.json({ topDrinks: rows });
    } catch (error) {
        console.error('Unable to load top drink reports:', error);
        res.status(500).json({ error: 'Unable to load top drink reports.' });
    }
});

app.get('/api/reports/sales', ... requireRoles('manager'), async (req, res) => {
    const date_begin = req.query.date_begin;
    const date_end = req.query.date_end;
    const beginDate = new Date(date_begin);
    const endDate = new Date(date_end);
    const maxDays = 366;
    
    if (!date_begin || !date_end || !isValidDate(date_begin) || !isValidDate(date_end)) {
        return res.status(400).json({ error: 'Provide a valid beginning and end date' });
    }

    if (beginDate > endDate){
        return res.status(400).json({ error: 'Provide a beginning date that is before an ending date'});
    }

    if ((endDate - beginDate)/ (1000*60*60*24) > 366){
        return res.status(400).json({ error: 'date range is too big'});
    }

    try{
        const {rows} = await pool.query(
            "SELECT order_time::date AS day, COUNT(*) AS orders, ROUND(SUM(total)::numeric, 2) AS sales "
            + "FROM orders WHERE order_time::date BETWEEN $1 AND $2 GROUP BY order_time::date ORDER BY day;",
            [date_begin, date_end]
        );
        res.json({sales:rows});
    } catch (error) {
        console.error('Unable to load sales per day', error);
        res.status(500).json({error: 'Unable to load sales per day'})
    }
});

const additionalReports = {
    'inventory-usage': {
        key: 'inventoryUsage',
        // Recipes scale with drink size (Small 0.75x, Large 1.25x); toppings do not. Orders placed before the
        // size column existed carry their size at the start of the item notes instead.
        sql: (sizeColumn) => `
            WITH ordered_items AS (
                SELECT oi.menu_item_id, oi.quantity, oi.toppings,
                    ${sizeColumn
                        ? "CASE oi.size WHEN 'Small' THEN 0.75 WHEN 'Large' THEN 1.25 ELSE 1 END"
                        : "CASE WHEN oi.notes LIKE 'Size: Small.%' THEN 0.75 WHEN oi.notes LIKE 'Size: Large.%' THEN 1.25 ELSE 1 END"} AS size_factor
                FROM order_items oi
                JOIN orders o ON o.order_id = oi.order_id
                WHERE o.order_time >= $1::date AND o.order_time < $2::date + 1
            ), usage_entries AS (
                SELECT recipe.inventory_id, oi.quantity::numeric * oi.size_factor * recipe.servings_used AS quantity_used
                FROM ordered_items oi
                JOIN menu_item_ingredients recipe ON recipe.menu_item_id = oi.menu_item_id
                UNION ALL
                SELECT (topping->>'inventory_id')::int, oi.quantity::numeric
                FROM ordered_items oi
                CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(oi.toppings::jsonb) = 'array' THEN oi.toppings::jsonb ELSE '[]'::jsonb END) AS toppings(topping)
                WHERE topping->>'inventory_id' ~ '^[0-9]+$'
            )
            SELECT i.inventory_id, i.item_name, i.unit, SUM(u.quantity_used) AS quantity_used
            FROM usage_entries u
            JOIN inventory i ON i.inventory_id = u.inventory_id
            GROUP BY i.inventory_id, i.item_name, i.unit
            ORDER BY i.item_name, i.inventory_id;
        `
    },
    rewards: {
        key: 'rewards',
        single: true,
        sql: `
            WITH first_rewards_orders AS (
                SELECT customer_id, MIN(order_time) AS enrolled_at
                FROM orders
                WHERE customer_id IS NOT NULL
                GROUP BY customer_id
            ), transaction_totals AS (
                SELECT
                    COALESCE(SUM(rt.points_delta) FILTER (
                        WHERE rt.reason = 'earn' AND o.order_time >= $1::date AND o.order_time < $2::date + 1
                    ), 0) AS points_earned,
                    COALESCE(-SUM(rt.points_delta) FILTER (
                        WHERE rt.reason = 'redeem' AND o.order_time >= $1::date AND o.order_time < $2::date + 1
                    ), 0) AS points_redeemed,
                    COALESCE(SUM(rt.points_delta) FILTER (WHERE o.order_time >= $2::date + 1), 0) AS later_change
                FROM reward_transactions rt
                JOIN orders o ON o.order_id = rt.order_id
            )
            SELECT
                (SELECT COUNT(*) FROM first_rewards_orders
                    WHERE enrolled_at >= $1::date AND enrolled_at < $2::date + 1) AS new_members,
                points_earned,
                points_redeemed,
                (SELECT COALESCE(SUM(points), 0) FROM customers) - later_change AS outstanding_balance
            FROM transaction_totals;
        `
    }
};

for (const [route, report] of Object.entries(additionalReports)) {
    app.get(`/api/reports/${route}`, ...requireRoles('manager'), async (req, res) => {
        const { date_begin: begin, date_end: end } = req.query;
        const validDay = (value) => typeof value === 'string' && isValidDate(value)
            && new Date(value).toISOString().slice(0, 10) === value;
        if (!validDay(begin) || !validDay(end) || begin > end ||
            Date.parse(end) - Date.parse(begin) > 366 * 86_400_000) {
            return res.status(400).json({ error: 'Choose a valid date range up to 366 days apart.' });
        }

        try {
            const sql = typeof report.sql === 'function' ? report.sql(await hasSizeColumn(pool)) : report.sql;
            const { rows } = await pool.query(sql, [begin, end]);
            res.json({ [report.key]: report.single ? rows[0] : rows });
        } catch (error) {
            console.error(`Unable to load report: ${route}`, error);
            res.status(500).json({ error: 'Unable to load the requested report.' });
        }
    });
}

//employees
app.get('/api/employees', ...requireRoles('manager'), async (req, res) => {
    try {
        const { rows } = await pool.query(
            'SELECT employee_id, first_name, last_name, role, hourly_wage FROM employees ORDER BY employee_id;'
        );
        res.json({ employees: rows });
    } catch (error) {
        console.error('Unable to load employees:', error);
        res.status(500).json({ error: 'Unable to load employees.' });
    }
});
// manage menu api routes
app.post('/api/menu/add', ...requireRoles('manager'), async (req, res) => {
    const item_name = String(req.body?.item_name);
    const menu_category = String(req.body?.menu_category);
    const price = req.body?.price;
    
    if (typeof price !== 'number' || !isFinite(price) || price <= 0) {
        return res.status(400).json({ error: 'Provide a valid non negative price' });
    }
    try {
        const { rows } = await pool.query(
            'INSERT INTO menu_items (name, category, price) VALUES ($1, $2, $3) RETURNING menu_item_id, name, category, price;',
            [item_name, menu_category, price]
        );
        res.json({ item: rows[0] });
    } catch (error) {
        console.error('Unable to add menu item:', error);
        res.status(500).json({ error: 'Unable to add menu item.' });
    }
});

app.delete('/api/menu/:id/delete', ...requireRoles('manager'), async (req, res) => {
    const id = Number(req.params.id);
   
    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Provide a valid menu ID' });
    }
    try {
        const { rows } = await pool.query(
            'DELETE FROM menu_items WHERE menu_item_id = $1 RETURNING *;',
            [id]
        );
        if (!rows.length) {
            return res.status(404).json({error: 'Menu item not found.'});
        }
        res.json({ item: rows[0] });
    } catch (error) {
        if (error.code === '23503') {
            return res.status(409).json({ error: 'This item appears in past orders, so it cannot be deleted.' });
        }
        console.error('Unable to delete menu item:', error);
        res.status(500).json({ error: 'Unable to delete menu item.' });
    }
});

app.patch('/api/menu/:id/update', ...requireRoles('manager'), async (req, res) => {
    const id = Number(req.params.id);
    const item_name = String(req.body?.item_name);
    const menu_category = String(req.body?.menu_category);
    const price = req.body?.price;
    
    if (typeof price !== 'number' || !isFinite(price) || price <= 0 ||
        !Number.isSafeInteger(id) || id <= 0)
        {
        return res.status(400).json({ error: 'Provide a valid item ID and positive price.' });
    }
    try {
        const { rows } = await pool.query(
            'UPDATE menu_items SET name = $1, category = $2, price = $3 WHERE menu_item_id = $4 RETURNING *;',
            [item_name, menu_category, price, id]
        );
        if (!rows.length) {
            return res.status(404).json({error: 'Menu item not found.'});
        }
        res.json({ item: rows[0] });
    } catch (error) {
        console.error('Unable to update menu item:', error);
        res.status(500).json({ error: 'Unable to update menu item.' });
    }
});

//inventory
app.get('/api/inventory', ...requireRoles('manager'), async (req, res) => {
    try {
        const { rows } = await pool.query(
            'SELECT inventory_id, item_name, category, unit, quantity_on_hand, reorder_threshold FROM inventory ORDER BY item_name;'
        );
        res.json({ inventory: rows });
    } catch (error) {
        console.error('Unable to load inventory:', error);
        res.status(500).json({ error: 'Unable to load inventory.' });
    }
});

app.patch('/api/inventory/:id/name', ...requireRoles('manager'), async (req, res) => {
    const id = Number(req.params.id);
    const name = typeof req.body?.item_name === 'string' ? req.body.item_name.trim().replace(/\s+/g, ' ') : '';
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Provide a valid inventory ID.' });
    if (name.length < 1 || name.length > 60) return res.status(400).json({ error: 'Enter a name of 1 to 60 characters.' });
    try {
        const { rows: current } = await pool.query('SELECT inventory_id, item_name, category FROM inventory WHERE inventory_id = $1;', [id]);
        if (!current.length) return res.status(404).json({ error: 'Inventory item not found.' });
        // Topping prices are looked up by name (toppingPrices.js), so renaming a priced topping would hide it from customers.
        if (current[0].category === 'Topping' && toppingPriceCents(current[0].item_name) !== null && toppingPriceCents(name) === null) {
            return res.status(409).json({ error: `${current[0].item_name} is a topping priced by its name, so renaming it would hide it from customers. Ask a developer to update the topping price list first.` });
        }
        const { rows: taken } = await pool.query(
            'SELECT 1 FROM inventory WHERE lower(item_name) = lower($1) AND inventory_id <> $2 LIMIT 1;',
            [name, id]
        );
        if (taken.length) return res.status(409).json({ error: 'Another inventory item already has that name.' });
        const { rows } = await pool.query(
            'UPDATE inventory SET item_name = $1 WHERE inventory_id = $2 RETURNING inventory_id, item_name, category, unit, quantity_on_hand, reorder_threshold;',
            [name, id]
        );
        res.json({ item: rows[0] });
    } catch (error) {
        console.error('Unable to rename inventory item:', error);
        res.status(500).json({ error: 'Unable to rename the inventory item.' });
    }
});

app.patch('/api/inventory/:id', ...requireRoles('manager'), async (req, res) => {
    const id = Number(req.params.id);
    const quantity = req.body?.quantity_on_hand;
    const expectedQuantity = req.body?.expected_quantity;
    if (!Number.isSafeInteger(id) || id <= 0 ||
        !Number.isInteger(quantity) || quantity < 0 || quantity > 2147483647 ||
        !Number.isInteger(expectedQuantity) || expectedQuantity < 0) {
        return res.status(400).json({ error: 'Provide a valid item ID and nonnegative whole-number quantities.' });
    }
    try {
        const { rows } = await pool.query(
            'UPDATE inventory SET quantity_on_hand = $1 WHERE inventory_id = $2 AND quantity_on_hand = $3 RETURNING inventory_id, item_name, category, unit, quantity_on_hand, reorder_threshold;',
            [quantity, id, expectedQuantity]
        );
        if (!rows.length) {
            return res.status(409).json({ error: 'Stock changed or this item was removed. Refresh inventory before updating again.' });
        }
        res.json({ item: rows[0] });
    } catch (error) {
        console.error('Unable to update inventory:', error);
        res.status(500).json({ error: 'Unable to update inventory.' });
    }
});

app.get('/api/menu', async (req, res) => {
    try {
        // Flags from each recipe tell the screens which options apply: milk and sweetener only where the drink has them,
        // and toppings it already comes with (shown as "Extra", or blocked for cheese foam).
        const { rows } = await pool.query(
            `SELECT m.menu_item_id, m.name, m.category, m.price,
                    EXISTS (SELECT 1 FROM menu_item_ingredients r JOIN inventory i ON i.inventory_id = r.inventory_id
                            WHERE r.menu_item_id = m.menu_item_id AND i.item_name = ANY($1)) AS has_milk,
                    EXISTS (SELECT 1 FROM menu_item_ingredients r JOIN inventory i ON i.inventory_id = r.inventory_id
                            WHERE r.menu_item_id = m.menu_item_id AND i.item_name = ANY($2)) AS has_sweetener,
                    COALESCE((SELECT array_agg(i.item_name ORDER BY i.item_name) FROM menu_item_ingredients r
                              JOIN inventory i ON i.inventory_id = r.inventory_id
                              WHERE r.menu_item_id = m.menu_item_id AND i.category = 'Topping'), '{}') AS recipe_toppings
             FROM menu_items m ORDER BY m.category, m.name;`,
            [MILK.recipeIngredients, SWEETENER.recipeIngredients]
        );
        res.json({ menuItems: rows });
    } catch (error) {
        console.error('Unable to load menu items:', error);
        res.status(500).json({ error: 'Unable to load menu items.' });
    }
});

app.get('/api/menu/popular', async (req, res) => {
    try {
        const { rows } = await pool.query(
            'SELECT m.menu_item_id FROM order_items oi JOIN menu_items m ON m.menu_item_id = oi.menu_item_id '
            + 'GROUP BY m.menu_item_id ORDER BY SUM(oi.quantity) DESC, m.menu_item_id LIMIT 5;'
        );
        res.json({ popularIds: rows.map((row) => row.menu_item_id) });
    } catch (error) {
        console.error('Unable to load popular menu items:', error);
        res.status(500).json({ error: 'Unable to load popular menu items.' });
    }
});

app.get('/api/toppings', async (req, res) => {
    try {
        const { rows } = await pool.query(
            "SELECT inventory_id, item_name AS name, quantity_on_hand FROM inventory WHERE category = 'Topping' ORDER BY item_name;"
        );
        res.json({ toppings: rows.map((row) => ({ ...row, price_cents: toppingPriceCents(row.name) })) });
    } catch (error) {
        console.error('Unable to load toppings:', error);
        res.status(500).json({ error: 'Unable to load toppings.' });
    }
});

// weather 
app.get('/api/weather', async (req, res) => {
    const city = 'College Station' ;
    const apiKey = process.env.WEATHER_API_KEY;
    const query = new URLSearchParams({
        q: city,
        appid: apiKey,
        units: 'imperial'
    });

  try {
    const response = await fetch(`https://api.openweathermap.org/data/2.5/weather?${query}`);

    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }             
    
    const weatherData = await response.json();
    
    return res.status(200).json({
        weather:{
            city: weatherData.name,
            temperature: weatherData.main.temp,
            feels_like: weatherData.main.feels_like,
            description: weatherData.weather?.[0]?.description ?? 'Unavailable',
            icon: weatherData.weather?.[0]?.icon ?? null,
            humidity: weatherData.main.humidity
        }
    });
    
  } catch (error) {
    console.error('Failed to fetch data:', error);
  }
});

const allowAssistantRequest = createRateLimiter({ limit: 20, windowMs: 60_000 });
app.post('/api/assistant', async (req, res) => {
    if (!allowAssistantRequest(req.ip)) {
        return res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
    }
    try {
        const result = await runAssistant(pool, req.body?.messages, {
            apiKey: process.env.GEMINI_API_KEY,
            model: process.env.GEMINI_MODEL || undefined,
            language: req.body?.language
        });
        res.json(result);
    } catch (error) {
        if (error instanceof AssistantRequestError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error('Assistant failed:', error);
        res.status(500).json({ error: 'The assistant is unavailable right now.' });
    }
});

// Checks a kiosk discount code before checkout. Limited so codes cannot be guessed quickly.
const allowCodeCheck = createRateLimiter({ limit: 10, windowMs: 60_000 });
app.post('/api/discount-codes/check', (req, res) => {
    if (!allowCodeCheck(req.ip)) {
        return res.status(429).json({ error: 'Too many tries. Please wait a moment.' });
    }
    const promo = findPromoCode(req.body?.code);
    if (!promo) return res.status(404).json({ error: 'That discount code is not valid.' });
    res.json(promo);
});

const allowRewardsLookup = createRateLimiter({ limit: 20, windowMs: 60_000 });
app.post('/api/rewards/lookup', async (req, res) => {
    if (!allowRewardsLookup(req.ip)) {
        return res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
    }
    try {
        const balance = await getRewardsBalance(pool, req.body?.phone);
        res.json({ ...balance, ...await getSignatureStatus(pool, req.body?.phone) });
    } catch (error) {
        if (error instanceof OrderRequestError) return res.status(error.statusCode).json({ error: error.message });
        console.error('Unable to load rewards:', error);
        res.status(500).json({ error: 'Unable to load rewards.' });
    }
});

app.post('/api/rewards/signature', async (req, res) => {
    if (!allowRewardsLookup(req.ip)) {
        return res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
    }
    try {
        res.json({ signature: await saveSignature(pool, req.body?.phone, req.body?.drink) });
    } catch (error) {
        if (error instanceof OrderRequestError) return res.status(error.statusCode).json({ error: error.message });
        console.error('Unable to save signature drink:', error);
        res.status(500).json({ error: 'Unable to save your signature drink.' });
    }
});

app.delete('/api/rewards/signature', async (req, res) => {
    if (!allowRewardsLookup(req.ip)) {
        return res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
    }
    try {
        await deleteSignature(pool, req.body?.phone);
        res.json({ signature: null });
    } catch (error) {
        if (error instanceof OrderRequestError) return res.status(error.statusCode).json({ error: error.message });
        console.error('Unable to remove signature drink:', error);
        res.status(500).json({ error: 'Unable to remove your signature drink.' });
    }
});

async function handleOrder(req, res) {
    try {
        // Rewards are only accepted from the public kiosk route, not the staff routes.
        const rewards = req.staff ? null : { phone: req.body?.rewards_phone, redeem: req.body?.redeem_reward === true };
        // Kiosk orders must say how the customer is paying; staff orders keep the register defaults.
        const payment = req.staff ? null : { method: req.body?.payment_method };
        // Employee discounts and manual prices are staff tools; the public kiosk route cannot use them.
        if (!req.staff && req.body?.employee_discount_percent) {
            return res.status(403).json({ error: 'Only staff can apply an employee discount.' });
        }
        const staffOptions = req.staff ? { employeeDiscountPercent: req.body?.employee_discount_percent } : null;
        // Discount codes are a kiosk feature; staff use employee discounts instead.
        const promoCode = req.staff ? null : req.body?.promo_code || null;
        const order = await submitOrder(pool, req.body?.items, req.staff?.employee_id ?? null, rewards, payment, staffOptions, promoCode);
        return res.status(201).json({ order });
    } catch (error) {
        if (error instanceof OrderRequestError) {
            return res.status(error.statusCode).json({ error: error.message });
        }

        console.error('Unable to submit order:', error);
        return res.status(500).json({ error: 'Unable to submit order.' });
    }
}
app.post('/api/orders', handleOrder);
app.post('/api/staff/orders', ...requireRoles('manager', 'cashier'), handleOrder);

const KITCHEN_STATUSES = ['pending', 'preparing', 'ready', 'completed'];

function parseToppingNames(toppings) {
    try {
        const parsed = JSON.parse(toppings || '[]');
        return Array.isArray(parsed) ? parsed.map(topping => topping.name).filter(Boolean) : [];
    } catch {
        return [];
    }
}

app.get('/api/kitchen/orders', ...requireRoles('manager', 'kitchen'), async (req, res) => {
    try {
        const sizeColumn = await hasSizeColumn(pool) ? 'oi.size' : 'NULL';
        const optionsColumn = await hasColumn(pool, 'order_items', 'options') ? 'oi.options' : 'NULL';
        const { rows } = await pool.query(
            `SELECT o.order_id, o.kitchen_status AS status,
                    GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - o.order_time))))::int AS age_seconds,
                    o.is_paid, o.payment_type,
                    oi.quantity, m.name, m.category, oi.sugar_level, oi.ice_level, oi.toppings, oi.notes, ${sizeColumn} AS size, ${optionsColumn} AS options
             FROM orders o
             JOIN order_items oi ON oi.order_id = o.order_id
             JOIN menu_items m ON m.menu_item_id = oi.menu_item_id
             WHERE o.kitchen_status <> 'completed'
             ORDER BY o.order_time, o.order_id, oi.order_item_id;`
        );
        const ordersById = new Map();
        for (const row of rows) {
            if (!ordersById.has(row.order_id)) {
                ordersById.set(row.order_id, {
                    order_id: row.order_id,
                    status: row.status,
                    is_paid: row.is_paid !== false,
                    payment_type: row.payment_type,
                    age_seconds: row.age_seconds,
                    items: []
                });
            }
            ordersById.get(row.order_id).items.push({
                quantity: row.quantity,
                name: row.name,
                plain: isPlainCategory(row.category),
                sugar_level: row.sugar_level,
                ice_level: row.ice_level,
                size: row.size,
                options: row.options || {},
                toppings: parseToppingNames(row.toppings),
                notes: row.notes
            });
        }
        res.json({ orders: [...ordersById.values()] });
    } catch (error) {
        console.error('Unable to load kitchen orders:', error);
        res.status(500).json({ error: 'Unable to load orders.' });
    }
});

app.patch('/api/kitchen/orders/:id/status', ...requireRoles('manager', 'kitchen'), async (req, res) => {
    const id = Number(req.params.id);
    const status = req.body?.status;
    if (!Number.isSafeInteger(id) || id <= 0 || !KITCHEN_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Provide a valid order ID and status.' });
    }
    try {
        // An order can't be handed over until its payment has been collected.
        const { rowCount } = await pool.query(
            "UPDATE orders SET kitchen_status = $1 WHERE order_id = $2 AND ($1 <> 'completed' OR is_paid IS NOT FALSE);",
            [status, id]
        );
        if (!rowCount) {
            const { rows } = await pool.query('SELECT is_paid FROM orders WHERE order_id = $1;', [id]);
            if (rows.length === 0) return res.status(404).json({ error: 'Order not found.' });
            return res.status(409).json({ error: 'Collect payment before handing over this order.' });
        }
        res.json({ order_id: id, status });
    } catch (error) {
        console.error('Unable to update kitchen order:', error);
        res.status(500).json({ error: 'Unable to update the order.' });
    }
});

// Cashiers and kitchen staff mark a pay-at-counter order as paid once the money is collected.
app.patch('/api/orders/:id/paid', ...requireRoles('manager', 'cashier', 'kitchen'), async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Provide a valid order ID.' });
    }
    try {
        const { rowCount } = await pool.query('UPDATE orders SET is_paid = TRUE WHERE order_id = $1;', [id]);
        if (!rowCount) return res.status(404).json({ error: 'Order not found.' });
        res.json({ order_id: id, is_paid: true });
    } catch (error) {
        console.error('Unable to mark order as paid:', error);
        res.status(500).json({ error: 'Unable to mark the order as paid.' });
    }
});

app.get('/api/user', ...requireRoles('manager'), (req, res) => {
    const teammembers = [];
    pool
        .query('SELECT * FROM teammembers;')
        .then(query_res => {
            for (let i = 0; i < query_res.rowCount; i++){
                teammembers.push(query_res.rows[i]);
            }
            res.json({ teammembers: teammembers });
        });
});

app.use((error, req, res, next) => {
    if ([400, 401, 403].includes(error.status)) return res.status(error.status).json({ error: 'Staff session expired or invalid. Please sign in again.' });
    console.error('Request failed:', error);
    res.status(500).json({ error: 'Unable to complete the request.' });
});

// API paths must never fall through to the React HTML page.
app.use('/api', (req, res) => res.status(404).json({ error: 'API endpoint not found.' }));

// Fallback: serve React app for all routes
app.get('/*splat', (req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(port, () => {
    console.log(`App listening at http://localhost:${port}`);

    // Orders that existed before kitchen tracking default to 'completed' so they stay off the board.
    pool.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS kitchen_status VARCHAR(20) NOT NULL DEFAULT 'completed';")
        .catch(error => console.error('Unable to add kitchen_status column:', error));
});

app.get('/ping', (req, res) => res.status(200).send('pong'));
