-- Adds six more Specialty Drinks, with recipes from ingredients already in inventory.
-- Safe to run more than once: drinks and recipe lines that already exist are skipped.
-- menu_items.menu_item_id has no default, so new ids continue from the current highest id.
BEGIN;

WITH new_items(name, category, price) AS (
    VALUES
        ('Thai Tea Cheese Foam', 'Specialty Drinks', 6.95),
        ('Peach Oolong Cheese Foam', 'Specialty Drinks', 6.95),
        ('Coconut Matcha Latte', 'Specialty Drinks', 6.75),
        ('Brown Sugar Oat Coffee Latte', 'Specialty Drinks', 6.50),
        ('Taro Coconut Cloud', 'Specialty Drinks', 7.25),
        ('Mixed Berry Earl Grey', 'Specialty Drinks', 6.50)
), missing AS (
    SELECT n.name, n.category, n.price, ROW_NUMBER() OVER (ORDER BY n.name) AS position
    FROM new_items n
    WHERE NOT EXISTS (SELECT 1 FROM menu_items m WHERE lower(m.name) = lower(n.name))
)
INSERT INTO menu_items (menu_item_id, name, category, price)
SELECT (SELECT COALESCE(MAX(menu_item_id), 0) FROM menu_items) + position, name, category, price
FROM missing;

WITH recipe(item, ingredient, servings) AS (
    VALUES
        ('Thai Tea Cheese Foam', 'Thai Tea Mix', 1),
        ('Thai Tea Cheese Foam', 'Non-Dairy Creamer', 1),
        ('Thai Tea Cheese Foam', 'Cheese Foam', 1),
        ('Thai Tea Cheese Foam', 'Cane Sugar Syrup', 1),
        ('Peach Oolong Cheese Foam', 'Oolong Tea Leaves', 1),
        ('Peach Oolong Cheese Foam', 'Peach Syrup', 1),
        ('Peach Oolong Cheese Foam', 'Cheese Foam', 1),
        ('Coconut Matcha Latte', 'Matcha Powder', 1),
        ('Coconut Matcha Latte', 'Coconut Milk', 1),
        ('Coconut Matcha Latte', 'Cane Sugar Syrup', 1),
        ('Brown Sugar Oat Coffee Latte', 'Coffee Concentrate', 1),
        ('Brown Sugar Oat Coffee Latte', 'Oat Milk', 1),
        ('Brown Sugar Oat Coffee Latte', 'Brown Sugar Syrup', 1),
        ('Taro Coconut Cloud', 'Taro Powder', 1),
        ('Taro Coconut Cloud', 'Coconut Milk', 1),
        ('Taro Coconut Cloud', 'Cheese Foam', 1),
        ('Taro Coconut Cloud', 'Cane Sugar Syrup', 1),
        ('Mixed Berry Earl Grey', 'Earl Grey Tea Leaves', 1),
        ('Mixed Berry Earl Grey', 'Mixed Berry Syrup', 1),
        ('Mixed Berry Earl Grey', 'Cane Sugar Syrup', 1)
), drinks(item) AS (
    SELECT DISTINCT item FROM recipe
), all_lines AS (
    SELECT item, ingredient, servings FROM recipe
    UNION ALL
    SELECT d.item, s.ingredient, s.servings
    FROM drinks d
    CROSS JOIN (VALUES ('Plastic Cups (24 oz)', 1), ('Dome Lids', 1), ('Boba Straws', 1), ('Napkins', 2)) AS s(ingredient, servings)
)
INSERT INTO menu_item_ingredients (menu_item_id, inventory_id, servings_used)
SELECT m.menu_item_id, i.inventory_id, l.servings
FROM all_lines l
JOIN menu_items m ON m.name = l.item
JOIN inventory i ON i.item_name = l.ingredient
ON CONFLICT (menu_item_id, inventory_id) DO NOTHING;

COMMIT;
