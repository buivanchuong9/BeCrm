CREATE TABLE "products" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "name" VARCHAR(200) NOT NULL,
  "unit" VARCHAR(30) NOT NULL,
  "price" INTEGER NOT NULL,
  "stock" INTEGER NOT NULL,
  "uses" VARCHAR(1000) NOT NULL,
  "usage" VARCHAR(1000) NOT NULL,
  "image_path" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "products_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "products_price_check" CHECK ("price" >= 0),
  -- The last line of defence against selling what is not there.
  CONSTRAINT "products_stock_check" CHECK ("stock" >= 0)
);
CREATE INDEX "products_organization_id_idx" ON "products"("organization_id");
CREATE INDEX "products_image_path_idx" ON "products"("image_path");

CREATE TABLE "pharmacy_counters" (
  "clinic_location_id" UUID NOT NULL,
  "floor" VARCHAR(50) NOT NULL,
  "room" VARCHAR(100) NOT NULL,
  "note" VARCHAR(200),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "pharmacy_counters_pkey" PRIMARY KEY ("clinic_location_id")
);

CREATE TABLE "visit_pharmacy" (
  "appointment_id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "signed_at" TIMESTAMPTZ NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "visit_pharmacy_pkey" PRIMARY KEY ("appointment_id"),
  CONSTRAINT "visit_pharmacy_status_check" CHECK ("status" IN ('pending', 'suggested', 'sold')),
  CONSTRAINT "visit_pharmacy_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "visit_pharmacy_organization_id_status_signed_at_idx" ON "visit_pharmacy"("organization_id", "status", "signed_at");

CREATE TABLE "visit_product_suggestions" (
  "appointment_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "quantity" INTEGER NOT NULL,
  "note" VARCHAR(500),
  "position" INTEGER NOT NULL DEFAULT 0,
  "suggested_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "visit_product_suggestions_pkey" PRIMARY KEY ("appointment_id", "product_id"),
  CONSTRAINT "visit_product_suggestions_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "visit_product_suggestions_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "visit_product_suggestions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE SEQUENCE "product_order_code_seq";

CREATE TABLE "product_orders" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" TEXT NOT NULL,
  "organization_id" UUID NOT NULL,
  "appointment_id" UUID NOT NULL,
  "patient_id" UUID NOT NULL,
  "channel" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "fulfillment" TEXT,
  "phone" TEXT,
  "address" TEXT,
  "note" TEXT,
  "total" INTEGER NOT NULL,
  "cancel_reason" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_by" UUID NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "product_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "product_orders_channel_check" CHECK ("channel" IN ('online', 'counter')),
  CONSTRAINT "product_orders_status_check" CHECK ("status" IN ('new', 'confirmed', 'ready', 'completed', 'cancelled')),
  CONSTRAINT "product_orders_fulfillment_check" CHECK ("fulfillment" IN ('pickup', 'delivery')),
  CONSTRAINT "product_orders_total_check" CHECK ("total" >= 0),
  CONSTRAINT "product_orders_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "product_orders_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "product_orders_code_key" ON "product_orders"("code");
CREATE INDEX "product_orders_organization_id_status_created_at_idx" ON "product_orders"("organization_id", "status", "created_at");
CREATE INDEX "product_orders_appointment_id_idx" ON "product_orders"("appointment_id");

CREATE TABLE "product_order_items" (
  "order_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "price" INTEGER NOT NULL,
  "quantity" INTEGER NOT NULL,
  "position" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "product_order_items_pkey" PRIMARY KEY ("order_id", "product_id"),
  CONSTRAINT "product_order_items_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "product_order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "product_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "product_order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "product_order_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL,
  "status" TEXT NOT NULL,
  "by_user_id" UUID NOT NULL,
  "at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "note" TEXT,
  CONSTRAINT "product_order_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "product_order_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "product_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "product_order_events_order_id_idx" ON "product_order_events"("order_id");
