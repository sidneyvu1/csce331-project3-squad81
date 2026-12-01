-- Run once against the project database to record employee discounts on orders.
-- Orders and discounts keep working before this runs; the discount is just not recorded separately.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS employee_discount NUMERIC(10, 2) NOT NULL DEFAULT 0;
