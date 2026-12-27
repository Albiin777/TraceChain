-- CreateEnum
CREATE TYPE "tracking_mode" AS ENUM ('INDIVIDUAL', 'BATCH', 'HYBRID');

-- CreateEnum
CREATE TYPE "qr_entity_type" AS ENUM ('PRODUCT', 'PRODUCT_TYPE', 'BATCH', 'UNIT');

-- CreateTable
CREATE TABLE "product_types" (
    "product_type_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "public_type_id" TEXT NOT NULL,
    "manufacturer_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT,
    "model" TEXT,
    "sku" TEXT,
    "category" TEXT NOT NULL,
    "subcategory" TEXT,
    "description" TEXT,
    "manufacturer_name" TEXT,
    "country_of_origin" TEXT,
    "image_url" TEXT,
    "default_attributes" JSONB,
    "attribute_definitions" JSONB,
    "attribute_version" INTEGER NOT NULL DEFAULT 1,
    "default_tracking_mode" "tracking_mode" NOT NULL DEFAULT 'BATCH',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_types_pkey" PRIMARY KEY ("product_type_id")
);

-- CreateTable
CREATE TABLE "batches" (
    "batch_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "public_batch_id" TEXT NOT NULL,
    "product_type_id" UUID NOT NULL,
    "batch_number" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "manufacturing_date" DATE,
    "expiry_date" DATE,
    "manufacturing_conditions" JSONB,
    "batch_attributes" JSONB,
    "manufacturer_id" UUID NOT NULL,
    "current_owner_id" UUID,
    "status" "product_status" NOT NULL DEFAULT 'REGISTERED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "batches_pkey" PRIMARY KEY ("batch_id")
);

-- CreateTable
CREATE TABLE "product_units" (
    "unit_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "public_unit_id" TEXT NOT NULL,
    "product_type_id" UUID NOT NULL,
    "batch_id" UUID,
    "manufacturer_id" UUID NOT NULL,
    "serial_number" TEXT NOT NULL,
    "imei" TEXT,
    "identifiers" JSONB,
    "attribute_snapshot" JSONB,
    "manufacturing_date" DATE,
    "warranty_info" JSONB,
    "current_owner_id" UUID,
    "status" "product_status" NOT NULL DEFAULT 'REGISTERED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_units_pkey" PRIMARY KEY ("unit_id")
);

-- AlterTable: products (purely additive)
ALTER TABLE "products" ADD COLUMN     "attribute_version" INTEGER,
ADD COLUMN     "batch_id" UUID,
ADD COLUMN     "product_type_id" UUID,
ADD COLUMN     "tracking_mode" "tracking_mode" NOT NULL DEFAULT 'BATCH',
ADD COLUMN     "unit_id" UUID;

-- AlterTable: qr_codes (purely additive)
ALTER TABLE "qr_codes" ADD COLUMN     "batch_id" UUID,
ADD COLUMN     "entity_type" "qr_entity_type" NOT NULL DEFAULT 'PRODUCT',
ADD COLUMN     "product_type_id" UUID,
ADD COLUMN     "unit_id" UUID,
ALTER COLUMN "product_id" DROP NOT NULL;

-- AlterTable: supply_chain_events (purely additive)
ALTER TABLE "supply_chain_events" ADD COLUMN     "batch_id" UUID,
ADD COLUMN     "unit_id" UUID,
ALTER COLUMN "product_id" DROP NOT NULL;

-- AlterTable: blockchain_transactions (purely additive)
ALTER TABLE "blockchain_transactions" ADD COLUMN     "batch_id" UUID,
ADD COLUMN     "error_message" TEXT,
ADD COLUMN     "idempotency_key" TEXT,
ADD COLUMN     "payload_hash" TEXT,
ADD COLUMN     "product_type_id" UUID,
ADD COLUMN     "unit_id" UUID,
ALTER COLUMN "product_id" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "product_types_public_type_id_key" ON "product_types"("public_type_id");
CREATE INDEX "idx_product_types_mfg_name" ON "product_types"("manufacturer_id", "name");
CREATE INDEX "idx_product_types_brand_model" ON "product_types"("brand", "model");
CREATE INDEX "idx_product_types_sku" ON "product_types"("sku");
CREATE INDEX "idx_product_types_cat_sub" ON "product_types"("category", "subcategory");

CREATE UNIQUE INDEX "batches_public_batch_id_key" ON "batches"("public_batch_id");
CREATE UNIQUE INDEX "uq_batch_mfg_type_number" ON "batches"("manufacturer_id", "product_type_id", "batch_number");
CREATE INDEX "idx_batches_product_type" ON "batches"("product_type_id");
CREATE INDEX "idx_batches_status" ON "batches"("status");

CREATE UNIQUE INDEX "product_units_public_unit_id_key" ON "product_units"("public_unit_id");
CREATE UNIQUE INDEX "product_units_imei_key" ON "product_units"("imei");
CREATE UNIQUE INDEX "uq_unit_mfg_serial" ON "product_units"("manufacturer_id", "serial_number");
CREATE INDEX "idx_units_product_type" ON "product_units"("product_type_id");
CREATE INDEX "idx_units_batch" ON "product_units"("batch_id");
CREATE INDEX "idx_units_status" ON "product_units"("status");

CREATE INDEX "idx_products_product_type" ON "products"("product_type_id");
CREATE INDEX "idx_products_batch" ON "products"("batch_id");
CREATE INDEX "idx_products_unit" ON "products"("unit_id");

CREATE INDEX "idx_qr_codes_batch_id" ON "qr_codes"("batch_id");
CREATE INDEX "idx_qr_codes_unit_id" ON "qr_codes"("unit_id");

CREATE INDEX "idx_events_batch_time" ON "supply_chain_events"("batch_id", "event_timestamp");
CREATE INDEX "idx_events_unit_time" ON "supply_chain_events"("unit_id", "event_timestamp");

CREATE UNIQUE INDEX "blockchain_transactions_idempotency_key_key" ON "blockchain_transactions"("idempotency_key");
CREATE INDEX "idx_tx_batch_id" ON "blockchain_transactions"("batch_id");
CREATE INDEX "idx_tx_unit_id" ON "blockchain_transactions"("unit_id");

-- AddForeignKey
ALTER TABLE "product_types" ADD CONSTRAINT "product_types_manufacturer_id_fkey" FOREIGN KEY ("manufacturer_id") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "batches" ADD CONSTRAINT "batches_product_type_id_fkey" FOREIGN KEY ("product_type_id") REFERENCES "product_types"("product_type_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "batches" ADD CONSTRAINT "batches_manufacturer_id_fkey" FOREIGN KEY ("manufacturer_id") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "batches" ADD CONSTRAINT "batches_current_owner_id_fkey" FOREIGN KEY ("current_owner_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "product_units" ADD CONSTRAINT "product_units_product_type_id_fkey" FOREIGN KEY ("product_type_id") REFERENCES "product_types"("product_type_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "product_units" ADD CONSTRAINT "product_units_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("batch_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "product_units" ADD CONSTRAINT "product_units_manufacturer_id_fkey" FOREIGN KEY ("manufacturer_id") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "product_units" ADD CONSTRAINT "product_units_current_owner_id_fkey" FOREIGN KEY ("current_owner_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "products" ADD CONSTRAINT "products_product_type_id_fkey" FOREIGN KEY ("product_type_id") REFERENCES "product_types"("product_type_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "products_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("batch_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "products_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "product_units"("unit_id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_product_type_id_fkey" FOREIGN KEY ("product_type_id") REFERENCES "product_types"("product_type_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("batch_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "product_units"("unit_id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "supply_chain_events" ADD CONSTRAINT "supply_chain_events_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("batch_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "supply_chain_events" ADD CONSTRAINT "supply_chain_events_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "product_units"("unit_id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "blockchain_transactions" ADD CONSTRAINT "blockchain_transactions_product_type_id_fkey" FOREIGN KEY ("product_type_id") REFERENCES "product_types"("product_type_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "blockchain_transactions" ADD CONSTRAINT "blockchain_transactions_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("batch_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "blockchain_transactions" ADD CONSTRAINT "blockchain_transactions_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "product_units"("unit_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Safe non-destructive backfill for any legacy products lacking ProductType / Batch references
INSERT INTO "product_types" (
    "product_type_id",
    "public_type_id",
    "manufacturer_id",
    "name",
    "brand",
    "sku",
    "category",
    "subcategory",
    "description",
    "manufacturer_name",
    "country_of_origin",
    "image_url",
    "default_attributes",
    "default_tracking_mode"
)
SELECT
    p."product_id",
    'PT-LEGACY-' || UPPER(SUBSTRING(p."product_id"::text, 1, 8)),
    p."created_by",
    p."name",
    p."brand",
    p."sku",
    COALESCE(p."category", 'other_custom'),
    p."subcategory",
    p."description",
    p."manufacturer_name",
    p."country_of_origin",
    p."image_url",
    p."attributes",
    'BATCH'::"tracking_mode"
FROM "products" p
WHERE p."product_type_id" IS NULL
ON CONFLICT DO NOTHING;

INSERT INTO "batches" (
    "batch_id",
    "public_batch_id",
    "product_type_id",
    "batch_number",
    "quantity",
    "unit",
    "manufacturing_date",
    "expiry_date",
    "manufacturing_conditions",
    "batch_attributes",
    "manufacturer_id",
    "current_owner_id",
    "status"
)
SELECT
    p."product_id",
    'BAT-LEGACY-' || UPPER(SUBSTRING(p."product_id"::text, 1, 8)),
    p."product_id",
    COALESCE(NULLIF(p."batch_number", ''), 'LEGACY-' || UPPER(SUBSTRING(p."product_id"::text, 1, 8))),
    p."quantity_original",
    p."unit",
    p."manufacturing_date",
    p."expiry_date",
    p."manufacturing_conditions",
    p."attributes",
    p."created_by",
    p."current_owner_id",
    p."status"
FROM "products" p
WHERE p."batch_id" IS NULL
ON CONFLICT DO NOTHING;

UPDATE "products" p
SET
    "product_type_id" = p."product_id",
    "batch_id" = p."product_id",
    "attribute_version" = 1
WHERE p."product_type_id" IS NULL;

UPDATE "qr_codes" q
SET "batch_id" = q."product_id"
WHERE q."product_id" IS NOT NULL
  AND q."batch_id" IS NULL
  AND EXISTS (SELECT 1 FROM "batches" b WHERE b."batch_id" = q."product_id");
