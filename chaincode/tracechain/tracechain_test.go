package main

import (
	"crypto/x509"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"testing"

	"github.com/hyperledger/fabric-chaincode-go/v2/pkg/cid"
	"github.com/hyperledger/fabric-chaincode-go/v2/shim"
	"github.com/hyperledger/fabric-contract-api-go/v2/contractapi"
	"github.com/hyperledger/fabric-protos-go-apiv2/ledger/queryresult"
	"github.com/hyperledger/fabric-protos-go-apiv2/peer"
	"google.golang.org/protobuf/types/known/timestamppb"
)

// --- Minimal in-memory Fabric Stub & ClientIdentity Mocks ---

type mockClientIdentity struct {
	mspID string
	id    string
	attrs map[string]string
}

func (m *mockClientIdentity) GetID() (string, error) { return m.id, nil }
func (m *mockClientIdentity) GetMSPID() (string, error) { return m.mspID, nil }
func (m *mockClientIdentity) GetAttributeValue(attrName string) (string, bool, error) {
	v, ok := m.attrs[attrName]
	return v, ok, nil
}
func (m *mockClientIdentity) AssertAttributeValue(attrName, attrValue string) error {
	v, ok := m.attrs[attrName]
	if !ok || v != attrValue {
		return fmt.Errorf("attribute %s != %s", attrName, attrValue)
	}
	return nil
}
func (m *mockClientIdentity) GetX509Certificate() (*x509.Certificate, error) { return nil, nil }

type mockStateIterator struct {
	items []*queryresult.KV
	idx   int
}

func (it *mockStateIterator) HasNext() bool { return it.idx < len(it.items) }
func (it *mockStateIterator) Next() (*queryresult.KV, error) {
	kv := it.items[it.idx]
	it.idx++
	return kv, nil
}
func (it *mockStateIterator) Close() error { return nil }

type mockHistoryIterator struct {
	items []*queryresult.KeyModification
	idx   int
}

func (it *mockHistoryIterator) HasNext() bool { return it.idx < len(it.items) }
func (it *mockHistoryIterator) Next() (*queryresult.KeyModification, error) {
	km := it.items[it.idx]
	it.idx++
	return km, nil
}
func (it *mockHistoryIterator) Close() error { return nil }

type mockStub struct {
	shim.ChaincodeStubInterface
	state   map[string][]byte
	history map[string][]*queryresult.KeyModification
	events  map[string][]byte
	txID    string
	sec     int64
}

func newMockStub() *mockStub {
	return &mockStub{
		state:   make(map[string][]byte),
		history: make(map[string][]*queryresult.KeyModification),
		events:  make(map[string][]byte),
		txID:    "tx-1",
		sec:     1766880000,
	}
}

func (s *mockStub) GetTxID() string { return s.txID }
func (s *mockStub) GetTxTimestamp() (*timestamppb.Timestamp, error) {
	return &timestamppb.Timestamp{Seconds: s.sec, Nanos: 0}, nil
}
func (s *mockStub) SetEvent(name string, payload []byte) error {
	s.events[name] = payload
	return nil
}
func (s *mockStub) CreateCompositeKey(objectType string, attributes []string) (string, error) {
	return "\x00" + objectType + "\x00" + strings.Join(attributes, "\x00") + "\x00", nil
}
func (s *mockStub) SplitCompositeKey(compositeKey string) (string, []string, error) {
	trimmed := strings.TrimPrefix(compositeKey, "\x00")
	trimmed = strings.TrimSuffix(trimmed, "\x00")
	parts := strings.Split(trimmed, "\x00")
	return parts[0], parts[1:], nil
}
func (s *mockStub) GetState(key string) ([]byte, error) {
	val, ok := s.state[key]
	if !ok {
		return nil, nil
	}
	return val, nil
}
func (s *mockStub) PutState(key string, value []byte) error {
	s.state[key] = value
	s.history[key] = append(s.history[key], &queryresult.KeyModification{
		TxId:      s.txID,
		Value:     value,
		Timestamp: &timestamppb.Timestamp{Seconds: s.sec, Nanos: 0},
		IsDelete:  false,
	})
	return nil
}
func (s *mockStub) GetStateByPartialCompositeKey(objectType string, keys []string) (shim.StateQueryIteratorInterface, error) {
	prefix := "\x00" + objectType + "\x00"
	if len(keys) > 0 {
		prefix += strings.Join(keys, "\x00") + "\x00"
	}
	var matchingKeys []string
	for k := range s.state {
		if strings.HasPrefix(k, prefix) {
			matchingKeys = append(matchingKeys, k)
		}
	}
	sort.Strings(matchingKeys)
	items := make([]*queryresult.KV, 0, len(matchingKeys))
	for _, k := range matchingKeys {
		items = append(items, &queryresult.KV{Key: k, Value: s.state[k]})
	}
	return &mockStateIterator{items: items}, nil
}
func (s *mockStub) GetHistoryForKey(key string) (shim.HistoryQueryIteratorInterface, error) {
	return &mockHistoryIterator{items: s.history[key]}, nil
}
func (s *mockStub) GetCreator() ([]byte, error) { return nil, nil }
func (s *mockStub) GetSignedProposal() (*peer.SignedProposal, error) { return nil, nil }

type mockContext struct {
	contractapi.TransactionContext
	stub *mockStub
	ci   cid.ClientIdentity
}

func (c *mockContext) GetStub() shim.ChaincodeStubInterface { return c.stub }
func (c *mockContext) GetClientIdentity() cid.ClientIdentity { return c.ci }

func ctxAs(stub *mockStub, msp, role, user string, secOffset int64) *mockContext {
	stub.sec += secOffset
	stub.txID = fmt.Sprintf("tx-%d", stub.sec)
	return &mockContext{
		stub: stub,
		ci: &mockClientIdentity{
			mspID: msp,
			id:    user,
			attrs: map[string]string{"role": role},
		},
	}
}

// --- Unit Tests ---

func TestTraceChainContractLifecycle(t *testing.T) {
	contract := new(TraceChainContract)
	stub := newMockStub()

	mfgCtx := ctxAs(stub, "ManufacturerMSP", RoleManufacturer, "mfg-user-1", 1)
	supCtx := ctxAs(stub, "SupplierMSP", RoleSupplier, "sup-user-1", 1)
	carCtx := ctxAs(stub, "CarrierMSP", RoleCarrier, "car-user-1", 1)
	retCtx := ctxAs(stub, "RetailerMSP", RoleRetailer, "ret-user-1", 1)
	conCtx := ctxAs(stub, "ConsumerMSP", RoleConsumer, "con-user-1", 1)

	// 1. Unauthorized role rejected on RegisterProductType
	if _, err := contract.RegisterProductType(conCtx, "pt-1", "PT-001", "Laptop", "Dell", "5450", "DL-5450", "electronics_electrical", "computers", "", "Dell Inc", "USA", "", ""); err == nil {
		t.Fatal("expected CONSUMER to be rejected from RegisterProductType")
	}

	// 2. Register ProductType as MANUFACTURER
	pt, err := contract.RegisterProductType(
		mfgCtx,
		"pt-1",
		"PT-001",
		"Dell Latitude 5450",
		"Dell",
		"Latitude 5450",
		"DL-5450",
		"electronics_electrical",
		"computers",
		"Enterprise business laptop",
		"Dell Manufacturing",
		"Taiwan",
		`{"ram":"16 GB","storage":"512 GB SSD"}`,
		`[{"key":"ram","name":"RAM","dataType":"TEXT"}]`,
	)
	if err != nil {
		t.Fatalf("RegisterProductType failed: %v", err)
	}
	if pt.AttributeVersion != 1 || pt.ManufacturerMSPID != "ManufacturerMSP" {
		t.Fatalf("unexpected ProductType metadata: %+v", pt)
	}

	// 3. Duplicate ProductType ID & duplicate fingerprint rejected
	if _, err := contract.RegisterProductType(mfgCtx, "pt-1", "PT-002", "Other", "Dell", "X", "X", "electronics_electrical", "computers", "", "", "", "", ""); err == nil {
		t.Fatal("expected duplicate productTypeId to fail")
	}
	if _, err := contract.RegisterProductType(mfgCtx, "pt-2", "PT-002", "Dell Latitude 5450", "Dell", "Latitude 5450", "DL-5450", "electronics_electrical", "computers", "", "", "", "", ""); err == nil {
		t.Fatal("expected duplicate brand/model/sku ProductType fingerprint to fail")
	}

	// 4. UpdateProductType increments version & records history
	updatedPT, err := contract.UpdateProductType(mfgCtx, "pt-1", "Updated description", `{"ram":"32 GB","storage":"1 TB SSD"}`, "", true)
	if err != nil {
		t.Fatalf("UpdateProductType failed: %v", err)
	}
	if updatedPT.AttributeVersion != 2 {
		t.Fatalf("expected attributeVersion 2, got %d", updatedPT.AttributeVersion)
	}
	ptHist, err := contract.GetProductTypeHistory(conCtx, "pt-1")
	if err != nil || len(ptHist) != 2 {
		t.Fatalf("expected 2 ProductType history records, got %d (err=%v)", len(ptHist), err)
	}

	// 5. Register HYBRID Batch and check duplicate batch rejection
	batch, err := contract.RegisterBatch(
		mfgCtx,
		"batch-1",
		"BAT-2026-001",
		"pt-1",
		"prod-1",
		"HYBRID",
		"LOT-2026-A",
		2,
		"units",
		"2026-12-20",
		"",
		`{"ram":"16 GB"}`,
		`{"esdProtection":"ANSI/ESD S20.20"}`,
		"BAT-2026-001",
	)
	if err != nil {
		t.Fatalf("RegisterBatch failed: %v", err)
	}
	if batch.Status != "REGISTERED" {
		t.Fatalf("expected REGISTERED, got %s", batch.Status)
	}
	if _, err := contract.RegisterBatch(mfgCtx, "batch-dup", "BAT-DUP", "pt-1", "prod-dup", "BATCH", "LOT-2026-A", 10, "units", "", "", "", "", ""); err == nil {
		t.Fatal("expected duplicate batch number to fail")
	}

	// 6. Register ProductUnits linked to HYBRID batch + reject duplicate serial
	u1, err := contract.RegisterProductUnit(mfgCtx, "unit-1", "ITEM-001", "pt-1", "batch-1", "prod-1", "SN-DL-0001", "", "", `{"ram":"16 GB"}`, "2026-12-20", 36, "ITEM-001")
	if err != nil {
		t.Fatalf("RegisterProductUnit u1 failed: %v", err)
	}
	if u1.BatchID != "batch-1" {
		t.Fatalf("expected batchId batch-1, got %s", u1.BatchID)
	}
	if _, err := contract.RegisterProductUnit(mfgCtx, "unit-dup", "ITEM-DUP", "pt-1", "batch-1", "prod-1", "SN-DL-0001", "", "", "", "", 12, "ITEM-DUP"); err == nil {
		t.Fatal("expected duplicate serial number to be rejected")
	}

	// Standalone unit then AddProductUnitToBatch
	u2, err := contract.RegisterProductUnit(mfgCtx, "unit-2", "ITEM-002", "pt-1", "", "prod-u2", "SN-DL-0002", "", "", `{"ram":"32 GB"}`, "2026-12-20", 36, "ITEM-002")
	if err != nil {
		t.Fatalf("RegisterProductUnit u2 failed: %v", err)
	}
	if err := contract.AddProductUnitToBatch(mfgCtx, "batch-1", u2.UnitID); err != nil {
		t.Fatalf("AddProductUnitToBatch failed: %v", err)
	}

	units, err := contract.GetBatchUnits(conCtx, "batch-1")
	if err != nil || len(units) != 2 {
		t.Fatalf("expected 2 units in batch-1, got %d (err=%v)", len(units), err)
	}

	// 7. Lifecycle events, role validation, and ownership transfer
	if _, err := contract.RecordSupplyChainEvent(conCtx, "ev-bad", "UNIT", "unit-1", "SHIPPED", "Port", false, 0, false, 0, false, 0, ""); err == nil {
		t.Fatal("expected CONSUMER to be rejected from RecordSupplyChainEvent")
	}

	// Non-owner supplier cannot transfer manufacturer's batch
	if err := contract.TransferOwnership(supCtx, "BATCH", "batch-1", "RetailerMSP", "ret-1", "AT_RETAILER", "Hub"); err == nil {
		t.Fatal("expected non-owner SupplierMSP transfer to fail")
	}

	// Manufacturer transfers batch-1 to SupplierMSP -> Supplier records event & transfers to RetailerMSP
	mfgCtx = ctxAs(stub, "ManufacturerMSP", RoleManufacturer, "mfg-user-1", 5)
	if err := contract.TransferOwnership(mfgCtx, "BATCH", "batch-1", "SupplierMSP", "sup-user-1", "IN_TRANSIT", "Factory Gate"); err != nil {
		t.Fatalf("TransferOwnership mfg->sup failed: %v", err)
	}
	if _, err := contract.RecordSupplyChainEvent(carCtx, "ev-transit", "BATCH", "batch-1", "SHIPPED", "Highway 40", true, 21.5, true, 42.0, true, 2, "Loaded onto truck"); err != nil {
		t.Fatalf("Carrier RecordSupplyChainEvent failed: %v", err)
	}
	supCtx = ctxAs(stub, "SupplierMSP", RoleSupplier, "sup-user-1", 5)
	if err := contract.TransferOwnership(supCtx, "BATCH", "batch-1", "RetailerMSP", "ret-user-1", "AT_RETAILER", "GreenMart Warehouse"); err != nil {
		t.Fatalf("TransferOwnership sup->ret failed: %v", err)
	}
	if _, err := contract.UpdateBatchStatus(retCtx, "batch-1", "SOLD"); err != nil {
		t.Fatalf("Retailer UpdateBatchStatus failed: %v", err)
	}

	events, err := contract.GetLifecycleHistory(conCtx, "BATCH", "batch-1")
	if err != nil || len(events) != 3 {
		t.Fatalf("expected 3 lifecycle events on batch-1, got %d (err=%v)", len(events), err)
	}

	batchHist, err := contract.GetBatchHistory(conCtx, "batch-1")
	if err != nil || len(batchHist) < 3 {
		t.Fatalf("expected >= 3 batch state history entries, got %d (err=%v)", len(batchHist), err)
	}

	// Ensure no price fields appear in serialized ledger JSON
	rawJSON, _ := json.Marshal(batch)
	if strings.Contains(strings.ToLower(string(rawJSON)), "price") {
		t.Fatalf("ledger Batch must not contain pricing fields: %s", string(rawJSON))
	}
}
