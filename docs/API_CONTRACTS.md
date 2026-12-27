# TraceChain Backend API Contracts (`/api/v1` & `/api`)

## Authentication
- `POST /api/v1/auth/register` — Public user registration (`MANUFACTURER`, `SUPPLIER`, `CARRIER`, `RETAILER`, `CONSUMER`).
- `POST /api/v1/auth/login` — Returns JWT (`1d`) and user profile (`userId`, `name`, `email`, `role`, `organization`, `status`).

## Categories & Attributes
- `GET /api/v1/categories` — Lists all 17 categories, subcategories, attribute schemas, condition fields, and expiry policies.
- `GET /api/v1/categories/:categoryKey?subcategory=...` — Returns effective policy and attributes for a category/subcategory.

## ProductType Catalogue
- `POST /api/v1/product-types` (`MANUFACTURER`, `ADMIN`) — Create reusable ProductType.
- `GET /api/v1/product-types?search=&category=&subcategory=&mine=` — Search by name, brand, model, SKU, or `publicTypeId`.
- `GET /api/v1/product-types/:identifier` — Lookup by UUID or `publicTypeId`.
- `PATCH /api/v1/product-types/:productTypeId` (`MANUFACTURER` owner / `ADMIN`) — Update defaults & increment `attributeVersion` for future registrations.
- `GET /api/v1/product-types/:productTypeId/attributes` — Merged standard + custom attribute definitions + defaults.

## Registrations (3 Modes)
- `POST /api/v1/registrations/batch` (`MANUFACTURER`) — Mode 1: Batch-only registration (`Batch` + `Product` + `QrCode` + `SupplyChainEvent` + `BlockchainTransaction`).
- `POST /api/v1/registrations/individual` (`MANUFACTURER`) — Mode 2: Individual serialized unit (`ProductUnit` + `Product` + `QrCode` + `SupplyChainEvent` + `BlockchainTransaction`).
- `POST /api/v1/registrations/hybrid` (`MANUFACTURER`) — Mode 3: Hybrid batch + `units[]` (`Batch` + `Product` + N `ProductUnit`s + Batch QR + N Unit QRs).
- `GET /api/v1/registrations/batches/:identifier` — Batch details & units by UUID, `publicBatchId`, or `batchNumber`.
- `GET /api/v1/batches/:identifier/units` — List tracked units in a hybrid batch.
- `GET /api/v1/units/:identifier` — Lookup unit by UUID, `publicUnitId`, `serialNumber`, or `imei`.

## Products, Custom Properties & Reusable Conditions
- `GET /api/products` & `GET /api/products/:identifier` — Legacy & universal product lookup (UUID or `publicProductId`).
- `POST /api/products/:productId/custom-properties` — Add typed custom property (`409` on duplicate key).
- `PATCH /api/products/:productId/custom-properties/:propertyId/promote` — Submit or approve/reject template promotion.
- `GET|POST|PUT|DELETE /api/v1/manufacturing-conditions/presets` (`MANUFACTURER`) — 1-hour scoped condition presets.

## QR, Lifecycle & Off-Chain Retailer Pricing
- `GET /api/v1/qr/:codeData` — Public QR resolution across `PRODUCT`, `PRODUCT_TYPE`, `BATCH`, and `UNIT` (increments `scanCount`, excludes retailer-private inventory/personal data).
- `POST /api/v1/lifecycle/events` (`MANUFACTURER`, `SUPPLIER`, `CARRIER`, `RETAILER`, `ADMIN`) — Record role-validated lifecycle event & optional custody transfer.
- `GET /api/v1/lifecycle/:targetType/:identifier` — Chronological lifecycle history (`PRODUCT` | `BATCH` | `UNIT`).
- `GET /api/v1/pricing/suggestions/:productId` — Category-aware expiry discount suggestion (`applicable: false` for non-perishables).
- `POST /api/v1/pricing/approve` (`RETAILER`, `ADMIN`) — Requires `approved: true`; updates `InventoryItem.sellingPrice` and logs `PriceChangeHistory` without altering `Product.basePrice`.
- `GET /api/v1/ledger/status` — Reports Fabric Gateway configuration & mode.
