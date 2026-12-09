-- Run once against the project database to record each item's extra choices (milk, sweetener, food options).
-- Orders keep working before this runs: the choices are then written into the item notes instead.
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS options JSONB;
