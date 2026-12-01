-- Run once against the project database to enable rewards signature drinks.
-- Each rewards member who has earned enough lifetime points can save one signature drink.
CREATE TABLE IF NOT EXISTS signature_drinks (
    customer_id INTEGER PRIMARY KEY REFERENCES customers(customer_id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 30),
    base_menu_item_id INTEGER NOT NULL REFERENCES menu_items(menu_item_id) ON DELETE CASCADE,
    sugar_level TEXT NOT NULL,
    ice_level TEXT NOT NULL,
    topping_ids INTEGER[] NOT NULL DEFAULT '{}',
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
