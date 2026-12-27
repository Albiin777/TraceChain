# Database Migration & Backward Compatibility Guide

## Applied & Pending Migrations
1. `20261216164949_init` — Initial TraceChain schema (`users`, `retailers`, `products`, `qr_codes`, `inventory_items`, `supply_chain_events`, `blockchain_transactions`, `pricing_slabs`, `sales`, `alerts`, `wastage`).
2. `20261225174500_universal_categories_conditions_custom_props` — Added `public_product_id`, `subcategory`, `brand`, `manufacturer_name`, `country_of_origin`, `batch_number`, `image_url`, `attributes`, `manufacturing_conditions`, nullable `manufacturing_date`/`expiry_date`, `product_custom_properties`, `manufacturing_condition_presets`, and `price_change_history`.
3. `20261228014500_product_type_batch_unit_tracking` — Additive migration adding:
   - Enums `tracking_mode` and `qr_entity_type`
   - Tables `product_types`, `batches`, `product_units`
   - Nullable foreign keys (`product_type_id`, `batch_id`, `unit_id`) and `tracking_mode` (`DEFAULT 'BATCH'`) on `products`, `qr_codes`, `supply_chain_events`, and `blockchain_transactions`
   - Idempotency & payload hash columns (`idempotency_key`, `payload_hash`, `error_message`) on `blockchain_transactions`
   - **Non-destructive legacy backfill**: Generates `PT-LEGACY-<ID8>` and `BAT-LEGACY-<ID8>` rows for any existing `products` rows lacking `product_type_id`/`batch_id`, preserving all existing `product_id` UUIDs, `qr_codes`, `inventory_items`, `sales`, and `supply_chain_events`.

## Applying the Migration Safely
When PostgreSQL is running at `localhost:5432`:
```bash
cd apps/backend
npx prisma migrate deploy
npx prisma generate
```
No `prisma migrate reset` or destructive table drops are needed or permitted.

## Backward Compatibility Notes
- Legacy `POST /api/products/register` and `POST /api/v1/batches` continue working without requiring `productTypeId`.
- Existing retailer `InventoryItem`, `Sale`, `Alert`, and `Wastage` relations to `Product.productId` remain intact across `BATCH`, `INDIVIDUAL`, and `HYBRID` modes.
- Public `GET /api/products/:identifier` and `GET /api/v1/qr/:codeData` exclude `inventoryItems` and retailer `priceChanges` to protect retailer-private commercial data.
