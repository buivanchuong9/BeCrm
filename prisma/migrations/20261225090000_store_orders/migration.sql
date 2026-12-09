-- Orders placed from the patient store have no visit behind them. Loosening a constraint
-- keeps every existing row valid; the foreign key (and its cascade) stays for the rest.
ALTER TABLE "product_orders" ALTER COLUMN "appointment_id" DROP NOT NULL;

-- "My orders": a patient's own orders, newest first.
CREATE INDEX "product_orders_patient_id_created_at_idx" ON "product_orders" ("patient_id", "created_at");
