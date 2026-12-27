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
function ok(id, label) {
  passed.push({ id, label });
  console.log(`PASS [${id}] ${label}`);
}

async function main() {
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.database, 'Connected');

  const mfgEmail = `inv_mfg_${suffix}@tracechain.test`;
  const ret1Email = `inv_ret1_${suffix}@tracechain.test`;
  const ret2Email = `inv_ret2_${suffix}@tracechain.test`;
  const supEmail = `inv_sup_${suffix}@tracechain.test`;

  for (const u of [
    { name: 'Inv Mfg', email: mfgEmail, password: 'Password123!', role: 'MANUFACTURER', organization: 'InvMfgOrg' },
    { name: 'Retailer One', email: ret1Email, password: 'Password123!', role: 'RETAILER', organization: 'GreenMart One' },
    { name: 'Retailer Two', email: ret2Email, password: 'Password123!', role: 'RETAILER', organization: 'FreshStop Two' },
    { name: 'Supplier One', email: supEmail, password: 'Password123!', role: 'SUPPLIER', organization: 'LogiHub' },
  ]) {
    const r = await api('/api/v1/auth/register', { method: 'POST', body: u });
    assert.equal(r.status, 201, JSON.stringify(r.data));
  }

  const mfgTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: mfgEmail, password: 'Password123!' } })).data.token;
  const ret1Tok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: ret1Email, password: 'Password123!' } })).data.token;
  const ret2Tok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: ret2Email, password: 'Password123!' } })).data.token;
  const supTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: supEmail, password: 'Password123!' } })).data.token;

  // Manufacturer registers 2 products; confirm no inventory is auto-created
  const prod1Res = await api('/api/products/register', {
    method: 'POST',
    token: mfgTok,
    body: {
      name: 'Inventory Test Rice',
      category: 'food_beverages',
      subcategory: 'packaged_food',
      manufacturingDate: '2026-12-01',
      expiryDate: '2027-12-01',
      quantityOriginal: 500,
      basePrice: 120,
      unit: 'kg',
      attributes: { ingredients: { value: 'Organic Rice', dataType: 'TEXT' } },
    },
  });
  assert.equal(prod1Res.status, 201, JSON.stringify(prod1Res.data));
  const product1Id = prod1Res.data.product.productId;

  const prod2Res = await api('/api/products/register', {
    method: 'POST',
    token: mfgTok,
    body: {
      name: 'Inventory Test Laptop',
      category: 'electronics_electrical',
      subcategory: 'computers',
      quantityOriginal: 25,
      basePrice: 1000,
      unit: 'units',
      attributes: { model: { value: 'L-14', dataType: 'TEXT' } },
    },
  });
  assert.equal(prod2Res.status, 201, JSON.stringify(prod2Res.data));
  const product2Id = prod2Res.data.product.productId;

  // Confirm retailer starts with empty inventory (no auto-creation on product registration)
  const initialInv = await api('/api/v1/inventory', { token: ret1Tok });
  assert.equal(initialInv.status, 200);
  assert.equal(initialInv.data.inventory.length, 0);

  // 1. Retailer adds a product (and verify client-supplied retailerId is ignored)
  const create1 = await api('/api/v1/inventory', {
    method: 'POST',
    token: ret1Tok,
    body: {
      productId: product1Id,
      retailerId: '00000000-0000-0000-0000-000000000000',
      quantity: 40,
      location: 'Cold Aisle B',
    },
  });
  assert.equal(create1.status, 201, JSON.stringify(create1.data));
  assert.equal(create1.data.inventory.quantity, 40);
  assert.equal(create1.data.inventory.location, 'Cold Aisle B');
  assert.equal(create1.data.inventory.dynamicPricingEnabled, false);
  assert.equal(create1.data.inventory.sellingPrice, null);
  assert.notEqual(create1.data.inventory.retailerId, '00000000-0000-0000-0000-000000000000');
  const inv1Id = create1.data.inventory.inventoryId;
  ok(1, 'Retailer adds a product to inventory (with dynamicPricingEnabled=false & ignores spoofed retailerId)');

  // 2. Duplicate inventory creation is rejected
  const dupCreate = await api('/api/v1/inventory', {
    method: 'POST',
    token: ret1Tok,
    body: { productId: product1Id, quantity: 10 },
  });
  assert.equal(dupCreate.status, 409, JSON.stringify(dupCreate.data));
  ok(2, 'Duplicate inventory creation is rejected with 409');

  // Retailer 2 adds product2 so each retailer has distinct records
  const create2 = await api('/api/v1/inventory', {
    method: 'POST',
    token: ret2Tok,
    body: { productId: product2Id, quantity: 12, location: 'Tech Bay 1' },
  });
  assert.equal(create2.status, 201);
  const inv2Id = create2.data.inventory.inventoryId;

  // 3. Retailer sees only their own inventory (and test search + pagination)
  const list1 = await api('/api/v1/inventory?page=1&limit=10&search=Rice', { token: ret1Tok });
  assert.equal(list1.status, 200);
  assert.equal(list1.data.inventory.length, 1);
  assert.equal(list1.data.inventory[0].inventoryId, inv1Id);
  assert.equal(list1.data.inventory[0].product.name, 'Inventory Test Rice');

  const list2 = await api('/api/v1/inventory', { token: ret2Tok });
  assert.equal(list2.status, 200);
  assert.equal(list2.data.inventory.length, 1);
  assert.equal(list2.data.inventory[0].inventoryId, inv2Id);
  ok(3, 'Retailer sees only their own inventory with search & pagination');

  // 4. Retailer cannot access or modify another retailer's inventory
  const crossGet = await api(`/api/v1/inventory/${inv2Id}`, { token: ret1Tok });
  assert.equal(crossGet.status, 403);
  const crossPatch = await api(`/api/v1/inventory/${inv2Id}`, {
    method: 'PATCH',
    token: ret1Tok,
    body: { quantity: 999 },
  });
  assert.equal(crossPatch.status, 403);
  const ownGet = await api(`/api/v1/inventory/${inv1Id}`, { token: ret1Tok });
  assert.equal(ownGet.status, 200);
  ok(4, 'Retailer cannot GET or PATCH another retailer inventory');

  // 5. Retailer can update their stock quantity & location; cannot mutate productId/retailerId
  const patchOk = await api(`/api/v1/inventory/${inv1Id}`, {
    method: 'PATCH',
    token: ret1Tok,
    body: { quantity: 65, location: 'Front Shelf A1' },
  });
  assert.equal(patchOk.status, 200, JSON.stringify(patchOk.data));
  assert.equal(patchOk.data.inventory.quantity, 65);
  assert.equal(patchOk.data.inventory.location, 'Front Shelf A1');

  const patchImmutable = await api(`/api/v1/inventory/${inv1Id}`, {
    method: 'PATCH',
    token: ret1Tok,
    body: { productId: product2Id },
  });
  assert.equal(patchImmutable.status, 400);
  ok(5, 'Retailer updates stock quantity/location and immutable FKs are protected');

  // 6. Invalid quantities are rejected
  for (const badQty of [-1, 12.5, 'abc', null, true]) {
    const r = await api('/api/v1/inventory', {
      method: 'POST',
      token: ret1Tok,
      body: { productId: product2Id, quantity: badQty },
    });
    assert.equal(r.status, 400, `Expected 400 for quantity=${String(badQty)}, got ${r.status}`);
  }
  const badPatchQty = await api(`/api/v1/inventory/${inv1Id}`, {
    method: 'PATCH',
    token: ret1Tok,
    body: { quantity: -10 },
  });
  assert.equal(badPatchQty.status, 400);
  ok(6, 'Invalid quantities are rejected');

  // 7. Unknown products are rejected
  const unknownProd = await api('/api/v1/inventory', {
    method: 'POST',
    token: ret1Tok,
    body: { productId: '11111111-1111-4111-8111-111111111111', quantity: 5 },
  });
  assert.equal(unknownProd.status, 404);
  ok(7, 'Unknown products are rejected with 404');

  // 8. Manufacturer and Supplier cannot create or view retailer inventory
  const mfgCreate = await api('/api/v1/inventory', {
    method: 'POST',
    token: mfgTok,
    body: { productId: product1Id, quantity: 10 },
  });
  assert.equal(mfgCreate.status, 403);
  const supList = await api('/api/v1/inventory', { token: supTok });
  assert.equal(supList.status, 403);
  ok(8, 'Manufacturer and other non-retailer roles cannot access inventory endpoints');

  // 9, 10, 11. Unapproved pricing rejected; approved pricing updates InventoryItem only; basePrice unchanged
  const unapprovedPrice = await api('/api/v1/pricing/approve', {
    method: 'POST',
    token: ret1Tok,
    body: { productId: product1Id, newPrice: 99, approved: false },
  });
  assert.equal(unapprovedPrice.status, 400);
  ok(10, 'Unapproved pricing is rejected with 400');

  const approvedPrice = await api('/api/v1/pricing/approve', {
    method: 'POST',
    token: ret1Tok,
    body: {
      productId: product1Id,
      newPrice: 102,
      suggestedPrice: 102,
      discountPercent: 15,
      approved: true,
      reason: 'Retailer approved markdown',
    },
  });
  assert.equal(approvedPrice.status, 200, JSON.stringify(approvedPrice.data));
  assert.equal(Number(approvedPrice.data.inventory.sellingPrice), 102);
  assert.equal(approvedPrice.data.manufacturerBasePrice, 120);
  ok(9, 'Approved pricing succeeds after inventory creation');

  const prodAfter = await api(`/api/products/${product1Id}`);
  assert.equal(prodAfter.status, 200);
  assert.equal(Number(prodAfter.data.product.basePrice), 120);
  ok(11, 'Manufacturer basePrice remains unchanged');

  // 12. Pagination validation (reject malformed page/limit, cap at 100, keep defaults)
  for (const qs of ['page=abc', 'page=1.5', 'page=0', 'page=-2', 'limit=-1', 'limit=0', 'limit=2.5']) {
    const badPage = await api(`/api/v1/inventory?${qs}`, { token: ret1Tok });
    assert.equal(badPage.status, 400, `Expected 400 for ?${qs}, got ${badPage.status}`);
  }
  const cappedLimit = await api('/api/v1/inventory?page=1&limit=150', { token: ret1Tok });
  assert.equal(cappedLimit.status, 200);
  assert.equal(cappedLimit.data.pagination.limit, 100);
  const defaultPage = await api('/api/v1/inventory', { token: ret1Tok });
  assert.equal(defaultPage.status, 200);
  assert.equal(defaultPage.data.pagination.page, 1);
  assert.equal(defaultPage.data.pagination.limit, 50);
  ok(12, 'Malformed pagination params rejected with 400 and limit capped at 100');

  // 13. Concurrent duplicate creation returns one 201 and one 409 (never 500)
  const concurrentResults = await Promise.all([
    api('/api/v1/inventory', {
      method: 'POST',
      token: ret1Tok,
      body: { productId: product2Id, quantity: 15, location: 'Tech Rack 1' },
    }),
    api('/api/v1/inventory', {
      method: 'POST',
      token: ret1Tok,
      body: { productId: product2Id, quantity: 15, location: 'Tech Rack 1' },
    }),
  ]);
  const statuses = concurrentResults.map((r) => r.status).sort((a, b) => a - b);
  assert.deepEqual(statuses, [201, 409], `Expected [201, 409], got ${JSON.stringify(concurrentResults)}`);
  const conflictResp = concurrentResults.find((r) => r.status === 409);
  assert.equal(conflictResp.data.message, 'Inventory record already exists for this product and retailer');
  ok(13, 'Concurrent duplicate inventory creation returns 201 and 409 (P2002 handled)');

  console.log(`\nALL ${passed.length}/13 INVENTORY & PRICING TESTS PASSED`);
}

main().catch((err) => {
  console.error('INVENTORY TEST FAILED:', err);
  process.exit(1);
});
