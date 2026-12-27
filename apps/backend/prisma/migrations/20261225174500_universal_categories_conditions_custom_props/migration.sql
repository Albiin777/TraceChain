-- CreateEnum
CREATE TYPE "property_data_type" AS ENUM ('TEXT', 'NUMBER', 'BOOLEAN', 'DATE', 'SELECT');

-- CreateEnum
CREATE TYPE "promotion_status" AS ENUM ('NONE', 'PENDING_REVIEW', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "inventory_items" ADD COLUMN     "dynamic_pricing_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "selling_price" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "attributes" JSONB,
ADD COLUMN     "batch_number" TEXT,
ADD COLUMN     "brand" TEXT,
ADD COLUMN     "country_of_origin" TEXT,
ADD COLUMN     "image_url" TEXT,
ADD COLUMN     "manufacturer_name" TEXT,
ADD COLUMN     "manufacturing_conditions" JSONB,
ADD COLUMN     "public_product_id" TEXT,
ADD COLUMN     "subcategory" TEXT,
ALTER COLUMN "manufacturing_date" DROP NOT NULL,
ALTER COLUMN "expiry_date" DROP NOT NULL;

-- CreateTable
CREATE TABLE "product_custom_properties" (
    "property_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "data_type" "property_data_type" NOT NULL,
    "value" JSONB NOT NULL,
    "unit" TEXT,
    "description" TEXT,
    "promotion_status" "promotion_status" NOT NULL DEFAULT 'NONE',
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_custom_properties_pkey" PRIMARY KEY ("property_id")
);

-- CreateTable
CREATE TABLE "manufacturing_condition_presets" (
    "preset_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "manufacturer_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "subcategory" TEXT NOT NULL,
    "conditions" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "manufacturing_condition_presets_pkey" PRIMARY KEY ("preset_id")
);

-- CreateTable
CREATE TABLE "price_change_history" (
    "change_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "retailer_id" UUID,
    "inventory_id" UUID,
    "previous_price" DECIMAL(10,2) NOT NULL,
    "new_price" DECIMAL(10,2) NOT NULL,
    "suggested_price" DECIMAL(10,2),
    "discount_percent" DECIMAL(5,2),
    "reason" TEXT,
    "changed_by" UUID NOT NULL,
    "approved_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_change_history_pkey" PRIMARY KEY ("change_id")
);

-- CreateIndex
CREATE INDEX "idx_custom_props_product" ON "product_custom_properties"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_custom_properties_product_id_key_key" ON "product_custom_properties"("product_id", "key");

-- CreateIndex
CREATE INDEX "idx_condition_presets_expires_at" ON "manufacturing_condition_presets"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "manufacturing_condition_presets_manufacturer_id_category_su_key" ON "manufacturing_condition_presets"("manufacturer_id", "category", "subcategory");

-- CreateIndex
CREATE INDEX "idx_price_history_product" ON "price_change_history"("product_id", "approved_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "products_public_product_id_key" ON "products"("public_product_id");

-- CreateIndex
CREATE INDEX "idx_products_category_sub" ON "products"("category", "subcategory");

-- AddForeignKey
ALTER TABLE "product_custom_properties" ADD CONSTRAINT "product_custom_properties_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("product_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_custom_properties" ADD CONSTRAINT "product_custom_properties_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manufacturing_condition_presets" ADD CONSTRAINT "manufacturing_condition_presets_manufacturer_id_fkey" FOREIGN KEY ("manufacturer_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_change_history" ADD CONSTRAINT "price_change_history_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("product_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_change_history" ADD CONSTRAINT "price_change_history_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers"("retailer_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_change_history" ADD CONSTRAINT "price_change_history_inventory_id_fkey" FOREIGN KEY ("inventory_id") REFERENCES "inventory_items"("inventory_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_change_history" ADD CONSTRAINT "price_change_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
