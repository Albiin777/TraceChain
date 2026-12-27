package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/hyperledger/fabric-contract-api-go/v2/contractapi"
)

const (
	RoleManufacturer = "MANUFACTURER"
	RoleSupplier     = "SUPPLIER"
	RoleCarrier      = "CARRIER"
	RoleRetailer     = "RETAILER"
	RoleConsumer     = "CONSUMER"
	RoleAdmin        = "ADMIN"
)

const (
	ObjectTypeProductType    = "PT"
	ObjectTypeProductTypeIdx = "PTIDX"
	ObjectTypeBatch          = "BATCH"
	ObjectTypeBatchIdx       = "BATCHIDX"
	ObjectTypeUnit           = "UNIT"
	ObjectTypeSerialIdx      = "SERIALIDX"
	ObjectTypeBatchUnit      = "BATCHUNIT"
	ObjectTypeEvent          = "EVENT"
)

type callerIdentity struct {
	MSPID string
	Role  string
	ID    string
}

// resolveCallerIdentity extracts verified identity attributes from the Fabric client certificate.
// Never trusts client-supplied role or organization arguments.
func resolveCallerIdentity(ctx contractapi.TransactionContextInterface) (*callerIdentity, error) {
	ci := ctx.GetClientIdentity()
	if ci == nil {
		return nil, fmt.Errorf("missing Fabric client identity")
	}

	mspID, err := ci.GetMSPID()
	if err != nil || strings.TrimSpace(mspID) == "" {
		return nil, fmt.Errorf("failed to resolve client MSP ID: %v", err)
	}

	clientID, err := ci.GetID()
	if err != nil || strings.TrimSpace(clientID) == "" {
		return nil, fmt.Errorf("failed to resolve client certificate ID: %v", err)
	}

	roleVal, found, err := ci.GetAttributeValue("role")
	if err != nil {
		return nil, fmt.Errorf("failed to read role attribute from client certificate: %v", err)
	}

	normalizedRole := ""
	if found && strings.TrimSpace(roleVal) != "" {
		normalizedRole = strings.ToUpper(strings.TrimSpace(roleVal))
	} else {
		// Deterministic MSP fallback when running on standard test networks without custom role attributes
		lowerMSP := strings.ToLower(mspID)
		switch {
		case strings.Contains(lowerMSP, "manufacturer"):
			normalizedRole = RoleManufacturer
		case strings.Contains(lowerMSP, "supplier"):
			normalizedRole = RoleSupplier
		case strings.Contains(lowerMSP, "carrier"):
			normalizedRole = RoleCarrier
		case strings.Contains(lowerMSP, "retailer"):
			normalizedRole = RoleRetailer
		case strings.Contains(lowerMSP, "consumer"):
			normalizedRole = RoleConsumer
		case strings.Contains(lowerMSP, "admin"):
			normalizedRole = RoleAdmin
		}
	}

	if normalizedRole == "" {
		return nil, fmt.Errorf("unauthorized: client certificate for MSP %s lacks a valid role attribute", mspID)
	}

	return &callerIdentity{
		MSPID: mspID,
		Role:  normalizedRole,
		ID:    clientID,
	}, nil
}

func requireRoles(ctx contractapi.TransactionContextInterface, allowed ...string) (*callerIdentity, error) {
	caller, err := resolveCallerIdentity(ctx)
	if err != nil {
		return nil, err
	}
	for _, r := range allowed {
		if caller.Role == r {
			return caller, nil
		}
	}
	return nil, fmt.Errorf("access denied: role %s (MSP %s) is not permitted for this transaction", caller.Role, caller.MSPID)
}

func getTxTimestampISO(ctx contractapi.TransactionContextInterface) (string, error) {
	ts, err := ctx.GetStub().GetTxTimestamp()
	if err != nil {
		return "", fmt.Errorf("failed to read transaction timestamp: %v", err)
	}
	if ts == nil {
		return "", fmt.Errorf("transaction timestamp is nil")
	}
	return time.Unix(ts.Seconds, int64(ts.Nanos)).UTC().Format(time.RFC3339Nano), nil
}

func emitEvent(ctx contractapi.TransactionContextInterface, eventName string, payload interface{}) error {
	bytes, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("failed to marshal event %s: %v", eventName, err)
	}
	return ctx.GetStub().SetEvent(eventName, bytes)
}

func buildProductTypeKey(ctx contractapi.TransactionContextInterface, productTypeID string) (string, error) {
	return ctx.GetStub().CreateCompositeKey(ObjectTypeProductType, []string{productTypeID})
}

func buildProductTypeFingerprintKey(ctx contractapi.TransactionContextInterface, mspID, name, brand, model, sku string) (string, error) {
	raw := strings.ToLower(strings.TrimSpace(name)) + "|" +
		strings.ToLower(strings.TrimSpace(brand)) + "|" +
		strings.ToLower(strings.TrimSpace(model)) + "|" +
		strings.ToLower(strings.TrimSpace(sku))
	sum := sha256.Sum256([]byte(raw))
	return ctx.GetStub().CreateCompositeKey(ObjectTypeProductTypeIdx, []string{mspID, hex.EncodeToString(sum[:16])})
}

func buildBatchKey(ctx contractapi.TransactionContextInterface, batchID string) (string, error) {
	return ctx.GetStub().CreateCompositeKey(ObjectTypeBatch, []string{batchID})
}

func buildBatchNumberIndexKey(ctx contractapi.TransactionContextInterface, mspID, productTypeID, batchNumber string) (string, error) {
	return ctx.GetStub().CreateCompositeKey(ObjectTypeBatchIdx, []string{
		mspID,
		productTypeID,
		strings.ToUpper(strings.TrimSpace(batchNumber)),
	})
}

func buildUnitKey(ctx contractapi.TransactionContextInterface, unitID string) (string, error) {
	return ctx.GetStub().CreateCompositeKey(ObjectTypeUnit, []string{unitID})
}

func buildSerialIndexKey(ctx contractapi.TransactionContextInterface, mspID, serialNumber string) (string, error) {
	return ctx.GetStub().CreateCompositeKey(ObjectTypeSerialIdx, []string{
		mspID,
		strings.ToUpper(strings.TrimSpace(serialNumber)),
	})
}

func buildBatchUnitLinkKey(ctx contractapi.TransactionContextInterface, batchID, unitID string) (string, error) {
	return ctx.GetStub().CreateCompositeKey(ObjectTypeBatchUnit, []string{batchID, unitID})
}

func buildEventKey(ctx contractapi.TransactionContextInterface, targetType, targetID, timestamp, eventID string) (string, error) {
	return ctx.GetStub().CreateCompositeKey(ObjectTypeEvent, []string{targetType, targetID, timestamp, eventID})
}

func isValidBatchStatus(status string) bool {
	switch status {
	case "REGISTERED", "IN_TRANSIT", "IN_STORAGE", "AT_RETAILER", "SOLD", "EXPIRED", "WASTED", "RECALLED", "DONATED", "RECYCLED":
		return true
	default:
		return false
	}
}

func isRoleAllowedForEvent(role, eventType string) bool {
	switch role {
	case RoleAdmin:
		return true
	case RoleManufacturer:
		return eventType == "MANUFACTURED" || eventType == "PACKAGED" || eventType == "SHIPPED" ||
			eventType == "UPDATED" || eventType == "OWNERSHIP_TRANSFER" || eventType == "RECALLED"
	case RoleSupplier:
		return eventType == "RECEIVED" || eventType == "PACKAGED" || eventType == "SHIPPED" ||
			eventType == "UPDATED" || eventType == "OWNERSHIP_TRANSFER" || eventType == "WASTED" || eventType == "EXPIRED"
	case RoleCarrier:
		return eventType == "SHIPPED" || eventType == "DELIVERED" || eventType == "UPDATED"
	case RoleRetailer:
		return eventType == "RECEIVED" || eventType == "DELIVERED" || eventType == "UPDATED" ||
			eventType == "OWNERSHIP_TRANSFER" || eventType == "SOLD" || eventType == "EXPIRED" || eventType == "WASTED"
	default:
		return false
	}
}
