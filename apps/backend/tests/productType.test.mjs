import assert from 'node:assert/strict';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:5058';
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

  const m1Email = `pt_m1_${suffix}@tracechain.test`;
  const m2Email = `pt_m2_${suffix}@tracechain.test`;
  const retEmail = `pt_ret_${suffix}@tracechain.test`;
  const supEmail = `pt_sup_${suffix}@tracechain.test`;
  const carEmail = `pt_car_${suffix}@tracechain.test`;
  const conEmail = `pt_con_${suffix}@tracechain.test`;

  for (const u of [
    { name: 'M1', email: m1Email, password: 'Password123!', role: 'MANUFACTURER', organization: 'Org1' },
    { name: 'M2', email: m2Email, password: 'Password123!', role: 'MANUFACTURER', organization: 'Org2' },
    { name: 'Ret', email: retEmail, password: 'Password123!', role: 'RETAILER', organization: 'RetOrg' },
    { name: 'Sup', email: supEmail, password: 'Password123!', role: 'SUPPLIER', organization: 'SupOrg' },
    { name: 'Car', email: carEmail, password: 'Password123!', role: 'CARRIER', organization: 'CarOrg' },
    { name: 'Con', email: conEmail, password: 'Password123!', role: 'CONSUMER' },
  ]) {
    const r = await api('/api/v1/auth/register', { method: 'POST', body: u });
    assert.equal(r.status, 201, JSON.stringify(r.data));
  }

  const m1Tok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: m1Email, password: 'Password123!' } })).data.token;
  const m2Tok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: m2Email, password: 'Password123!' } })).data.token;
  const retTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: retEmail, password: 'Password123!' } })).data.token;
  const supTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: supEmail, password: 'Password123!' } })).data.token;
  const carTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: carEmail, password: 'Password123!' } })).data.token;
  const conTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: conEmail, password: 'Password123!' } })).data.token;

  // A. Invalid defaultTrackingMode rejected on POST
  const badModeCreate = await api('/api/v1/product-types', {
    method: 'POST',
    token: m1Tok,
    body: {
      name: `Bad Mode Item ${suffix}`,
      category: 'electronics_electrical',
      subcategory: 'computers',
      defaultTrackingMode: 'INVALID_MODE',
      defaultAttributes: { model: { value: 'X1', dataType: 'TEXT' } },
    },
  });
  assert.equal(badModeCreate.status, 400);
  ok('A1', 'Invalid defaultTrackingMode rejected with 400 on create');

  // Create valid ProductType (with custom attributeDefinitions)
  const ptCreate = await api('/api/v1/product-types', {
    method: 'POST',
    token: m1Tok,
    body: {
      name: `ProBook ${suffix}`,
      brand: 'HP',
      model: '450 G10',
      sku: `HP-450-${suffix}`,
      category: 'electronics_electrical',
      subcategory: 'computers',
      defaultTrackingMode: 'INDIVIDUAL',
      attributeDefinitions: [
        { key: 'ram_gb', name: 'RAM GB', dataType: 'NUMBER', unit: 'GB', min: 4 },
      ],
      defaultAttributes: {
        model: { value: '450 G10', dataType: 'TEXT' },
        ram_gb: { value: 16, dataType: 'NUMBER', unit: 'GB' },
      },
    },
  });
  assert.equal(ptCreate.status, 201, JSON.stringify(ptCreate.data));
  const ptId = ptCreate.data.productType.productTypeId;

  // A2. Invalid defaultTrackingMode rejected on PATCH
  const badModePatch = await api(`/api/v1/product-types/${ptId}`, {
    method: 'PATCH',
    token: m1Tok,
    body: { defaultTrackingMode: 'BOGUS' },
  });
  assert.equal(badModePatch.status, 400);
  ok('A2', 'Invalid defaultTrackingMode rejected with 400 on update');

  // B. Invalid defaultAttributes rejected on PATCH; omitted defaults preserved; historical snapshot preserved
  const itemBefore = await api('/api/v1/registrations/individual', {
    method: 'POST',
    token: m1Tok,
    body: {
      productTypeId: ptId,
      serialNumber: `SN-PT-${suffix}-1`,
      basePrice: 900,
    },
  });
  assert.equal(itemBefore.status, 201);

  const badAttrTypePatch = await api(`/api/v1/product-types/${ptId}`, {
    method: 'PATCH',
    token: m1Tok,
    body: {
      defaultAttributes: { ram_gb: { value: 'not-a-number', dataType: 'NUMBER' } },
    },
  });
  assert.equal(badAttrTypePatch.status, 400);

  const unknownAttrPatch = await api(`/api/v1/product-types/${ptId}`, {
    method: 'PATCH',
    token: m1Tok,
    body: {
      defaultAttributes: { unknown_field: 'hello' },
    },
  });
  assert.equal(unknownAttrPatch.status, 400);

  // Valid description-only update preserves existing defaultAttributes
  const descOnlyPatch = await api(`/api/v1/product-types/${ptId}`, {
    method: 'PATCH',
    token: m1Tok,
    body: { description: 'Updated description only' },
  });
  assert.equal(descOnlyPatch.status, 200);
  assert.equal(descOnlyPatch.data.productType.defaultAttributes.ram_gb.value, 16);

  // Update defaultAttributes to 32 GB and confirm earlier item stays at 16 GB
  const validAttrPatch = await api(`/api/v1/product-types/${ptId}`, {
    method: 'PATCH',
    token: m1Tok,
    body: {
      defaultAttributes: {
        model: { value: '450 G10', dataType: 'TEXT' },
        ram_gb: { value: 32, dataType: 'NUMBER', unit: 'GB' },
      },
    },
  });
  assert.equal(validAttrPatch.status, 200);

  const itemAfter = await api(`/api/v1/units/${itemBefore.data.productUnit.publicUnitId}`);
  assert.equal(itemAfter.data.unit.attributeSnapshot.ram_gb.value, 16);
  ok('B', 'Default attributes validated on update, omitted defaults preserved, historical snapshot untouched');

  // C. Concurrent duplicate ProductType creation (with NULL brand/model/sku!)
  const concurrentPT = await Promise.all([
    api('/api/v1/product-types', {
      method: 'POST',
      token: m1Tok,
      body: {
        name: `Concurrent Rice ${suffix}`,
        category: 'food_beverages',
        subcategory: 'packaged_food',
        defaultAttributes: { ingredients: { value: 'Rice', dataType: 'TEXT' } },
      },
    }),
    api('/api/v1/product-types', {
      method: 'POST',
      token: m1Tok,
      body: {
        name: `Concurrent Rice ${suffix}`,
        category: 'food_beverages',
        subcategory: 'packaged_food',
        defaultAttributes: { ingredients: { value: 'Rice', dataType: 'TEXT' } },
      },
    }),
  ]);
  const ptStatuses = concurrentPT.map((r) => r.status).sort((a, b) => a - b);
  assert.deepEqual(ptStatuses, [201, 409], `Expected [201, 409], got ${JSON.stringify(concurrentPT)}`);
  ok('C', 'Concurrent duplicate ProductType creation returns 201 and 409 even with nullable fields');

  // D. Search endpoint security (mine=true auth, manufacturer scoping, public field filtering)
  const unauthMine = await api('/api/v1/product-types?mine=true');
  assert.equal(unauthMine.status, 401);

  const retMine = await api('/api/v1/product-types?mine=true', { token: retTok });
  assert.equal(retMine.status, 403);

  // M2 creates their own ProductType; M1 calling mine=true must not see M2's type
  const m2Pt = await api('/api/v1/product-types', {
    method: 'POST',
    token: m2Tok,
    body: {
      name: `M2 Private Gadget ${suffix}`,
      category: 'electronics_electrical',
      subcategory: 'computers',
      defaultAttributes: { model: { value: 'M2-X', dataType: 'TEXT' } },
    },
  });
  assert.equal(m2Pt.status, 201);

  const m1Mine = await api('/api/v1/product-types?mine=true', { token: m1Tok });
  assert.equal(m1Mine.status, 200);
  assert.ok(m1Mine.data.productTypes.every((p) => p.publicTypeId !== m2Pt.data.productType.publicTypeId));

  // Public detail lookup should not expose internal batches or manufacturerId
  const pubDetail = await api(`/api/v1/product-types/${ptId}`);
  assert.equal(pubDetail.status, 200);
  assert.equal(pubDetail.data.productType.batches, undefined);
  assert.equal(pubDetail.data.productType.manufacturerId, undefined);
  ok('D', 'Search mine=true enforces auth/scoping and public details omit internal fields');

  // E. Role authorization checks for create and update
  for (const [roleName, tok] of [
    ['RETAILER', retTok],
    ['SUPPLIER', supTok],
    ['CARRIER', carTok],
    ['CONSUMER', conTok],
  ]) {
    const rCreate = await api('/api/v1/product-types', {
      method: 'POST',
      token: tok,
      body: { name: 'Forbidden', category: 'other_custom' },
    });
    assert.equal(rCreate.status, 403, `${roleName} must be rejected from POST /product-types`);

    const rPatch = await api(`/api/v1/product-types/${ptId}`, {
      method: 'PATCH',
      token: tok,
      body: { description: 'Hacked' },
    });
    assert.equal(rPatch.status, 403, `${roleName} must be rejected from PATCH /product-types`);
  }

  // M2 (different manufacturer) cannot update M1's ProductType
  const crossUpdate = await api(`/api/v1/product-types/${ptId}`, {
    method: 'PATCH',
    token: m2Tok,
    body: { description: 'Unauthorized cross-org edit' },
  });
  assert.equal(crossUpdate.status, 403);
  ok('E', 'Role & manufacturer ownership authorization enforced across all ProductType mutations');

  console.log(`\nALL ${passed.length}/6 PRODUCT_TYPE REVIEW TESTS PASSED`);
}

main().catch((err) => {
  console.error('PRODUCT_TYPE TEST FAILED:', err);
  process.exit(1);
});
