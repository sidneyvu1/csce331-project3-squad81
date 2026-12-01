-- Run once against the project database to record the drink size on each order item.
-- Orders keep working before this runs: the server then notes non-Medium sizes in the item notes.
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS size TEXT NOT NULL DEFAULT 'Medium';
