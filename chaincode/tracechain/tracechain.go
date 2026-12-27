package main

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/hyperledger/fabric-contract-api-go/v2/contractapi"
)

// TraceChainContract implements universal product catalogue, batch, individual unit,
// hybrid tracking, and supply-chain lifecycle transactions on Hyperledger Fabric.
type TraceChainContract struct {
	contractapi.Contract
}

// ---------------------------------------------------------------------------
// 1. ProductType Transactions
// ---------------------------------------------------------------------------

// RegisterProductType creates a reusable product catalogue definition owned by the caller's MSP.
func (c *TraceChainContract) RegisterProductType(
	ctx contractapi.TransactionContextInterface,
	productTypeID string,
	publicTypeID string,
	name string,
	brand string,
	model string,
	sku string,
	category string,
	subcategory string,
	description string,
	manufacturerName string,
	countryOfOrigin string,
	defaultAttributesJSON string,
	attributeDefinitionsJSON string,
) (*ProductType, error) {
	caller, err := requireRoles(ctx, RoleManufacturer, RoleAdmin)
	if err != nil {
		return nil, err
	}

	if strings.TrimSpace(productTypeID) == "" || strings.TrimSpace(publicTypeID) == "" ||
		strings.TrimSpace(name) == "" || strings.TrimSpace(category) == "" {
		return nil, fmt.Errorf("productTypeId, publicTypeId, name, and category are required")
	}

	ptKey, err := buildProductTypeKey(ctx, productTypeID)
	if err != nil {
		return nil, err
	}
	existing, err := ctx.GetStub().GetState(ptKey)
	if err != nil {
		return nil, fmt.Errorf("failed to read ProductType state: %v", err)
	}
	if existing != nil {
		return nil, fmt.Errorf("ProductType %s already exists", productTypeID)
	}

	fpKey, err := buildProductTypeFingerprintKey(ctx, caller.MSPID, name, brand, model, sku)
	if err != nil {
		return nil, err
	}
	existingIdx, err := ctx.GetStub().GetState(fpKey)
	if err != nil {
		return nil, fmt.Errorf("failed to read ProductType uniqueness index: %v", err)
	}
	if existingIdx != nil {
		return nil, fmt.Errorf("a ProductType with matching name/brand/model/sku already exists for %s", caller.MSPID)
	}

	var defaultAttrs map[string]interface{}
	if strings.TrimSpace(defaultAttributesJSON) != "" {
		if err := json.Unmarshal([]byte(defaultAttributesJSON), &defaultAttrs); err != nil {
			return nil, fmt.Errorf("invalid defaultAttributesJSON: %v", err)
		}
	}

	var attrDefs []interface{}
	if strings.TrimSpace(attributeDefinitionsJSON) != "" {
		if err := json.Unmarshal([]byte(attributeDefinitionsJSON), &attrDefs); err != nil {
			return nil, fmt.Errorf("invalid attributeDefinitionsJSON: %v", err)
		}
	}

	now, err := getTxTimestampISO(ctx)
	if err != nil {
		return nil, err
	}

	if strings.TrimSpace(manufacturerName) == "" {
		manufacturerName = caller.MSPID
	}

	pt := &ProductType{
		DocType:              "ProductType",
		ProductTypeID:        productTypeID,
		PublicTypeID:         publicTypeID,
		Name:                 strings.TrimSpace(name),
		Brand:                strings.TrimSpace(brand),
		Model:                strings.TrimSpace(model),
		SKU:                  strings.TrimSpace(sku),
		Category:             strings.TrimSpace(category),
		Subcategory:          strings.TrimSpace(subcategory),
		Description:          strings.TrimSpace(description),
		ManufacturerName:     strings.TrimSpace(manufacturerName),
		ManufacturerMSPID:    caller.MSPID,
		CountryOfOrigin:      strings.TrimSpace(countryOfOrigin),
		DefaultAttributes:    defaultAttrs,
		AttributeDefinitions: attrDefs,
		AttributeVersion:     1,
		Active:               true,
		CreatedAt:            now,
		UpdatedAt:            now,
	}

	ptBytes, err := json.Marshal(pt)
	if err != nil {
		return nil, err
	}
	if err := ctx.GetStub().PutState(ptKey, ptBytes); err != nil {
		return nil, err
	}
	if err := ctx.GetStub().PutState(fpKey, []byte(productTypeID)); err != nil {
		return nil, err
	}

	_ = emitEvent(ctx, "ProductTypeRegistered", map[string]interface{}{
		"productTypeId":     pt.ProductTypeID,
		"publicTypeId":      pt.PublicTypeID,
		"manufacturerMspId": pt.ManufacturerMSPID,
		"timestamp":         now,
	})

	return pt, nil
}

// GetProductType retrieves a ProductType by ID (public/all roles permitted).
func (c *TraceChainContract) GetProductType(
	ctx contractapi.TransactionContextInterface,
	productTypeID string,
) (*ProductType, error) {
	if strings.TrimSpace(productTypeID) == "" {
		return nil, fmt.Errorf("productTypeId is required")
	}
	ptKey, err := buildProductTypeKey(ctx, productTypeID)
	if err != nil {
		return nil, err
	}
	bytes, err := ctx.GetStub().GetState(ptKey)
	if err != nil {
		return nil, fmt.Errorf("failed to read ProductType: %v", err)
	}
	if bytes == nil {
		return nil, fmt.Errorf("ProductType %s does not exist", productTypeID)
	}
	var pt ProductType
	if err := json.Unmarshal(bytes, &pt); err != nil {
		return nil, err
	}
	return &pt, nil
}

// UpdateProductType updates default attributes/definitions for future registrations without mutating historical snapshots.
func (c *TraceChainContract) UpdateProductType(
	ctx contractapi.TransactionContextInterface,
	productTypeID string,
	description string,
	defaultAttributesJSON string,
	attributeDefinitionsJSON string,
	active bool,
) (*ProductType, error) {
	caller, err := requireRoles(ctx, RoleManufacturer, RoleAdmin)
	if err != nil {
		return nil, err
	}

	pt, err := c.GetProductType(ctx, productTypeID)
	if err != nil {
		return nil, err
	}
	if caller.Role != RoleAdmin && pt.ManufacturerMSPID != caller.MSPID {
		return nil, fmt.Errorf("access denied: only owning MSP %s or ADMIN can update ProductType %s", pt.ManufacturerMSPID, productTypeID)
	}

	if strings.TrimSpace(description) != "" {
		pt.Description = strings.TrimSpace(description)
	}
	if strings.TrimSpace(defaultAttributesJSON) != "" {
		var attrs map[string]interface{}
		if err := json.Unmarshal([]byte(defaultAttributesJSON), &attrs); err != nil {
			return nil, fmt.Errorf("invalid defaultAttributesJSON: %v", err)
		}
		pt.DefaultAttributes = attrs
	}
	if strings.TrimSpace(attributeDefinitionsJSON) != "" {
		var defs []interface{}
		if err := json.Unmarshal([]byte(attributeDefinitionsJSON), &defs); err != nil {
			return nil, fmt.Errorf("invalid attributeDefinitionsJSON: %v", err)
		}
		pt.AttributeDefinitions = defs
	}

	now, err := getTxTimestampISO(ctx)
	if err != nil {
		return nil, err
	}

	pt.AttributeVersion++
	pt.Active = active
	pt.UpdatedAt = now

	ptKey, _ := buildProductTypeKey(ctx, productTypeID)
	ptBytes, err := json.Marshal(pt)
	if err != nil {
		return nil, err
	}
	if err := ctx.GetStub().PutState(ptKey, ptBytes); err != nil {
		return nil, err
	}

	_ = emitEvent(ctx, "ProductTypeUpdated", map[string]interface{}{
		"productTypeId":    pt.ProductTypeID,
		"attributeVersion": pt.AttributeVersion,
		"timestamp":        now,
	})

	return pt, nil
}

// GetProductTypeHistory returns ledger modification history for a ProductType.
func (c *TraceChainContract) GetProductTypeHistory(
	ctx contractapi.TransactionContextInterface,
	productTypeID string,
) ([]HistoryRecord, error) {
	ptKey, err := buildProductTypeKey(ctx, productTypeID)
	if err != nil {
		return nil, err
	}
	return readKeyHistory(ctx, ptKey)
}

// ---------------------------------------------------------------------------
// 2. Batch Transactions
// ---------------------------------------------------------------------------

// RegisterBatch records a new production batch linked to an existing ProductType.
func (c *TraceChainContract) RegisterBatch(
	ctx contractapi.TransactionContextInterface,
	batchID string,
	publicBatchID string,
	productTypeID string,
	productID string,
	trackingMode string,
	batchNumber string,
	quantity int64,
	unit string,
	manufacturingDate string,
	expiryDate string,
	attributesJSON string,
	conditionsJSON string,
	qrCodeData string,
) (*Batch, error) {
	caller, err := requireRoles(ctx, RoleManufacturer, RoleAdmin)
	if err != nil {
		return nil, err
	}

	if strings.TrimSpace(batchID) == "" || strings.TrimSpace(publicBatchID) == "" ||
		strings.TrimSpace(productTypeID) == "" || strings.TrimSpace(batchNumber) == "" ||
		strings.TrimSpace(unit) == "" || quantity <= 0 {
		return nil, fmt.Errorf("batchId, publicBatchId, productTypeId, batchNumber, unit, and positive quantity are required")
	}

	if trackingMode != "BATCH" && trackingMode != "HYBRID" {
		return nil, fmt.Errorf("trackingMode for a Batch must be BATCH or HYBRID")
	}

	pt, err := c.GetProductType(ctx, productTypeID)
	if err != nil {
		return nil, err
	}
	if !pt.Active {
		return nil, fmt.Errorf("ProductType %s is inactive", productTypeID)
	}
	if caller.Role != RoleAdmin && pt.ManufacturerMSPID != caller.MSPID {
		return nil, fmt.Errorf("access denied: MSP %s cannot register a batch for ProductType owned by %s", caller.MSPID, pt.ManufacturerMSPID)
	}

	batchKey, err := buildBatchKey(ctx, batchID)
	if err != nil {
		return nil, err
	}
	if existing, err := ctx.GetStub().GetState(batchKey); err != nil {
		return nil, err
	} else if existing != nil {
		return nil, fmt.Errorf("batch %s already exists", batchID)
	}

	bnKey, err := buildBatchNumberIndexKey(ctx, caller.MSPID, productTypeID, batchNumber)
	if err != nil {
		return nil, err
	}
	if existingBN, err := ctx.GetStub().GetState(bnKey); err != nil {
		return nil, err
	} else if existingBN != nil {
		return nil, fmt.Errorf("batch number %s already exists for ProductType %s", batchNumber, productTypeID)
	}

	var attrs map[string]interface{}
	if strings.TrimSpace(attributesJSON) != "" {
		if err := json.Unmarshal([]byte(attributesJSON), &attrs); err != nil {
			return nil, fmt.Errorf("invalid attributesJSON: %v", err)
		}
	}

	var conds map[string]interface{}
	if strings.TrimSpace(conditionsJSON) != "" {
		if err := json.Unmarshal([]byte(conditionsJSON), &conds); err != nil {
			return nil, fmt.Errorf("invalid conditionsJSON: %v", err)
		}
	}

	now, err := getTxTimestampISO(ctx)
	if err != nil {
		return nil, err
	}

	batch := &Batch{
		DocType:                 "Batch",
		BatchID:                 batchID,
		PublicBatchID:           publicBatchID,
		ProductTypeID:           productTypeID,
		ProductID:               productID,
		PublicProductID:         publicBatchID,
		TrackingMode:            trackingMode,
		Name:                    pt.Name,
		Category:                pt.Category,
		Subcategory:             pt.Subcategory,
		Brand:                   pt.Brand,
		ManufacturerName:        pt.ManufacturerName,
		ManufacturerMSPID:       caller.MSPID,
		BatchNumber:             strings.TrimSpace(batchNumber),
		Quantity:                quantity,
		Unit:                    strings.TrimSpace(unit),
		CountryOfOrigin:         pt.CountryOfOrigin,
		ManufacturingDate:       strings.TrimSpace(manufacturingDate),
		ExpiryDate:              strings.TrimSpace(expiryDate),
		Attributes:              attrs,
		ManufacturingConditions: conds,
		Status:                  "REGISTERED",
		CurrentOwnerMSPID:       caller.MSPID,
		CurrentOwnerID:          caller.ID,
		QRCodeData:              strings.TrimSpace(qrCodeData),
		CreatedAt:               now,
		UpdatedAt:               now,
	}

	batchBytes, err := json.Marshal(batch)
	if err != nil {
		return nil, err
	}
	if err := ctx.GetStub().PutState(batchKey, batchBytes); err != nil {
		return nil, err
	}
	if err := ctx.GetStub().PutState(bnKey, []byte(batchID)); err != nil {
		return nil, err
	}

	_ = emitEvent(ctx, "BatchRegistered", map[string]interface{}{
		"batchId":       batch.BatchID,
		"publicBatchId": batch.PublicBatchID,
		"productTypeId": batch.ProductTypeID,
		"trackingMode":  batch.TrackingMode,
		"quantity":      batch.Quantity,
		"timestamp":     now,
	})

	return batch, nil
}

// GetBatch retrieves a Batch by ID.
func (c *TraceChainContract) GetBatch(
	ctx contractapi.TransactionContextInterface,
	batchID string,
) (*Batch, error) {
	if strings.TrimSpace(batchID) == "" {
		return nil, fmt.Errorf("batchId is required")
	}
	batchKey, err := buildBatchKey(ctx, batchID)
	if err != nil {
		return nil, err
	}
	bytes, err := ctx.GetStub().GetState(batchKey)
	if err != nil {
		return nil, fmt.Errorf("failed to read batch: %v", err)
	}
	if bytes == nil {
		return nil, fmt.Errorf("batch %s does not exist", batchID)
	}
	var batch Batch
	if err := json.Unmarshal(bytes, &batch); err != nil {
		return nil, err
	}
	return &batch, nil
}

// UpdateBatchStatus updates lifecycle status of a Batch (owner MSP or ADMIN only).
func (c *TraceChainContract) UpdateBatchStatus(
	ctx contractapi.TransactionContextInterface,
	batchID string,
	newStatus string,
) (*Batch, error) {
	caller, err := requireRoles(ctx, RoleManufacturer, RoleSupplier, RoleCarrier, RoleRetailer, RoleAdmin)
	if err != nil {
		return nil, err
	}
	if !isValidBatchStatus(newStatus) {
		return nil, fmt.Errorf("invalid status %s", newStatus)
	}

	batch, err := c.GetBatch(ctx, batchID)
	if err != nil {
		return nil, err
	}
	if caller.Role != RoleAdmin && batch.CurrentOwnerMSPID != caller.MSPID {
		return nil, fmt.Errorf("access denied: caller MSP %s does not own batch %s (owner: %s)", caller.MSPID, batchID, batch.CurrentOwnerMSPID)
	}
	if newStatus == "RECALLED" && caller.Role != RoleManufacturer && caller.Role != RoleAdmin {
		return nil, fmt.Errorf("only MANUFACTURER or ADMIN can recall a batch")
	}

	now, err := getTxTimestampISO(ctx)
	if err != nil {
		return nil, err
	}
	batch.Status = newStatus
	batch.UpdatedAt = now

	batchKey, _ := buildBatchKey(ctx, batchID)
	batchBytes, err := json.Marshal(batch)
	if err != nil {
		return nil, err
	}
	if err := ctx.GetStub().PutState(batchKey, batchBytes); err != nil {
		return nil, err
	}

	_ = emitEvent(ctx, "BatchStatusUpdated", map[string]interface{}{
		"batchId":   batchID,
		"status":    newStatus,
		"actorMsp":  caller.MSPID,
		"timestamp": now,
	})
	return batch, nil
}

// GetBatchHistory returns ledger history for a Batch.
func (c *TraceChainContract) GetBatchHistory(
	ctx contractapi.TransactionContextInterface,
	batchID string,
) ([]HistoryRecord, error) {
	batchKey, err := buildBatchKey(ctx, batchID)
	if err != nil {
		return nil, err
	}
	return readKeyHistory(ctx, batchKey)
}

// ---------------------------------------------------------------------------
// 3. Individual ProductUnit & Hybrid Transactions
// ---------------------------------------------------------------------------

// RegisterProductUnit records an individually tracked physical unit (standalone or linked to a HYBRID batch).
func (c *TraceChainContract) RegisterProductUnit(
	ctx contractapi.TransactionContextInterface,
	unitID string,
	publicUnitID string,
	productTypeID string,
	batchID string,
	productID string,
	serialNumber string,
	imei string,
	identifiersJSON string,
	attributesJSON string,
	manufacturingDate string,
	warrantyMonths int,
	qrCodeData string,
) (*ProductUnit, error) {
	caller, err := requireRoles(ctx, RoleManufacturer, RoleAdmin)
	if err != nil {
		return nil, err
	}

	if strings.TrimSpace(unitID) == "" || strings.TrimSpace(publicUnitID) == "" ||
		strings.TrimSpace(productTypeID) == "" || strings.TrimSpace(serialNumber) == "" {
		return nil, fmt.Errorf("unitId, publicUnitId, productTypeId, and serialNumber are required")
	}

	pt, err := c.GetProductType(ctx, productTypeID)
	if err != nil {
		return nil, err
	}
	if caller.Role != RoleAdmin && pt.ManufacturerMSPID != caller.MSPID {
		return nil, fmt.Errorf("access denied: MSP %s does not own ProductType %s", caller.MSPID, productTypeID)
	}

	// If batchID is provided, validate parent Batch exists and allows hybrid unit linking
	if strings.TrimSpace(batchID) != "" {
		batch, err := c.GetBatch(ctx, batchID)
		if err != nil {
			return nil, err
		}
		if batch.ProductTypeID != productTypeID {
			return nil, fmt.Errorf("ProductUnit ProductType %s does not match Batch ProductType %s", productTypeID, batch.ProductTypeID)
		}
		if batch.TrackingMode != "HYBRID" {
			return nil, fmt.Errorf("cannot link ProductUnit to batch %s with trackingMode %s (must be HYBRID)", batchID, batch.TrackingMode)
		}
	}

	unitKey, err := buildUnitKey(ctx, unitID)
	if err != nil {
		return nil, err
	}
	if existing, err := ctx.GetStub().GetState(unitKey); err != nil {
		return nil, err
	} else if existing != nil {
		return nil, fmt.Errorf("ProductUnit %s already exists", unitID)
	}

	serialKey, err := buildSerialIndexKey(ctx, caller.MSPID, serialNumber)
	if err != nil {
		return nil, err
	}
	if existingSerial, err := ctx.GetStub().GetState(serialKey); err != nil {
		return nil, err
	} else if existingSerial != nil {
		return nil, fmt.Errorf("duplicate serial number %s for manufacturer %s", serialNumber, caller.MSPID)
	}

	var identifiers map[string]string
	if strings.TrimSpace(identifiersJSON) != "" {
		if err := json.Unmarshal([]byte(identifiersJSON), &identifiers); err != nil {
			return nil, fmt.Errorf("invalid identifiersJSON: %v", err)
		}
	}

	var attrs map[string]interface{}
	if strings.TrimSpace(attributesJSON) != "" {
		if err := json.Unmarshal([]byte(attributesJSON), &attrs); err != nil {
			return nil, fmt.Errorf("invalid attributesJSON: %v", err)
		}
	}

	now, err := getTxTimestampISO(ctx)
	if err != nil {
		return nil, err
	}

	unit := &ProductUnit{
		DocType:           "ProductUnit",
		UnitID:            unitID,
		PublicUnitID:      publicUnitID,
		ProductTypeID:     productTypeID,
		BatchID:           strings.TrimSpace(batchID),
		ProductID:         strings.TrimSpace(productID),
		ManufacturerName:  pt.ManufacturerName,
		ManufacturerMSPID: caller.MSPID,
		SerialNumber:      strings.TrimSpace(serialNumber),
		IMEI:              strings.TrimSpace(imei),
		Identifiers:       identifiers,
		Attributes:        attrs,
		ManufacturingDate: strings.TrimSpace(manufacturingDate),
		WarrantyMonths:    warrantyMonths,
		CurrentOwnerMSPID: caller.MSPID,
		CurrentOwnerID:    caller.ID,
		Status:            "REGISTERED",
		QRCodeData:        strings.TrimSpace(qrCodeData),
		CreatedAt:         now,
		UpdatedAt:         now,
	}

	unitBytes, err := json.Marshal(unit)
	if err != nil {
		return nil, err
	}
	if err := ctx.GetStub().PutState(unitKey, unitBytes); err != nil {
		return nil, err
	}
	if err := ctx.GetStub().PutState(serialKey, []byte(unitID)); err != nil {
		return nil, err
	}

	if unit.BatchID != "" {
		linkKey, err := buildBatchUnitLinkKey(ctx, unit.BatchID, unit.UnitID)
		if err != nil {
			return nil, err
		}
		if err := ctx.GetStub().PutState(linkKey, []byte(unit.PublicUnitID)); err != nil {
			return nil, err
		}
	}

	_ = emitEvent(ctx, "ProductUnitRegistered", map[string]interface{}{
		"unitId":        unit.UnitID,
		"publicUnitId":  unit.PublicUnitID,
		"productTypeId": unit.ProductTypeID,
		"batchId":       unit.BatchID,
		"serialNumber":  unit.SerialNumber,
		"timestamp":     now,
	})

	return unit, nil
}

// GetProductUnit retrieves an individually tracked ProductUnit by ID.
func (c *TraceChainContract) GetProductUnit(
	ctx contractapi.TransactionContextInterface,
	unitID string,
) (*ProductUnit, error) {
	if strings.TrimSpace(unitID) == "" {
		return nil, fmt.Errorf("unitId is required")
	}
	unitKey, err := buildUnitKey(ctx, unitID)
	if err != nil {
		return nil, err
	}
	bytes, err := ctx.GetStub().GetState(unitKey)
	if err != nil {
		return nil, fmt.Errorf("failed to read ProductUnit: %v", err)
	}
	if bytes == nil {
		return nil, fmt.Errorf("ProductUnit %s does not exist", unitID)
	}
	var unit ProductUnit
	if err := json.Unmarshal(bytes, &unit); err != nil {
		return nil, err
	}
	return &unit, nil
}

// UpdateProductUnitStatus updates lifecycle status of a ProductUnit (owner MSP or ADMIN only).
func (c *TraceChainContract) UpdateProductUnitStatus(
	ctx contractapi.TransactionContextInterface,
	unitID string,
	newStatus string,
) (*ProductUnit, error) {
	caller, err := requireRoles(ctx, RoleManufacturer, RoleSupplier, RoleCarrier, RoleRetailer, RoleAdmin)
	if err != nil {
		return nil, err
	}
	if !isValidBatchStatus(newStatus) {
		return nil, fmt.Errorf("invalid status %s", newStatus)
	}

	unit, err := c.GetProductUnit(ctx, unitID)
	if err != nil {
		return nil, err
	}
	if caller.Role != RoleAdmin && unit.CurrentOwnerMSPID != caller.MSPID {
		return nil, fmt.Errorf("access denied: caller MSP %s does not own unit %s", caller.MSPID, unitID)
	}

	now, err := getTxTimestampISO(ctx)
	if err != nil {
		return nil, err
	}
	unit.Status = newStatus
	unit.UpdatedAt = now

	unitKey, _ := buildUnitKey(ctx, unitID)
	unitBytes, err := json.Marshal(unit)
	if err != nil {
		return nil, err
	}
	if err := ctx.GetStub().PutState(unitKey, unitBytes); err != nil {
		return nil, err
	}

	_ = emitEvent(ctx, "ProductUnitStatusUpdated", map[string]interface{}{
		"unitId":    unitID,
		"status":    newStatus,
		"actorMsp":  caller.MSPID,
		"timestamp": now,
	})
	return unit, nil
}

// GetProductUnitHistory returns ledger history for a ProductUnit.
func (c *TraceChainContract) GetProductUnitHistory(
	ctx contractapi.TransactionContextInterface,
	unitID string,
) ([]HistoryRecord, error) {
	unitKey, err := buildUnitKey(ctx, unitID)
	if err != nil {
		return nil, err
	}
	return readKeyHistory(ctx, unitKey)
}

// AddProductUnitToBatch links an existing ProductUnit to a HYBRID Batch.
func (c *TraceChainContract) AddProductUnitToBatch(
	ctx contractapi.TransactionContextInterface,
	batchID string,
	unitID string,
) error {
	caller, err := requireRoles(ctx, RoleManufacturer, RoleAdmin)
	if err != nil {
		return err
	}
	batch, err := c.GetBatch(ctx, batchID)
	if err != nil {
		return err
	}
	if batch.TrackingMode != "HYBRID" {
		return fmt.Errorf("batch %s is %s, not HYBRID", batchID, batch.TrackingMode)
	}
	if caller.Role != RoleAdmin && batch.ManufacturerMSPID != caller.MSPID {
		return fmt.Errorf("access denied: caller MSP %s is not the batch manufacturer", caller.MSPID)
	}

	unit, err := c.GetProductUnit(ctx, unitID)
	if err != nil {
		return err
	}
	if unit.ProductTypeID != batch.ProductTypeID {
		return fmt.Errorf("ProductUnit ProductType %s does not match Batch ProductType %s", unit.ProductTypeID, batch.ProductTypeID)
	}
	if unit.BatchID != "" && unit.BatchID != batchID {
		return fmt.Errorf("ProductUnit %s is already assigned to batch %s", unitID, unit.BatchID)
	}

	now, err := getTxTimestampISO(ctx)
	if err != nil {
		return err
	}

	unit.BatchID = batchID
	unit.UpdatedAt = now
	unitKey, _ := buildUnitKey(ctx, unitID)
	unitBytes, err := json.Marshal(unit)
	if err != nil {
		return err
	}
	if err := ctx.GetStub().PutState(unitKey, unitBytes); err != nil {
		return err
	}

	linkKey, err := buildBatchUnitLinkKey(ctx, batchID, unitID)
	if err != nil {
		return err
	}
	if err := ctx.GetStub().PutState(linkKey, []byte(unit.PublicUnitID)); err != nil {
		return err
	}

	_ = emitEvent(ctx, "ProductUnitAddedToBatch", map[string]interface{}{
		"batchId":   batchID,
		"unitId":    unitID,
		"timestamp": now,
	})
	return nil
}

// GetBatchUnits retrieves all ProductUnits belonging to a HYBRID Batch.
func (c *TraceChainContract) GetBatchUnits(
	ctx contractapi.TransactionContextInterface,
	batchID string,
) ([]*ProductUnit, error) {
	if _, err := c.GetBatch(ctx, batchID); err != nil {
		return nil, err
	}
	iter, err := ctx.GetStub().GetStateByPartialCompositeKey(ObjectTypeBatchUnit, []string{batchID})
	if err != nil {
		return nil, fmt.Errorf("failed to query batch units: %v", err)
	}
	defer iter.Close()

	units := make([]*ProductUnit, 0)
	for iter.HasNext() {
		kv, err := iter.Next()
		if err != nil {
			return nil, err
		}
		_, parts, err := ctx.GetStub().SplitCompositeKey(kv.Key)
		if err != nil || len(parts) < 2 {
			continue
		}
		unit, err := c.GetProductUnit(ctx, parts[1])
		if err == nil {
			units = append(units, unit)
		}
	}
	return units, nil
}

// ---------------------------------------------------------------------------
// 4. Lifecycle Events & Ownership Transfer
// ---------------------------------------------------------------------------

// RecordSupplyChainEvent appends a verified supply-chain event to a Batch or ProductUnit.
func (c *TraceChainContract) RecordSupplyChainEvent(
	ctx contractapi.TransactionContextInterface,
	eventID string,
	targetType string,
	targetID string,
	eventType string,
	location string,
	hasTemp bool,
	temperature float64,
	hasHumidity bool,
	humidity float64,
	hasQty bool,
	quantity int64,
	description string,
) (*SupplyChainEvent, error) {
	caller, err := requireRoles(ctx, RoleManufacturer, RoleSupplier, RoleCarrier, RoleRetailer, RoleAdmin)
	if err != nil {
		return nil, err
	}

	normTarget := strings.ToUpper(strings.TrimSpace(targetType))
	normEvent := strings.ToUpper(strings.TrimSpace(eventType))
	if normTarget != "BATCH" && normTarget != "UNIT" {
		return nil, fmt.Errorf("targetType must be BATCH or UNIT")
	}
	if !isRoleAllowedForEvent(caller.Role, normEvent) {
		return nil, fmt.Errorf("role %s is not permitted to record event %s", caller.Role, normEvent)
	}
	if strings.TrimSpace(eventID) == "" || strings.TrimSpace(targetID) == "" {
		return nil, fmt.Errorf("eventId and targetId are required")
	}

	// Verify target exists
	if normTarget == "BATCH" {
		if _, err := c.GetBatch(ctx, targetID); err != nil {
			return nil, err
		}
	} else {
		if _, err := c.GetProductUnit(ctx, targetID); err != nil {
			return nil, err
		}
	}

	now, err := getTxTimestampISO(ctx)
	if err != nil {
		return nil, err
	}

	ev := &SupplyChainEvent{
		DocType:     "SupplyChainEvent",
		EventID:     eventID,
		TargetType:  normTarget,
		TargetID:    targetID,
		EventType:   normEvent,
		Location:    strings.TrimSpace(location),
		Description: strings.TrimSpace(description),
		ActorMSPID:  caller.MSPID,
		ActorRole:   caller.Role,
		ActorID:     caller.ID,
		Timestamp:   now,
	}
	if hasTemp {
		t := temperature
		ev.Temperature = &t
	}
	if hasHumidity {
		h := humidity
		ev.Humidity = &h
	}
	if hasQty {
		q := quantity
		ev.Quantity = &q
	}

	evKey, err := buildEventKey(ctx, normTarget, targetID, now, eventID)
	if err != nil {
		return nil, err
	}
	evBytes, err := json.Marshal(ev)
	if err != nil {
		return nil, err
	}
	if err := ctx.GetStub().PutState(evKey, evBytes); err != nil {
		return nil, err
	}

	_ = emitEvent(ctx, "SupplyChainEventRecorded", map[string]interface{}{
		"eventId":    eventID,
		"targetType": normTarget,
		"targetId":   targetID,
		"eventType":  normEvent,
		"actorMsp":   caller.MSPID,
		"timestamp":  now,
	})

	return ev, nil
}

// TransferOwnership transfers custody of a Batch or ProductUnit to a new MSP/owner and updates status.
func (c *TraceChainContract) TransferOwnership(
	ctx contractapi.TransactionContextInterface,
	targetType string,
	targetID string,
	newOwnerMSPID string,
	newOwnerID string,
	newStatus string,
	location string,
) error {
	caller, err := requireRoles(ctx, RoleManufacturer, RoleSupplier, RoleCarrier, RoleRetailer, RoleAdmin)
	if err != nil {
		return err
	}

	normTarget := strings.ToUpper(strings.TrimSpace(targetType))
	if strings.TrimSpace(newOwnerMSPID) == "" || !isValidBatchStatus(newStatus) {
		return fmt.Errorf("valid newOwnerMspId and status are required")
	}

	now, err := getTxTimestampISO(ctx)
	if err != nil {
		return err
	}

	switch normTarget {
	case "BATCH":
		batch, err := c.GetBatch(ctx, targetID)
		if err != nil {
			return err
		}
		if caller.Role != RoleAdmin && batch.CurrentOwnerMSPID != caller.MSPID {
			return fmt.Errorf("access denied: caller MSP %s does not own batch %s", caller.MSPID, targetID)
		}
		batch.CurrentOwnerMSPID = strings.TrimSpace(newOwnerMSPID)
		batch.CurrentOwnerID = strings.TrimSpace(newOwnerID)
		batch.Status = newStatus
		batch.UpdatedAt = now
		key, _ := buildBatchKey(ctx, targetID)
		bytes, err := json.Marshal(batch)
		if err != nil {
			return err
		}
		if err := ctx.GetStub().PutState(key, bytes); err != nil {
			return err
		}
	case "UNIT":
		unit, err := c.GetProductUnit(ctx, targetID)
		if err != nil {
			return err
		}
		if caller.Role != RoleAdmin && unit.CurrentOwnerMSPID != caller.MSPID {
			return fmt.Errorf("access denied: caller MSP %s does not own unit %s", caller.MSPID, targetID)
		}
		unit.CurrentOwnerMSPID = strings.TrimSpace(newOwnerMSPID)
		unit.CurrentOwnerID = strings.TrimSpace(newOwnerID)
		unit.Status = newStatus
		unit.UpdatedAt = now
		key, _ := buildUnitKey(ctx, targetID)
		bytes, err := json.Marshal(unit)
		if err != nil {
			return err
		}
		if err := ctx.GetStub().PutState(key, bytes); err != nil {
			return err
		}
	default:
		return fmt.Errorf("targetType must be BATCH or UNIT")
	}

	txID := ctx.GetStub().GetTxID()
	if txID == "" {
		txID = now
	}
	ev := &SupplyChainEvent{
		DocType:     "SupplyChainEvent",
		EventID:     "xfer-" + txID,
		TargetType:  normTarget,
		TargetID:    targetID,
		EventType:   "OWNERSHIP_TRANSFER",
		Location:    strings.TrimSpace(location),
		Description: fmt.Sprintf("Ownership transferred from %s to %s", caller.MSPID, newOwnerMSPID),
		ActorMSPID:  caller.MSPID,
		ActorRole:   caller.Role,
		ActorID:     caller.ID,
		Timestamp:   now,
	}
	evKey, err := buildEventKey(ctx, normTarget, targetID, now, ev.EventID)
	if err != nil {
		return err
	}
	evBytes, _ := json.Marshal(ev)
	if err := ctx.GetStub().PutState(evKey, evBytes); err != nil {
		return err
	}

	_ = emitEvent(ctx, "OwnershipTransferred", map[string]interface{}{
		"targetType": normTarget,
		"targetId":   targetID,
		"fromMspId":  caller.MSPID,
		"toMspId":    newOwnerMSPID,
		"status":     newStatus,
		"timestamp":  now,
	})
	return nil
}

// GetLifecycleHistory returns all recorded SupplyChainEvents for a BATCH or UNIT.
func (c *TraceChainContract) GetLifecycleHistory(
	ctx contractapi.TransactionContextInterface,
	targetType string,
	targetID string,
) ([]*SupplyChainEvent, error) {
	normTarget := strings.ToUpper(strings.TrimSpace(targetType))
	if normTarget != "BATCH" && normTarget != "UNIT" {
		return nil, fmt.Errorf("targetType must be BATCH or UNIT")
	}
	iter, err := ctx.GetStub().GetStateByPartialCompositeKey(ObjectTypeEvent, []string{normTarget, targetID})
	if err != nil {
		return nil, fmt.Errorf("failed to query lifecycle events: %v", err)
	}
	defer iter.Close()

	events := make([]*SupplyChainEvent, 0)
	for iter.HasNext() {
		kv, err := iter.Next()
		if err != nil {
			return nil, err
		}
		var ev SupplyChainEvent
		if err := json.Unmarshal(kv.Value, &ev); err != nil {
			return nil, err
		}
		events = append(events, &ev)
	}
	return events, nil
}

func readKeyHistory(ctx contractapi.TransactionContextInterface, key string) ([]HistoryRecord, error) {
	iter, err := ctx.GetStub().GetHistoryForKey(key)
	if err != nil {
		return nil, fmt.Errorf("failed to get history for key %s: %v", key, err)
	}
	defer iter.Close()

	records := make([]HistoryRecord, 0)
	for iter.HasNext() {
		mod, err := iter.Next()
		if err != nil {
			return nil, err
		}
		var val interface{}
		if !mod.IsDelete && len(mod.Value) > 0 {
			_ = json.Unmarshal(mod.Value, &val)
		}
		ts := ""
		if mod.Timestamp != nil {
			ts = time.Unix(mod.Timestamp.Seconds, int64(mod.Timestamp.Nanos)).UTC().Format(time.RFC3339Nano)
		}
		records = append(records, HistoryRecord{
			TxID:      mod.TxId,
			Timestamp: ts,
			IsDelete:  mod.IsDelete,
			Value:     val,
		})
	}
	return records, nil
}
