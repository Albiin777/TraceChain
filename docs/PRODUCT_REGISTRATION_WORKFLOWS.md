# Product Registration Workflows

## 1. Catalogue vs. Physical Registration

Manufacturers first select or create a **`ProductType`** in the catalogue, then register physical production under one of three tracking modes:

```mermaid
flowchart TD
    A["Select or Create ProductType"] --> B{"Choose Tracking Mode"}
    B -->|BATCH| C["Batch Only: Batch #, Qty, Mfg/Exp, Conditions"]
    B -->|INDIVIDUAL| D["Individual Item: Serial #, IMEI, Warranty"]
    B -->|HYBRID| E["Hybrid: Batch # + Bulk Unit Serials"]
    C --> F["Atomic Prisma Transaction: Batch + Product + Batch QR + Event + Pending Ledger TX"]
    D --> G["Atomic Prisma Transaction: ProductUnit + Product + Unit QR + Event + Pending Ledger TX"]
    E --> H["Atomic Prisma Transaction: Batch + Product + N Units + Batch QR + N Unit QRs + Events"]
```

## 2. Mode 1: Batch-Only Registration (`BATCH`)
- **Example**: *Organic Basmati Rice* (`PT-...`).
- Creates 1 `Batch` (`BAT-...`), 1 `Product` (`trackingMode: BATCH`), 1 `QrCode` (`entityType: BATCH`), 1 `MANUFACTURED` event, and 1 `BlockchainTransaction` (`PENDING`).

## 3. Mode 2: Individual Item Registration (`INDIVIDUAL`)
- **Example**: *Dell Latitude 5450* (`PT-...`).
- Loads `ProductType.defaultAttributes` automatically.
- Manufacturer chooses whether attribute edits apply **for this registration only** or **update `ProductType` defaults** for future registrations (never mutating historical snapshots).
- Validates unique `(manufacturerId, serialNumber)` and `imei`, then creates 1 `ProductUnit` (`ITEM-...`), 1 `Product` (`trackingMode: INDIVIDUAL`, `quantityOriginal: 1`), and 1 `QrCode` (`entityType: UNIT`).

## 4. Mode 3: Hybrid Registration (`HYBRID`)
- **Example**: 100 laptops in Batch `LOT-2026-A`.
- Supports bulk serial number entry (newline/comma-separated or auto-generated).
- Creates 1 `Batch` + Batch QR **and** N `ProductUnit`s + N individual Unit QRs atomically in a single Prisma transaction.
- Scanning the Batch QR resolves batch metadata and unit list; scanning an individual Unit QR resolves that specific serial number's lifecycle.

## 5. Reusable Manufacturing Conditions (1-Hour TTL)
- Scoped strictly to `(manufacturerId, category, subcategory)` with backend-enforced `expiresAt = updatedAt + 1 hour`.
- Requires explicit click on **`Save Conditions for Reuse`** and **`Fill with Saved Conditions`**.
- Copies only compatible environment/handling conditions into each registered `Batch`/`Product` as an independent JSONB snapshot.
