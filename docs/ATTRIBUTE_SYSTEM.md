# Universal Attribute & Custom Property System

## 1. Category Hierarchy
Defined centrally in [categoryCatalog.ts](file:///D:/B%20TECH/S8/TraceChain%20Main%20Project/TraceChain%20Development/apps/backend/src/config/categoryCatalog.ts) across **17 major categories** and industry subcategories, including:
- Agriculture and Agricultural Products (`grains`, `cereals`, `pulses`, `fruits`, `vegetables`, `spices`, `seeds`, `fertilizers`, `pesticides`, `animal_feed`)
- Food and Beverages (`dairy`, `meat`, `seafood`, `frozen_food`, `packaged_food`, `bakery`, `beverages`, `oils`, `snacks`)
- Pharmaceuticals and Healthcare (`medicines`, `vaccines`, `medical_devices`, `surgical_equipment`, `diagnostics`, `consumables`)
- Electronics and Electrical Products (`mobile_phones`, `computers`, `components`, `batteries`, `appliances`, `cables`, `industrial_electronics`)
- Clothing, Textiles and Fashion; Cosmetics and Personal Care; Chemicals and Industrial Materials; Construction and Building Materials; Automotive and Transportation; Machinery, Tools and Industrial Equipment; Furniture and Household Products; Paper, Books and Stationery; Metals, Minerals and Raw Materials; Plastics, Rubber and Packaging; Energy and Fuels; Livestock and Animal Products; Other / Custom Category.

Each category & subcategory specifies:
- `supportsExpiry` and `requireExpiry` (non-perishables such as laptops, clothing, and steel do not require `expiryDate`)
- `supportsManufacturingDate` and `supportsBatchNumber`
- `supportsDynamicExpiryPricing` (prevents expiry-based markdowns on unrelated categories)
- Typed `attributes` (`TEXT`, `NUMBER`, `BOOLEAN`, `DATE`, `SELECT`, units, min/max, `allowedValues`)
- Compatible `conditionFields` for reusable manufacturing conditions.

## 2. Three Attribute Scopes
1. **`ProductType` Attributes**: Shared model specs (`defaultAttributes`, `attributeDefinitions`, `attributeVersion`) copied as snapshots into new registrations.
2. **Batch Attributes**: Production-run specifics (`batchNumber`, `quantity`, `manufacturingDate`, `expiryDate`, `manufacturingConditions`, `batchAttributes`).
3. **Individual Unit Attributes**: Item-level specifics (`serialNumber`, `imei`, `identifiers`, `warrantyInfo`, `attributeSnapshot`).

## 3. Manufacturer-Defined Custom Properties (`ProductCustomProperty`)
- Added via **`Add New Property`** during registration or later on the product details view (`POST /api/products/:productId/custom-properties`).
- Enforces `@@unique([productId, key])`, data type validation (`TEXT`, `NUMBER`, `BOOLEAN`, `DATE`, `SELECT`), optional `unit`, and `description`.
- Supports optional promotion workflow (`NONE` -> `PENDING_REVIEW` -> `APPROVED`/`REJECTED` by `ADMIN`) so useful custom properties are not automatically promoted into global templates.
