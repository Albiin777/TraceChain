# TraceChain Product Identity Architecture

## Overview

TraceChain separates **reusable product catalogue definitions** from **traceable physical production records**, supporting bulk batches, individually serialized items, and hybrid batches containing tracked units.

```mermaid
erDiagram
    User ||--o{ ProductType : "defines"
    ProductType ||--o{ Batch : "produces"
    ProductType ||--o{ ProductUnit : "defines"
    ProductType ||--o{ Product : "classifies"
    Batch ||--o{ ProductUnit : "contains (HYBRID)"
    Batch ||--o{ Product : "represents"
    ProductUnit ||--o{ Product : "represents (INDIVIDUAL)"
    Product ||--o{ ProductCustomProperty : "extends"
    Product ||--o{ QrCode : "identifies"
    Batch ||--o{ QrCode : "identifies"
    ProductUnit ||--o{ QrCode : "identifies"
    ProductType ||--o{ QrCode : "catalog-qr"
    Product ||--o{ SupplyChainEvent : "tracks"
    Batch ||--o{ SupplyChainEvent : "tracks"
    ProductUnit ||--o{ SupplyChainEvent : "tracks"
    Product ||--o{ InventoryItem : "stocked-at"
    InventoryItem ||--o{ PriceChangeHistory : "retailer-prices"
```

## Core Entities

1. **`ProductType` (`product_types`)**
   - Reusable product template owned by a manufacturer (e.g., *Dell Latitude 5450*, *Organic Basmati Rice*, *Paracetamol 500mg*).
   - Distinguished by `(manufacturerId, name, brand, model, sku)` — product name alone never determines uniqueness.
   - Holds `publicTypeId` (`PT-YYYY-XXXXXXXX`), `defaultAttributes`, `attributeDefinitions`, `attributeVersion`, and `defaultTrackingMode`.
2. **`Product` (`products`)**
   - Canonical traceability record preserving backward compatibility with `InventoryItem`, `Sale`, `Alert`, `Wastage`, `PricingSlab`, `QrCode`, and `SupplyChainEvent`.
   - Carries `trackingMode` (`INDIVIDUAL` | `BATCH` | `HYBRID`), `productTypeId`, optional `batchId`, optional `unitId`, `publicProductId` (`TC-...` / `BAT-...` / `ITEM-...`), and immutable snapshots (`attributes`, `manufacturingConditions`, `attributeVersion`).
3. **`Batch` (`batches`)**
   - Distinct production run (`BAT-YYYY-XXXXXXXX`) linked to a `ProductType`.
   - Enforces `(manufacturerId, productTypeId, batchNumber)` uniqueness so every production run creates a new Batch ID.
   - Stores `quantity`, `unit`, `manufacturingDate`, optional `expiryDate`, `manufacturingConditions`, and `batchAttributes`.
4. **`ProductUnit` (`product_units`)**
   - Individually tracked physical unit (`ITEM-YYYY-XXXXXXXX`), either standalone (`INDIVIDUAL`) or inside a `HYBRID` batch (`batchId != null`).
   - Enforces manufacturer-scoped unique `serialNumber` and globally unique `imei` (when provided).
   - Stores `attributeSnapshot`, `warrantyInfo`, `identifiers`, and independent lifecycle status.
5. **`QrCode` (`qr_codes`)**
   - Unified permanent QR identity table supporting `PRODUCT`, `PRODUCT_TYPE`, `BATCH`, and `UNIT` (`entityType`).
   - Stores a permanent `codeData` token and `redirectUrl` rather than embedding mutable product state.
