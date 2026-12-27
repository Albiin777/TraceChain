import assert from 'node:assert/strict';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:5056';
const suffix = Date.now();

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

const passed = [];
function ok(n, msg) {
  passed.push({ n, msg });
  console.log(`PASS [${n}] ${msg}`);
}

async function main() {
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.database, 'Connected');

  const mfgEmail = `mfg_${suffix}@tracechain-v2.test`;
  const carEmail = `car_${suffix}@tracechain-v2.test`;
  const retEmail = `ret_${suffix}@tracechain-v2.test`;
  const conEmail = `con_${suffix}@tracechain-v2.test`;

  for (const u of [
    { name: 'Dell Mfg', email: mfgEmail, password: 'Password123!', role: 'MANUFACTURER', organization: 'Dell Plant' },
    { name: 'Fast Carrier', email: carEmail, password: 'Password123!', role: 'CARRIER', organization: 'Swift Logistics' },
    { name: 'GreenMart', email: retEmail, password: 'Password123!', role: 'RETAILER', organization: 'GreenMart Retail' },
    { name: 'Alice Consumer', email: conEmail, password: 'Password123!', role: 'CONSUMER' },
  ]) {
    const r = await api('/api/v1/auth/register', { method: 'POST', body: u });
    assert.equal(r.status, 201, JSON.stringify(r.data));
  }

  const mfgTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: mfgEmail, password: 'Password123!' } })).data.token;
  const carTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: carEmail, password: 'Password123!' } })).data.token;
  const retTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: retEmail, password: 'Password123!' } })).data.token;
  const conTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: conEmail, password: 'Password123!' } })).data.token;

  // 1. Create ProductType (Dell Latitude 5450)
  const ptRes = await api('/api/v1/product-types', {
    method: 'POST',
    token: mfgTok,
    body: {
      name: 'Dell Latitude 5450',
      brand: 'Dell',
      model: 'Latitude 5450',
      sku: `DL-5450-${suffix}`,
      category: 'electronics_electrical',
      subcategory: 'computers',
      countryOfOrigin: 'Taiwan',
      defaultTrackingMode: 'INDIVIDUAL',
      defaultAttributes: {
        model: { value: 'Latitude 5450', dataType: 'TEXT' },
        warrantyMonths: { value: 36, dataType: 'NUMBER', unit: 'months' },
        technicalSpecs: { value: 'Intel Core i5, 16 GB RAM, 512 GB SSD', dataType: 'TEXT' },
      },
    },
  });
  assert.equal(ptRes.status, 201, JSON.stringify(ptRes.data));
  const laptopPT = ptRes.data.productType;
  ok(1, 'Create ProductType');

  // 2. Search ProductType by name
  const searchByName = await api('/api/v1/product-types?search=Latitude', { token: mfgTok });
  assert.equal(searchByName.status, 200);
  assert.ok(searchByName.data.productTypes.some((p) => p.productTypeId === laptopPT.productTypeId));
  ok(2, 'Search ProductType by name');

  // 3. Search by brand/model/SKU
  const searchBySku = await api(`/api/v1/product-types?search=${encodeURIComponent(`DL-5450-${suffix}`)}`, { token: mfgTok });
  assert.equal(searchBySku.status, 200);
  assert.equal(searchBySku.data.productTypes.length, 1);
  ok(3, 'Search ProductType by brand/model/SKU');

  // 4 & 7. Register first individual item & verify common attributes auto-loaded
  const item1Res = await api('/api/v1/registrations/individual', {
    method: 'POST',
    token: mfgTok,
    body: {
      productTypeId: laptopPT.productTypeId,
      serialNumber: `SN-DL-${suffix}-001`,
      warrantyInfo: { warrantyMonths: 36 },
      basePrice: 1199,
      manufacturingDate: '2026-12-20',
    },
  });
  assert.equal(item1Res.status, 201, JSON.stringify(item1Res.data));
  assert.equal(item1Res.data.product.attributes.model.value, 'Latitude 5450');
  assert.equal(item1Res.data.product.attributes.warrantyMonths.value, 36);
  ok(4, 'Register first individual item');
  ok(7, 'Common ProductType attributes automatically loaded into snapshot');

  // 5, 6 & 8. Register second item using same ProductType, editing attributes for this item only
  const item2Res = await api('/api/v1/registrations/individual', {
    method: 'POST',
    token: mfgTok,
    body: {
      productTypeId: laptopPT.productTypeId,
      serialNumber: `SN-DL-${suffix}-002`,
      basePrice: 1399,
      attributes: {
        technicalSpecs: { value: 'Intel Core i7, 32 GB RAM, 1 TB SSD', dataType: 'TEXT' },
      },
      updateProductTypeDefaults: false,
    },
  });
  assert.equal(item2Res.status, 201, JSON.stringify(item2Res.data));
  assert.notEqual(item1Res.data.productUnit.unitId, item2Res.data.productUnit.unitId);
  assert.notEqual(item1Res.data.qrCode.codeData, item2Res.data.qrCode.codeData);
  assert.equal(item2Res.data.product.attributes.technicalSpecs.value, 'Intel Core i7, 32 GB RAM, 1 TB SSD');
  ok(5, 'Register second individual item using same ProductType');
  ok(6, 'Confirm unique Item IDs and QR codes');
  ok(8, 'Edit attributes for one item only');

  // 9 & 10. Update ProductType defaults and confirm older item snapshots remain unchanged
  const ptUpdate = await api(`/api/v1/product-types/${laptopPT.productTypeId}`, {
    method: 'PATCH',
    token: mfgTok,
    body: {
      defaultAttributes: {
        model: { value: 'Latitude 5450 Rev B', dataType: 'TEXT' },
        warrantyMonths: { value: 48, dataType: 'NUMBER', unit: 'months' },
      },
    },
  });
  assert.equal(ptUpdate.status, 200);
  assert.equal(ptUpdate.data.productType.attributeVersion, 2);

  const item1Fetch = await api(`/api/v1/units/${item1Res.data.productUnit.publicUnitId}`);
  assert.equal(item1Fetch.status, 200);
  assert.equal(item1Fetch.data.unit.attributeSnapshot.warrantyMonths.value, 36);
  ok(9, 'Update ProductType defaults');
  ok(10, 'Older item snapshots remain unchanged');

  // 17. Reject duplicate serial number
  const dupSerial = await api('/api/v1/registrations/individual', {
    method: 'POST',
    token: mfgTok,
    body: {
      productTypeId: laptopPT.productTypeId,
      serialNumber: `SN-DL-${suffix}-001`,
      basePrice: 1199,
    },
  });
  assert.equal(dupSerial.status, 409);
  ok(17, 'Reject duplicate serial numbers');

  // 11 & 12. Create Batch ProductType (Organic Rice) and register multiple batches
  const ricePtRes = await api('/api/v1/product-types', {
    method: 'POST',
    token: mfgTok,
    body: {
      name: 'Organic Basmati Rice',
      brand: 'AgriGold',
      sku: `RICE-${suffix}`,
      category: 'food_beverages',
      subcategory: 'packaged_food',
      defaultTrackingMode: 'BATCH',
      defaultAttributes: {
        ingredients: { value: '100% Organic Aged Basmati Rice', dataType: 'TEXT' },
      },
    },
  });
  assert.equal(ricePtRes.status, 201);
  const ricePT = ricePtRes.data.productType;

  const batch1 = await api('/api/v1/registrations/batch', {
    method: 'POST',
    token: mfgTok,
    body: {
      productTypeId: ricePT.productTypeId,
      batchNumber: `RICE-BAT-${suffix}-1`,
      quantity: 500,
      unit: 'kg',
      basePrice: 95,
      manufacturingDate: '2026-12-01',
      expiryDate: '2027-12-01',
      manufacturingConditions: { storageTemperature: '20°C', humidity: '50% RH' },
    },
  });
  const batch2 = await api('/api/v1/registrations/batch', {
    method: 'POST',
    token: mfgTok,
    body: {
      productTypeId: ricePT.productTypeId,
      batchNumber: `RICE-BAT-${suffix}-2`,
      quantity: 300,
      unit: 'kg',
      basePrice: 95,
      manufacturingDate: '2026-12-15',
      expiryDate: '2027-12-15',
    },
  });
  assert.equal(batch1.status, 201);
  assert.equal(batch2.status, 201);
  assert.notEqual(batch1.data.batch.batchId, batch2.data.batch.batchId);
  ok(11, 'Create multiple batches under one ProductType');
  ok(12, 'Register batch-only product');

  // 13. Register Hybrid batch with individual units
  const hybridRes = await api('/api/v1/registrations/hybrid', {
    method: 'POST',
    token: mfgTok,
    body: {
      productTypeId: laptopPT.productTypeId,
      batchNumber: `HYB-${suffix}`,
      quantity: 3,
      unit: 'units',
      basePrice: 1199,
      units: [
        { serialNumber: `SN-HYB-${suffix}-1` },
        { serialNumber: `SN-HYB-${suffix}-2` },
        { serialNumber: `SN-HYB-${suffix}-3` },
      ],
    },
  });
  assert.equal(hybridRes.status, 201, JSON.stringify(hybridRes.data));
  assert.equal(hybridRes.data.units.length, 3);
  ok(13, 'Register hybrid batch with individual units');

  // 14, 15, 16. Resolve batch QR, individual QR, and manually entered IDs
  const qrBatch = await api(`/api/v1/qr/${encodeURIComponent(hybridRes.data.qrCode.codeData)}`);
  assert.equal(qrBatch.status, 200);
  assert.equal(qrBatch.data.entityType, 'BATCH');
  assert.equal(qrBatch.data.batchId, hybridRes.data.batch.batchId);
  ok(14, 'Resolve batch QR');

  const firstHybridUnit = hybridRes.data.units[0];
  const qrUnit = await api(`/api/v1/qr/${encodeURIComponent(firstHybridUnit.publicUnitId)}`);
  assert.equal(qrUnit.status, 200);
  assert.equal(qrUnit.data.entityType, 'UNIT');
  assert.equal(qrUnit.data.unitId, firstHybridUnit.unitId);
  ok(15, 'Resolve individual QR');

  const manualUnit = await api(`/api/v1/units/${encodeURIComponent(firstHybridUnit.publicUnitId)}`);
  assert.equal(manualUnit.status, 200);
  assert.equal(manualUnit.data.unit.serialNumber, firstHybridUnit.serialNumber);
  ok(16, 'Resolve manually entered IDs');

  // 18 & 19. Reject unauthorized lifecycle changes; record and retrieve lifecycle history
  const badConEvent = await api('/api/v1/lifecycle/events', {
    method: 'POST',
    token: conTok,
    body: { targetType: 'UNIT', targetId: firstHybridUnit.publicUnitId, eventType: 'SHIPPED' },
  });
  assert.equal(badConEvent.status, 403);

  const badCarSale = await api('/api/v1/lifecycle/events', {
    method: 'POST',
    token: carTok,
    body: { targetType: 'UNIT', targetId: firstHybridUnit.publicUnitId, eventType: 'SOLD' },
  });
  assert.equal(badCarSale.status, 403);
  ok(18, 'Reject unauthorized lifecycle changes');

  const goodCarShip = await api('/api/v1/lifecycle/events', {
    method: 'POST',
    token: carTok,
    body: {
      targetType: 'UNIT',
      targetId: firstHybridUnit.publicUnitId,
      eventType: 'SHIPPED',
      location: 'Regional Hub',
      newStatus: 'IN_TRANSIT',
    },
  });
  assert.equal(goodCarShip.status, 201);

  const unitHist = await api(`/api/v1/lifecycle/UNIT/${encodeURIComponent(firstHybridUnit.publicUnitId)}`);
  assert.equal(unitHist.status, 200);
  assert.ok(unitHist.data.events.length >= 2);
  ok(19, 'Record and retrieve lifecycle history');

  // 20. Retailer inventory + pricing stays off-chain and requires explicit approval
  const ledgerStatus = await api('/api/v1/ledger/status');
  assert.equal(ledgerStatus.status, 200);
  assert.equal(ledgerStatus.data.mode, 'DEFERRED_PENDING');

  const addInv = await api('/api/v1/inventory', {
    method: 'POST',
    token: retTok,
    body: { productId: batch1.data.product.productId, quantity: 100, location: 'Aisle 3' },
  });
  assert.equal(addInv.status, 201, JSON.stringify(addInv.data));

  const unapprovedPrice = await api('/api/v1/pricing/approve', {
    method: 'POST',
    token: retTok,
    body: { productId: batch1.data.product.productId, newPrice: 80, approved: false },
  });
  assert.equal(unapprovedPrice.status, 400);

  const approvedPrice = await api('/api/v1/pricing/approve', {
    method: 'POST',
    token: retTok,
    body: { productId: batch1.data.product.productId, newPrice: 80, approved: true, reason: 'Retail markdown' },
  });
  assert.equal(approvedPrice.status, 200, JSON.stringify(approvedPrice.data));
  assert.equal(approvedPrice.data.manufacturerBasePrice, 95);
  ok(20, 'Confirm retailer pricing stays off-chain and requires explicit approval');

  console.log(`\nALL ${passed.length}/20 SCENARIOS PASSED`);
}

main().catch((err) => {
  console.error('INTEGRATION TEST FAILED:', err);
  process.exit(1);
});
