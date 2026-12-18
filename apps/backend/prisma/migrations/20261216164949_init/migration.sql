CREATE EXTENSION IF NOT EXISTS "pgcrypto";
-- CreateEnum
CREATE TYPE "role_name" AS ENUM ('MANUFACTURER', 'SUPPLIER', 'CARRIER', 'RETAILER', 'CONSUMER', 'ADMIN');

-- CreateEnum
CREATE TYPE "user_status" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "product_status" AS ENUM ('REGISTERED', 'IN_TRANSIT', 'IN_STORAGE', 'AT_RETAILER', 'SOLD', 'EXPIRED', 'WASTED', 'RECALLED', 'DONATED', 'RECYCLED');

-- CreateEnum
CREATE TYPE "event_type_name" AS ENUM ('MANUFACTURED', 'PACKAGED', 'SHIPPED', 'RECEIVED', 'DELIVERED', 'UPDATED', 'OWNERSHIP_TRANSFER', 'SOLD', 'EXPIRED', 'WASTED', 'RECALLED');

-- CreateEnum
CREATE TYPE "tx_status_name" AS ENUM ('PENDING', 'CONFIRMED', 'FAILED');

-- CreateEnum
CREATE TYPE "alert_type" AS ENUM ('NEAR_EXPIRY', 'EXPIRED', 'RECALL', 'LOW_STOCK', 'TEMPERATURE_BREACH');

-- CreateEnum
CREATE TYPE "severity_level" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "qr_type" AS ENUM ('STATIC', 'DYNAMIC');

-- CreateTable
CREATE TABLE "users" (
    "user_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "role_name" NOT NULL,
    "organization" TEXT,
    "status" "user_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "retailers" (
    "retailer_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID,
    "name" TEXT NOT NULL,
    "contact_email" TEXT,
    "contact_number" TEXT,
    "address" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retailers_pkey" PRIMARY KEY ("retailer_id")
);

-- CreateTable
CREATE TABLE "products" (
    "product_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT,
    "sku" TEXT,
    "manufacturing_date" DATE NOT NULL,
    "expiry_date" DATE NOT NULL,
    "quantity_original" INTEGER NOT NULL,
    "base_price" DECIMAL(10,2) NOT NULL,
    "unit" TEXT NOT NULL,
    "status" "product_status" NOT NULL DEFAULT 'REGISTERED',
    "created_by" UUID NOT NULL,
    "current_owner_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("product_id")
);

-- CreateTable
CREATE TABLE "qr_codes" (
    "qr_code_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "code_data" TEXT NOT NULL,
    "redirect_url" TEXT NOT NULL,
    "qr_type" "qr_type" NOT NULL DEFAULT 'STATIC',
    "image_url" TEXT,
    "generated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_scanned_at" TIMESTAMPTZ(6),
    "scan_count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "qr_codes_pkey" PRIMARY KEY ("qr_code_id")
);

-- CreateTable
CREATE TABLE "inventory_items" (
    "inventory_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "retailer_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "location" TEXT,
    "last_updated" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_items_pkey" PRIMARY KEY ("inventory_id")
);

-- CreateTable
CREATE TABLE "supply_chain_events" (
    "event_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "event_type" "event_type_name" NOT NULL,
    "location" TEXT,
    "temperature" DECIMAL(5,2),
    "humidity" DECIMAL(5,2),
    "quantity" INTEGER,
    "description" TEXT,
    "event_timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supply_chain_events_pkey" PRIMARY KEY ("event_id")
);

-- CreateTable
CREATE TABLE "blockchain_transactions" (
    "transaction_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "event_id" UUID,
    "block_hash" TEXT,
    "tx_id" TEXT,
    "status" "tx_status_name" NOT NULL DEFAULT 'PENDING',
    "smart_contract_id" TEXT,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blockchain_transactions_pkey" PRIMARY KEY ("transaction_id")
);

-- CreateTable
CREATE TABLE "pricing_slabs" (
    "slab_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "category" TEXT,
    "min_remaining_life" DECIMAL(5,4) NOT NULL,
    "max_remaining_life" DECIMAL(5,4) NOT NULL,
    "discount_percent" DECIMAL(5,2) NOT NULL,
    "status_label" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "pricing_slabs_pkey" PRIMARY KEY ("slab_id")
);

-- CreateTable
CREATE TABLE "sales" (
    "sale_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "bill_id" UUID,
    "product_id" UUID NOT NULL,
    "retailer_id" UUID NOT NULL,
    "inventory_id" UUID,
    "quantity_sold" INTEGER NOT NULL,
    "unit_price" DECIMAL(10,2) NOT NULL,
    "base_price" DECIMAL(10,2) NOT NULL,
    "discount_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(10,2) NOT NULL,
    "sold_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "billed_by" UUID,
    "blockchain_tx_id" TEXT,

    CONSTRAINT "sales_pkey" PRIMARY KEY ("sale_id")
);

-- CreateTable
CREATE TABLE "alerts" (
    "alert_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "retailer_id" UUID,
    "alert_type" "alert_type" NOT NULL,
    "message" TEXT NOT NULL,
    "severity" "severity_level" NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(6),

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("alert_id")
);

-- CreateTable
CREATE TABLE "wastage" (
    "wastage_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "retailer_id" UUID,
    "quantity" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by" UUID,
    "blockchain_tx_id" TEXT,

    CONSTRAINT "wastage_pkey" PRIMARY KEY ("wastage_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "idx_products_expiry_date" ON "products"("expiry_date");

-- CreateIndex
CREATE INDEX "idx_products_status" ON "products"("status");

-- CreateIndex
CREATE UNIQUE INDEX "qr_codes_code_data_key" ON "qr_codes"("code_data");

-- CreateIndex
CREATE INDEX "idx_qr_codes_product_id" ON "qr_codes"("product_id");

-- CreateIndex
CREATE INDEX "idx_inventory_retailer_id" ON "inventory_items"("retailer_id");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_items_product_id_retailer_id_key" ON "inventory_items"("product_id", "retailer_id");

-- CreateIndex
CREATE INDEX "idx_events_product_time" ON "supply_chain_events"("product_id", "event_timestamp");

-- CreateIndex
CREATE INDEX "idx_tx_product_id" ON "blockchain_transactions"("product_id");

-- CreateIndex
CREATE INDEX "idx_tx_event_id" ON "blockchain_transactions"("event_id");

-- CreateIndex
CREATE INDEX "idx_sales_retailer_sold_at" ON "sales"("retailer_id", "sold_at" DESC);

-- CreateIndex
CREATE INDEX "idx_alerts_unread_created" ON "alerts"("is_read", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_wastage_retailer_recorded" ON "wastage"("retailer_id", "recorded_at" DESC);

-- AddForeignKey
ALTER TABLE "retailers" ADD CONSTRAINT "retailers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_current_owner_id_fkey" FOREIGN KEY ("current_owner_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("product_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("product_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers"("retailer_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supply_chain_events" ADD CONSTRAINT "supply_chain_events_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("product_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supply_chain_events" ADD CONSTRAINT "supply_chain_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blockchain_transactions" ADD CONSTRAINT "blockchain_transactions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("product_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blockchain_transactions" ADD CONSTRAINT "blockchain_transactions_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "supply_chain_events"("event_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("product_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers"("retailer_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_inventory_id_fkey" FOREIGN KEY ("inventory_id") REFERENCES "inventory_items"("inventory_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_billed_by_fkey" FOREIGN KEY ("billed_by") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("product_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers"("retailer_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wastage" ADD CONSTRAINT "wastage_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("product_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wastage" ADD CONSTRAINT "wastage_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers"("retailer_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wastage" ADD CONSTRAINT "wastage_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;
-- Check Constraints

ALTER TABLE "products"
ADD CONSTRAINT "products_quantity_original_check"
CHECK ("quantity_original" >= 0);

ALTER TABLE "products"
ADD CONSTRAINT "products_base_price_check"
CHECK ("base_price" >= 0);

ALTER TABLE "products"
ADD CONSTRAINT "products_expiry_date_check"
CHECK ("expiry_date" >= "manufacturing_date");

ALTER TABLE "qr_codes"
ADD CONSTRAINT "qr_codes_scan_count_check"
CHECK ("scan_count" >= 0);

ALTER TABLE "inventory_items"
ADD CONSTRAINT "inventory_items_quantity_check"
CHECK ("quantity" >= 0);

ALTER TABLE "pricing_slabs"
ADD CONSTRAINT "pricing_slabs_min_remaining_life_check"
CHECK ("min_remaining_life" BETWEEN 0 AND 1);

ALTER TABLE "pricing_slabs"
ADD CONSTRAINT "pricing_slabs_max_remaining_life_check"
CHECK ("max_remaining_life" BETWEEN 0 AND 1);

ALTER TABLE "pricing_slabs"
ADD CONSTRAINT "pricing_slabs_discount_percent_check"
CHECK ("discount_percent" BETWEEN 0 AND 100);

ALTER TABLE "pricing_slabs"
ADD CONSTRAINT "pricing_slabs_max_min_check"
CHECK ("max_remaining_life" >= "min_remaining_life");

ALTER TABLE "sales"
ADD CONSTRAINT "sales_quantity_sold_check"
CHECK ("quantity_sold" > 0);

ALTER TABLE "sales"
ADD CONSTRAINT "sales_unit_price_check"
CHECK ("unit_price" >= 0);

ALTER TABLE "sales"
ADD CONSTRAINT "sales_base_price_check"
CHECK ("base_price" >= 0);

ALTER TABLE "sales"
ADD CONSTRAINT "sales_total_amount_check"
CHECK ("total_amount" >= 0);

ALTER TABLE "sales"
ADD CONSTRAINT "sales_discount_percent_check"
CHECK ("discount_percent" BETWEEN 0 AND 100);

ALTER TABLE "wastage"
ADD CONSTRAINT "wastage_quantity_check"
CHECK ("quantity" > 0);


-- Partial Index

CREATE INDEX "idx_sales_bill_id"
ON "sales"("bill_id")
WHERE "bill_id" IS NOT NULL;


-- Default Pricing Slabs

INSERT INTO "pricing_slabs"
("category", "min_remaining_life", "max_remaining_life",
 "discount_percent", "status_label", "is_active")
VALUES
(NULL, 0.3000, 1.0000, 0.00, 'Normal', TRUE),
(NULL, 0.1000, 0.3000, 15.00, 'Near expiry', TRUE),
(NULL, 0.0000, 0.1000, 30.00, 'Critical', TRUE);
