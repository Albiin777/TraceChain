# Hyperledger Fabric Go Chaincode (`chaincode/tracechain`)

## 1. Environment & Dependencies
- Location: `chaincode/tracechain/`
- Go version: `1.25.0`
- Dependencies (`go.mod`):
  - `github.com/hyperledger/fabric-contract-api-go/v2 v2.2.0`
  - `github.com/hyperledger/fabric-chaincode-go/v2 v2.0.0`
  - `github.com/hyperledger/fabric-protos-go-apiv2 v0.3.4`

## 2. Ledger Key Prefixes (Composite Keys)
| Entity / Index | Object Type | Key Structure |
|---|---|---|
| ProductType | `PT` | `PT~<productTypeId>` |
| ProductType Uniqueness | `PTIDX` | `PTIDX~<mspId>~<sha256(name\|brand\|model\|sku)>` |
| Batch | `BATCH` | `BATCH~<batchId>` |
| Batch Number Uniqueness | `BATCHIDX` | `BATCHIDX~<mspId>~<productTypeId>~<batchNumber>` |
| ProductUnit | `UNIT` | `UNIT~<unitId>` |
| Serial Uniqueness | `SERIALIDX` | `SERIALIDX~<mspId>~<serialNumber>` |
| Hybrid Batch-Unit Link | `BATCHUNIT` | `BATCHUNIT~<batchId>~<unitId>` |
| Lifecycle Event | `EVENT` | `EVENT~<targetType>~<targetId>~<timestamp>~<eventId>` |

## 3. Implemented Smart Contract Transactions
- **ProductType**: `RegisterProductType`, `GetProductType`, `UpdateProductType`, `GetProductTypeHistory`
- **Batch**: `RegisterBatch`, `GetBatch`, `UpdateBatchStatus`, `GetBatchHistory`
- **ProductUnit**: `RegisterProductUnit`, `GetProductUnit`, `UpdateProductUnitStatus`, `GetProductUnitHistory`
- **Hybrid**: `AddProductUnitToBatch`, `GetBatchUnits`
- **Lifecycle**: `RecordSupplyChainEvent`, `TransferOwnership`, `GetLifecycleHistory`

## 4. Access Control & Off-Chain Boundaries
- Client identity is resolved exclusively from `ctx.GetClientIdentity()` (`GetMSPID()`, `GetID()`, and X.509 `role` attribute with deterministic MSP fallback for standard test networks). Client-supplied roles are never trusted.
- `CONSUMER` is restricted to read/query transactions.
- **Pricing is strictly off-chain**: `Batch`, `ProductType`, and `ProductUnit` structs contain zero price, discount, or retailer inventory fields.

## 5. Backend–Fabric Integration Status
- `apps/backend/src/services/fabricGateway.service.ts` implements idempotent `BlockchainTransaction` persistence (`idempotencyKey`, `payloadHash`, `smartContractId`, `status: PENDING`) in PostgreSQL.
- Live Fabric Gateway submission (`@hyperledger/fabric-gateway` gRPC client) is **pending** channel/crypto material configuration (`FABRIC_ENABLED=true`, `FABRIC_MSP_ID`, `FABRIC_PEER_ENDPOINT`, `FABRIC_CERT_PATH`, `FABRIC_KEY_PATH`, `FABRIC_TLS_CERT_PATH`) and is honestly reported via `GET /api/v1/ledger/status` without fabricating `CONFIRMED` transactions.
