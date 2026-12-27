package main

// ProductType represents a reusable catalogue product definition on the ledger.
// Pricing information is intentionally excluded and remains off-chain.
type ProductType struct {
	DocType              string                 `json:"docType"`
	ProductTypeID        string                 `json:"productTypeId"`
	PublicTypeID         string                 `json:"publicTypeId"`
	Name                 string                 `json:"name"`
	Brand                string                 `json:"brand,omitempty"`
	Model                string                 `json:"model,omitempty"`
	SKU                  string                 `json:"sku,omitempty"`
	Category             string                 `json:"category"`
	Subcategory          string                 `json:"subcategory,omitempty"`
	Description          string                 `json:"description,omitempty"`
	ManufacturerName     string                 `json:"manufacturerName"`
	ManufacturerMSPID    string                 `json:"manufacturerMspId"`
	CountryOfOrigin      string                 `json:"countryOfOrigin,omitempty"`
	DefaultAttributes    map[string]interface{} `json:"defaultAttributes,omitempty"`
	AttributeDefinitions []interface{}          `json:"attributeDefinitions,omitempty"`
	AttributeVersion     int                    `json:"attributeVersion"`
	Active               bool                   `json:"active"`
	CreatedAt            string                 `json:"createdAt"`
	UpdatedAt            string                 `json:"updatedAt"`
}

// Batch represents a production batch recorded on the blockchain.
// Prices and retailer-specific inventory details remain off-chain.
type Batch struct {
	DocType                 string                 `json:"docType"`
	BatchID                 string                 `json:"batchId"`
	PublicBatchID           string                 `json:"publicBatchId"`
	ProductTypeID           string                 `json:"productTypeId"`
	ProductID               string                 `json:"productId,omitempty"`
	PublicProductID         string                 `json:"publicProductId,omitempty"`
	TrackingMode            string                 `json:"trackingMode"`
	Name                    string                 `json:"name"`
	Category                string                 `json:"category"`
	Subcategory             string                 `json:"subcategory,omitempty"`
	Brand                   string                 `json:"brand,omitempty"`
	ManufacturerName        string                 `json:"manufacturerName"`
	ManufacturerMSPID       string                 `json:"manufacturerMspId"`
	BatchNumber             string                 `json:"batchNumber"`
	Quantity                int64                  `json:"quantity"`
	Unit                    string                 `json:"unit"`
	CountryOfOrigin         string                 `json:"countryOfOrigin,omitempty"`
	ManufacturingDate       string                 `json:"manufacturingDate,omitempty"`
	ExpiryDate              string                 `json:"expiryDate,omitempty"`
	Attributes              map[string]interface{} `json:"attributes,omitempty"`
	ManufacturingConditions map[string]interface{} `json:"manufacturingConditions,omitempty"`
	Status                  string                 `json:"status"`
	CurrentOwnerMSPID       string                 `json:"currentOwnerMspId"`
	CurrentOwnerID          string                 `json:"currentOwnerId"`
	QRCodeData              string                 `json:"qrCodeData,omitempty"`
	CreatedAt               string                 `json:"createdAt"`
	UpdatedAt               string                 `json:"updatedAt"`
}

// ProductUnit represents an individually tracked physical item on the ledger.
type ProductUnit struct {
	DocType           string                 `json:"docType"`
	UnitID            string                 `json:"unitId"`
	PublicUnitID      string                 `json:"publicUnitId"`
	ProductTypeID     string                 `json:"productTypeId"`
	BatchID           string                 `json:"batchId,omitempty"`
	ProductID         string                 `json:"productId,omitempty"`
	ManufacturerName  string                 `json:"manufacturerName"`
	ManufacturerMSPID string                 `json:"manufacturerMspId"`
	SerialNumber      string                 `json:"serialNumber"`
	IMEI              string                 `json:"imei,omitempty"`
	Identifiers       map[string]string      `json:"identifiers,omitempty"`
	Attributes        map[string]interface{} `json:"attributes,omitempty"`
	ManufacturingDate string                 `json:"manufacturingDate,omitempty"`
	WarrantyMonths    int                    `json:"warrantyMonths,omitempty"`
	CurrentOwnerMSPID string                 `json:"currentOwnerMspId"`
	CurrentOwnerID    string                 `json:"currentOwnerId"`
	Status            string                 `json:"status"`
	QRCodeData        string                 `json:"qrCodeData,omitempty"`
	CreatedAt         string                 `json:"createdAt"`
	UpdatedAt         string                 `json:"updatedAt"`
}

// SupplyChainEvent represents an immutable custody or condition event on the ledger.
type SupplyChainEvent struct {
	DocType     string   `json:"docType"`
	EventID     string   `json:"eventId"`
	TargetType  string   `json:"targetType"` // "BATCH" or "UNIT"
	TargetID    string   `json:"targetId"`
	EventType   string   `json:"eventType"`
	Location    string   `json:"location,omitempty"`
	Temperature *float64 `json:"temperature,omitempty"`
	Humidity    *float64 `json:"humidity,omitempty"`
	Quantity    *int64   `json:"quantity,omitempty"`
	Description string   `json:"description,omitempty"`
	ActorMSPID  string   `json:"actorMspId"`
	ActorRole   string   `json:"actorRole"`
	ActorID     string   `json:"actorId"`
	Timestamp   string   `json:"timestamp"`
}

// HistoryRecord represents a single state modification from Fabric's GetHistoryForKey.
type HistoryRecord struct {
	TxID      string      `json:"txId"`
	Timestamp string      `json:"timestamp"`
	IsDelete  bool        `json:"isDelete"`
	Value     interface{} `json:"value,omitempty"`
}
