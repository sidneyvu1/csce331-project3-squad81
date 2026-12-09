-- Adds more food items and a Specialty Drinks category, with recipes for the drinks.
-- Safe to run more than once: items and recipe lines that already exist are skipped.
-- menu_items.menu_item_id has no default, so new ids continue from the current highest id.
BEGIN;

WITH new_items(name, category, price) AS (
    VALUES
        ('Mochi (3 pc)', 'Food', 3.95),
        ('Chicken Poppers', 'Food', 5.95),
        ('Spring Rolls', 'Food', 4.75),
        ('Sweet Potato Fries', 'Food', 4.50),
        ('Brown Sugar Boba Fresh Milk', 'Specialty Drinks', 6.75),
        ('Cheese Foam Oolong Tea', 'Specialty Drinks', 6.50),
        ('Mango Passion Coconut Cooler', 'Specialty Drinks', 6.75),
        ('Honey Oat Earl Grey Latte', 'Specialty Drinks', 6.50),
        ('Strawberry Matcha Cloud', 'Specialty Drinks', 7.25),
        ('Hokkaido Brown Sugar Milk Tea', 'Specialty Drinks', 6.95)
), missing AS (
    SELECT n.name, n.category, n.price, ROW_NUMBER() OVER (ORDER BY n.category, n.name) AS position
    FROM new_items n
    WHERE NOT EXISTS (SELECT 1 FROM menu_items m WHERE lower(m.name) = lower(n.name))
)
INSERT INTO menu_items (menu_item_id, name, category, price)
SELECT (SELECT COALESCE(MAX(menu_item_id), 0) FROM menu_items) + position, name, category, price
FROM missing;

WITH recipe(item, ingredient, servings) AS (
    VALUES
        -- Food comes with napkins.
        ('Mochi (3 pc)', 'Napkins', 2),
        ('Chicken Poppers', 'Napkins', 2),
        ('Spring Rolls', 'Napkins', 2),
        ('Sweet Potato Fries', 'Napkins', 2),
        ('Brown Sugar Boba Fresh Milk', 'Fresh Milk', 1),
        ('Brown Sugar Boba Fresh Milk', 'Brown Sugar Syrup', 1),
        ('Brown Sugar Boba Fresh Milk', 'Tapioca Pearls', 1),
        ('Cheese Foam Oolong Tea', 'Oolong Tea Leaves', 1),
        ('Cheese Foam Oolong Tea', 'Cheese Foam', 1),
        ('Cheese Foam Oolong Tea', 'Cane Sugar Syrup', 1),
        ('Mango Passion Coconut Cooler', 'Mango Puree', 1),
        ('Mango Passion Coconut Cooler', 'Passion Fruit Syrup', 1),
        ('Mango Passion Coconut Cooler', 'Coconut Milk', 1),
        ('Honey Oat Earl Grey Latte', 'Earl Grey Tea Leaves', 1),
        ('Honey Oat Earl Grey Latte', 'Oat Milk', 1),
        ('Honey Oat Earl Grey Latte', 'Honey', 1),
        ('Strawberry Matcha Cloud', 'Matcha Powder', 1),
        ('Strawberry Matcha Cloud', 'Fresh Milk', 1),
        ('Strawberry Matcha Cloud', 'Strawberry Puree', 1),
        ('Strawberry Matcha Cloud', 'Cheese Foam', 1),
        ('Hokkaido Brown Sugar Milk Tea', 'Black Tea Leaves', 1),
        ('Hokkaido Brown Sugar Milk Tea', 'Hokkaido Milk Powder', 1),
        ('Hokkaido Brown Sugar Milk Tea', 'Brown Sugar Syrup', 1),
        ('Hokkaido Brown Sugar Milk Tea', 'Tapioca Pearls', 1)
), drink_supplies(item) AS (
    VALUES
        ('Brown Sugar Boba Fresh Milk'), ('Cheese Foam Oolong Tea'), ('Mango Passion Coconut Cooler'),
        ('Honey Oat Earl Grey Latte'), ('Strawberry Matcha Cloud'), ('Hokkaido Brown Sugar Milk Tea')
), all_lines AS (
    SELECT item, ingredient, servings FROM recipe
    UNION ALL
    SELECT d.item, s.ingredient, s.servings
    FROM drink_supplies d
    CROSS JOIN (VALUES ('Plastic Cups (24 oz)', 1), ('Dome Lids', 1), ('Boba Straws', 1), ('Napkins', 2)) AS s(ingredient, servings)
)
INSERT INTO menu_item_ingredients (menu_item_id, inventory_id, servings_used)
SELECT m.menu_item_id, i.inventory_id, l.servings
FROM all_lines l
JOIN menu_items m ON m.name = l.item
JOIN inventory i ON i.item_name = l.ingredient
ON CONFLICT (menu_item_id, inventory_id) DO NOTHING;

COMMIT;
