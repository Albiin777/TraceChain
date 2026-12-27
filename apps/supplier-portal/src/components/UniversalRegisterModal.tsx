import React, { useEffect, useMemo, useState } from 'react';
import type {
  AttributeDataType,
  CategoryDefinition,
  CustomPropertyItem,
  PortalUser,
  ProductTypeItem,
  RegisterBatchResponse,
  TrackingMode,
} from '../types';
import { USE_MOCK } from '../services/apiClient';
import { batchService } from '../services/batchService';
import { categoryService } from '../services/categoryService';
import { conditionsService } from '../services/conditionsService';
import { productTypeService } from '../services/productTypeService';
import { toIsoDate } from '../utils/formatters';
import { validateBatchRegistration } from '../utils/validation';
import {
  CheckCircle2,
  Clock,
  Layers,
  Package,
  Plus,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';

interface UniversalRegisterModalProps {
  currentUser: PortalUser;
  onClose: () => void;
  onRegistered: (
    result: RegisterBatchResponse & {
      name: string;
      expiryDate?: string;
      quantity: number;
      unit: string;
    }
  ) => void;
}

const FALLBACK_CATEGORIES: CategoryDefinition[] = [
  {
    key: 'food_beverages',
    name: 'Food and Beverages',
    description: 'Processed, packaged, fresh, frozen foods and beverages.',
    supportsExpiry: true,
    requireExpiry: true,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: true,
    subcategories: [
      { key: 'packaged_food', name: 'Packaged & Dry Food', description: 'Dry and packaged food items' },
    ],
    attributes: [
      { key: 'ingredients', name: 'Ingredients', dataType: 'TEXT', description: 'Ingredients list', required: true },
    ],
    conditionFields: [
      { key: 'storageTemperature', name: 'Storage Temperature', dataType: 'TEXT', description: 'Recommended storage temp', unit: '°C' },
      { key: 'humidity', name: 'Relative Humidity', dataType: 'TEXT', description: 'Target RH', unit: '% RH' },
      { key: 'packagingConditions', name: 'Packaging Conditions', dataType: 'TEXT', description: 'Packaging method' },
      { key: 'handlingInstructions', name: 'Handling Instructions', dataType: 'TEXT', description: 'Handling guidance' },
    ],
  },
];

function slugifyKey(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export const UniversalRegisterModal: React.FC<UniversalRegisterModalProps> = ({
  currentUser,
  onClose,
  onRegistered,
}) => {
  const [categories, setCategories] = useState<CategoryDefinition[]>(FALLBACK_CATEGORIES);

  // Catalogue (ProductType) search & selection state
  const [typeSearch, setTypeSearch] = useState('');
  const [productTypes, setProductTypes] = useState<ProductTypeItem[]>([]);
  const [selectedProductType, setSelectedProductType] = useState<ProductTypeItem | null>(null);
  const [showCreateTypeForm, setShowCreateTypeForm] = useState(false);
  const [creatingType, setCreatingType] = useState(false);

  // New ProductType creation form
  const [newType, setNewType] = useState({
    name: '',
    brand: '',
    model: '',
    sku: '',
    category: 'electronics_electrical',
    subcategory: 'computers',
    description: '',
    countryOfOrigin: '',
    defaultTrackingMode: 'INDIVIDUAL' as TrackingMode,
  });

  // Registration mode
  const [trackingMode, setTrackingMode] = useState<TrackingMode>('BATCH');
  const [updateDefaultsOnSave, setUpdateDefaultsOnSave] = useState(false);

  const todayIso = toIsoDate(0);

  // Batch / Individual / Hybrid registration inputs
  const [regForm, setRegForm] = useState({
    batchNumber: `BAT-${Math.floor(1000 + Math.random() * 9000)}`,
    quantity: '10',
    unit: 'units',
    basePrice: '25',
    manufacturingDate: todayIso,
    expiryDate: '',
    description: '',
    serialNumber: '',
    imei: '',
    warrantyMonths: '12',
    bulkSerialsText: '',
  });

  // Category & ProductType attribute values
  const [attributeValues, setAttributeValues] = useState<Record<string, string | boolean>>({});
  const [attributeUnits, setAttributeUnits] = useState<Record<string, string>>({});

  // Custom properties ("Add New Property")
  const [customProperties, setCustomProperties] = useState<CustomPropertyItem[]>([]);
  const [showAddPropForm, setShowAddPropForm] = useState(false);
  const [newProp, setNewProp] = useState<{
    name: string;
    dataType: AttributeDataType;
    value: string;
    unit: string;
    description: string;
    submitForPromotion: boolean;
  }>({
    name: '',
    dataType: 'TEXT',
    value: '',
    unit: '',
    description: '',
    submitForPromotion: false,
  });
  const [propError, setPropError] = useState<string | null>(null);

  // Reusable manufacturing conditions
  const [conditions, setConditions] = useState<Record<string, string | boolean>>({});
  const [savedPresetConditions, setSavedPresetConditions] = useState<Record<string, string | number | boolean> | null>(null);
  const [presetRemainingSec, setPresetRemainingSec] = useState<number>(0);
  const [presetStatusMsg, setPresetStatusMsg] = useState<string | null>(null);
  const [savingPreset, setSavingPreset] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load categories
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const cats = await categoryService.getCategories();
        if (active && cats.length > 0) {
          setCategories(cats);
        }
      } catch (err) {
        console.error('Failed to load categories:', err);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Load ProductTypes when modal opens or search changes
  useEffect(() => {
    if (USE_MOCK) return;
    let active = true;
    const handle = setTimeout(async () => {
      try {
        const list = await productTypeService.search({
          search: typeSearch.trim() || undefined,
          mine: true,
        });
        if (active) setProductTypes(list);
      } catch (err) {
        console.error('Failed to search ProductTypes:', err);
      }
    }, 150);
    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [typeSearch]);

  const activeCategoryKey = selectedProductType?.category || newType.category;
  const activeSubcategoryKey = selectedProductType?.subcategory || newType.subcategory;

  const currentCategory = useMemo(
    () => categories.find((c) => c.key === activeCategoryKey) || categories[0],
    [categories, activeCategoryKey]
  );

  const currentSubcategory = useMemo(
    () =>
      currentCategory?.subcategories.find((s) => s.key === activeSubcategoryKey) ||
      currentCategory?.subcategories[0],
    [currentCategory, activeSubcategoryKey]
  );

  const newTypeCategory = useMemo(
    () => categories.find((c) => c.key === newType.category) || categories[0],
    [categories, newType.category]
  );

  const policy = useMemo(
    () => ({
      supportsExpiry: currentSubcategory?.supportsExpiry ?? currentCategory?.supportsExpiry ?? true,
      requireExpiry: currentSubcategory?.requireExpiry ?? currentCategory?.requireExpiry ?? false,
      supportsManufacturingDate:
        currentSubcategory?.supportsManufacturingDate ?? currentCategory?.supportsManufacturingDate ?? true,
      supportsBatchNumber:
        currentSubcategory?.supportsBatchNumber ?? currentCategory?.supportsBatchNumber ?? true,
    }),
    [currentCategory, currentSubcategory]
  );

  const applicableAttributes = useMemo(() => {
    if (!currentCategory) return [];
    const standard = currentCategory.attributes.filter(
      (a) => !a.subcategoryKeys || (currentSubcategory && a.subcategoryKeys.includes(currentSubcategory.key))
    );
    const customFromType = (selectedProductType?.attributeDefinitions || []).map((d) => ({
      ...d,
      required: Boolean(d.required),
    }));
    return [...standard, ...customFromType];
  }, [currentCategory, currentSubcategory, selectedProductType]);

  const applicableConditions = useMemo(() => {
    if (!currentCategory) return [];
    return currentCategory.conditionFields.filter(
      (c) => !c.subcategoryKeys || (currentSubcategory && c.subcategoryKeys.includes(currentSubcategory.key))
    );
  }, [currentCategory, currentSubcategory]);

  // Select a ProductType and hydrate its default attributes & tracking mode
  const handleSelectProductType = (pt: ProductTypeItem) => {
    setSelectedProductType(pt);
    setShowCreateTypeForm(false);
    setTrackingMode(pt.defaultTrackingMode || 'BATCH');
    setUpdateDefaultsOnSave(false);
    setFormError(null);

    const nextVals: Record<string, string | boolean> = {};
    const nextUnits: Record<string, string> = {};
    if (pt.defaultAttributes) {
      for (const [k, entry] of Object.entries(pt.defaultAttributes)) {
        if (entry && typeof entry === 'object' && 'value' in entry) {
          nextVals[k] = typeof entry.value === 'boolean' ? entry.value : String(entry.value);
          if (entry.unit) nextUnits[k] = entry.unit;
        }
      }
    }
    setAttributeValues(nextVals);
    setAttributeUnits(nextUnits);
    setConditions({});
    setPresetStatusMsg(null);
  };

  // Check active 1-hour manufacturing condition preset for selected category/subcategory
  useEffect(() => {
    if (!currentCategory || !currentSubcategory || trackingMode === 'INDIVIDUAL') return;
    let active = true;

    const checkPreset = async () => {
      if (USE_MOCK) return;
      try {
        const res = await conditionsService.getActivePreset(
          currentCategory.key,
          currentSubcategory.key
        );
        if (!active) return;
        if (res.exists && res.preset && res.remainingSeconds > 0) {
          setSavedPresetConditions(res.preset.conditions);
          setPresetRemainingSec(res.remainingSeconds);
        } else {
          setSavedPresetConditions(null);
          setPresetRemainingSec(0);
        }
      } catch {
        if (active) {
          setSavedPresetConditions(null);
          setPresetRemainingSec(0);
        }
      }
    };
    void checkPreset();
    return () => {
      active = false;
    };
  }, [currentCategory, currentSubcategory, trackingMode]);

  useEffect(() => {
    if (presetRemainingSec <= 0) return;
    const timer = setInterval(() => {
      setPresetRemainingSec((prev) => {
        if (prev <= 1) {
          setSavedPresetConditions(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [presetRemainingSec]);

  const buildAttributesPayload = () => {
    const attributesPayload: Record<
      string,
      { value: string | number | boolean; dataType: AttributeDataType; unit?: string }
    > = {};

    for (const attr of applicableAttributes) {
      const raw = attributeValues[attr.key];
      const isEmpty = raw === undefined || raw === '' || raw === null;
      if (isEmpty) {
        if (attr.required) {
          throw new Error(`"${attr.name}" is required for ${currentCategory?.name}.`);
        }
        continue;
      }
      let typedVal: string | number | boolean = raw;
      if (attr.dataType === 'NUMBER') {
        const num = Number(raw);
        if (!Number.isFinite(num)) {
          throw new Error(`"${attr.name}" must be a valid number.`);
        }
        typedVal = num;
      } else if (attr.dataType === 'BOOLEAN') {
        typedVal = Boolean(raw);
      } else {
        typedVal = String(raw).trim();
      }
      const unit = attributeUnits[attr.key] || attr.unit;
      attributesPayload[attr.key] = {
        value: typedVal,
        dataType: attr.dataType,
        ...(unit ? { unit } : {}),
      };
    }
    return attributesPayload;
  };

  const handleCreateProductType = async () => {
    setFormError(null);
    if (!newType.name.trim()) {
      setFormError('ProductType Name is required (e.g., Dell Latitude 5450 or Organic Rice).');
      return;
    }

    setCreatingType(true);
    try {
      const attrs = buildAttributesPayload();
      const created = await productTypeService.create({
        name: newType.name.trim(),
        brand: newType.brand.trim() || undefined,
        model: newType.model.trim() || undefined,
        sku: newType.sku.trim() || undefined,
        category: newType.category,
        subcategory: newType.subcategory || undefined,
        description: newType.description.trim() || undefined,
        countryOfOrigin: newType.countryOfOrigin.trim() || undefined,
        defaultTrackingMode: newType.defaultTrackingMode,
        defaultAttributes: attrs,
      });

      setProductTypes((prev) => [created, ...prev]);
      handleSelectProductType(created);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create ProductType.');
    } finally {
      setCreatingType(false);
    }
  };

  const handleSaveConditionsForReuse = async () => {
    if (!currentCategory || !currentSubcategory) return;
    setPresetStatusMsg(null);
    const payload: Record<string, string | number | boolean> = {};
    for (const field of applicableConditions) {
      const val = conditions[field.key];
      if (val !== undefined && val !== '') payload[field.key] = val;
    }
    if (Object.keys(payload).length === 0) {
      setPresetStatusMsg('Enter at least one condition above before saving for reuse.');
      return;
    }
    setSavingPreset(true);
    try {
      const res = await conditionsService.savePreset(
        currentCategory.key,
        currentSubcategory.key,
        payload
      );
      setSavedPresetConditions(res.preset?.conditions || payload);
      setPresetRemainingSec(res.remainingSeconds || 3600);
      setPresetStatusMsg('Conditions saved on server for 1 hour.');
    } catch (err) {
      setPresetStatusMsg(err instanceof Error ? err.message : 'Failed to save conditions.');
    } finally {
      setSavingPreset(false);
    }
  };

  const handleFillWithSavedConditions = () => {
    if (!savedPresetConditions || presetRemainingSec <= 0) return;
    const populated: Record<string, string | boolean> = {};
    for (const field of applicableConditions) {
      const savedVal = savedPresetConditions[field.key];
      if (savedVal !== undefined && savedVal !== null) {
        populated[field.key] = typeof savedVal === 'boolean' ? savedVal : String(savedVal);
      }
    }
    setConditions((prev) => ({ ...prev, ...populated }));
    setPresetStatusMsg('Populated compatible conditions. Please review before submitting.');
  };

  const handleAutoGenerateSerials = () => {
    const qty = Math.max(1, Math.min(200, parseInt(regForm.quantity, 10) || 1));
    const prefix = (regForm.batchNumber || 'ITEM').replace(/[^A-Za-z0-9-]/g, '');
    const list = Array.from({ length: qty }, (_, i) => `${prefix}-${String(i + 1).padStart(3, '0')}`);
    setRegForm((prev) => ({ ...prev, bulkSerialsText: list.join('\n') }));
  };

  const handleAddCustomProperty = () => {
    setPropError(null);
    const name = newProp.name.trim();
    if (!name) return setPropError('Property name is required.');
    const key = slugifyKey(name);
    if (!key) return setPropError('Property name must contain letters or numbers.');
    if (customProperties.some((p) => p.key === key)) {
      return setPropError(`Property "${name}" is already added.`);
    }
    let parsedValue: string | number | boolean = newProp.value.trim();
    if (newProp.dataType === 'NUMBER') {
      const n = Number(newProp.value);
      if (newProp.value.trim() === '' || !Number.isFinite(n)) return setPropError('Enter a valid number.');
      parsedValue = n;
    } else if (newProp.dataType === 'BOOLEAN') {
      parsedValue = newProp.value === 'true';
    } else if (!parsedValue) {
      return setPropError('Property value is required.');
    }

    setCustomProperties((prev) => [
      ...prev,
      {
        key,
        name,
        dataType: newProp.dataType,
        value: parsedValue,
        unit: newProp.unit.trim() || null,
        description: newProp.description.trim() || null,
        submitForPromotion: newProp.submitForPromotion,
      },
    ]);
    setNewProp({
      name: '',
      dataType: 'TEXT',
      value: '',
      unit: '',
      description: '',
      submitForPromotion: false,
    });
    setShowAddPropForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedProductType && !USE_MOCK) {
      setFormError('Please select an existing ProductType or create one first.');
      return;
    }

    let attributesPayload: Record<string, { value: string | number | boolean; dataType: AttributeDataType; unit?: string }>;
    try {
      attributesPayload = buildAttributesPayload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid attributes.');
      return;
    }

    const conditionsSnapshot: Record<string, string | number | boolean> = {};
    for (const field of applicableConditions) {
      const raw = conditions[field.key];
      if (raw !== undefined && raw !== '') conditionsSnapshot[field.key] = raw;
    }

    const parsedPrice = parseFloat(regForm.basePrice) || 0;
    const parsedQty = trackingMode === 'INDIVIDUAL' ? 1 : parseInt(regForm.quantity, 10);

    const dateErr = validateBatchRegistration(
      {
        manufacturingDate: policy.supportsManufacturingDate ? regForm.manufacturingDate || undefined : undefined,
        expiryDate: policy.supportsExpiry && trackingMode !== 'INDIVIDUAL' ? regForm.expiryDate || undefined : undefined,
        quantity: parsedQty,
      },
      { requireExpiry: policy.requireExpiry && trackingMode !== 'INDIVIDUAL' }
    );
    if (dateErr) {
      setFormError(dateErr);
      return;
    }

    setIsSubmitting(true);
    try {
      if (USE_MOCK || !selectedProductType) {
        const res = await batchService.registerBatch(
          {
            name: newType.name.trim() || 'Product',
            category: currentCategory.key,
            subcategory: currentSubcategory?.key,
            description: regForm.description.trim() || undefined,
            manufacturingDate: regForm.manufacturingDate || undefined,
            expiryDate: regForm.expiryDate || undefined,
            quantity: parsedQty,
            basePrice: parsedPrice,
            unit: regForm.unit,
            attributes: attributesPayload,
            manufacturingConditions: conditionsSnapshot,
            customProperties,
          },
          { requireExpiry: policy.requireExpiry }
        );
        onRegistered({
          ...res,
          name: newType.name.trim() || 'Product',
          expiryDate: regForm.expiryDate || undefined,
          quantity: parsedQty,
          unit: regForm.unit,
        });
        return;
      }

      if (trackingMode === 'BATCH') {
        const res = await batchService.registerBatchMode({
          productTypeId: selectedProductType.productTypeId,
          batchNumber: regForm.batchNumber.trim(),
          quantity: parsedQty,
          unit: regForm.unit,
          basePrice: parsedPrice,
          manufacturingDate: regForm.manufacturingDate || undefined,
          expiryDate: policy.supportsExpiry ? regForm.expiryDate || undefined : undefined,
          description: regForm.description.trim() || undefined,
          attributes: attributesPayload,
          manufacturingConditions: conditionsSnapshot,
          customProperties,
          updateProductTypeDefaults: updateDefaultsOnSave,
        });
        onRegistered({
          ...res,
          name: selectedProductType.name,
          expiryDate: regForm.expiryDate || undefined,
          quantity: parsedQty,
          unit: regForm.unit,
        });
      } else if (trackingMode === 'INDIVIDUAL') {
        if (!regForm.serialNumber.trim()) {
          throw new Error('Serial Number is required for Individual Item registration.');
        }
        const warrantyMonths = parseInt(regForm.warrantyMonths, 10);
        const res = await batchService.registerIndividualMode({
          productTypeId: selectedProductType.productTypeId,
          serialNumber: regForm.serialNumber.trim(),
          imei: regForm.imei.trim() || undefined,
          warrantyInfo: Number.isFinite(warrantyMonths) ? { warrantyMonths } : undefined,
          manufacturingDate: regForm.manufacturingDate || undefined,
          basePrice: parsedPrice,
          unit: 'units',
          description: regForm.description.trim() || undefined,
          attributes: attributesPayload,
          manufacturingConditions: conditionsSnapshot,
          customProperties,
          updateProductTypeDefaults: updateDefaultsOnSave,
        });
        onRegistered({
          ...res,
          name: `${selectedProductType.name} (S/N: ${regForm.serialNumber.trim()})`,
          quantity: 1,
          unit: 'units',
        });
      } else {
        const serials = regForm.bulkSerialsText
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (serials.length === 0) {
          throw new Error('Enter at least one serial number (or click Auto-generate) for Hybrid registration.');
        }
        const warrantyMonths = parseInt(regForm.warrantyMonths, 10);
        const res = await batchService.registerHybridMode({
          productTypeId: selectedProductType.productTypeId,
          batchNumber: regForm.batchNumber.trim(),
          quantity: parsedQty,
          unit: regForm.unit,
          basePrice: parsedPrice,
          manufacturingDate: regForm.manufacturingDate || undefined,
          expiryDate: policy.supportsExpiry ? regForm.expiryDate || undefined : undefined,
          description: regForm.description.trim() || undefined,
          attributes: attributesPayload,
          manufacturingConditions: conditionsSnapshot,
          customProperties,
          updateProductTypeDefaults: updateDefaultsOnSave,
          units: serials.map((serialNumber) => ({
            serialNumber,
            ...(Number.isFinite(warrantyMonths) ? { warrantyInfo: { warrantyMonths } } : {}),
          })),
        });
        onRegistered({
          ...res,
          name: `${selectedProductType.name} (${serials.length} tracked units)`,
          expiryDate: regForm.expiryDate || undefined,
          quantity: parsedQty,
          unit: regForm.unit,
        });
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1713]/60 backdrop-blur-xs p-4">
      <div className="bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#DDD4C8] max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EADDD0] flex items-center justify-between bg-[#F6F2EA]">
          <div>
            <h3 className="text-base font-semibold text-[#1B1713]">
              Product Catalogue & Physical Registration
            </h3>
            <p className="text-xs text-[#837A72]">
              Select or create a reusable ProductType, then register a Batch, Individual Unit, or Hybrid Batch
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-[#837A72] hover:text-[#1B1713] p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 text-xs bg-[#FFFFFF]">
          {formError && (
            <div className="p-3 bg-red-50 border border-red-300 rounded-lg text-red-900 text-xs">
              {formError}
            </div>
          )}

          {/* STEP 1: ProductType Catalogue Selection / Creation */}
          <div className="p-4 rounded-lg bg-[#F6F2EA]/70 border border-[#DDD4C8] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-[#1B1713] text-xs uppercase tracking-wide flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#747E67]" />
                1. Product Catalogue (ProductType)
              </h4>
              <button
                type="button"
                onClick={() => {
                  setShowCreateTypeForm((v) => !v);
                  if (!showCreateTypeForm) setSelectedProductType(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#747E67] text-white text-xs font-medium hover:bg-[#5E6752]"
              >
                <Plus className="w-3.5 h-3.5" />
                {showCreateTypeForm ? 'Browse Existing Catalogue' : 'Create New ProductType'}
              </button>
            </div>

            {!showCreateTypeForm ? (
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#837A72] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search existing ProductType by name, brand, model, or SKU..."
                    value={typeSearch}
                    onChange={(e) => setTypeSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 border border-[#DDD4C8] rounded-lg bg-white text-xs"
                  />
                </div>

                {selectedProductType ? (
                  <div className="p-3 rounded-lg border-2 border-[#747E67] bg-white flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#747E67]" />
                        <span className="font-semibold text-[#1B1713]">{selectedProductType.name}</span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#EADDD0] text-[#3E2B22]">
                          {selectedProductType.publicTypeId} · v{selectedProductType.attributeVersion}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#837A72] mt-0.5">
                        {[selectedProductType.brand, selectedProductType.model, selectedProductType.sku]
                          .filter(Boolean)
                          .join(' · ') || 'Standard catalogue entry'}{' '}
                        · {currentCategory?.name}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedProductType(null)}
                      className="text-xs text-[#837A72] hover:text-[#1B1713] underline"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {productTypes.length === 0 ? (
                      <div className="col-span-2 text-[11px] text-[#837A72] p-2">
                        No saved ProductTypes match yet. Click <strong>Create New ProductType</strong> above to define one once and reuse it.
                      </div>
                    ) : (
                      productTypes.map((pt) => (
                        <button
                          key={pt.productTypeId}
                          type="button"
                          onClick={() => handleSelectProductType(pt)}
                          className="text-left p-2.5 rounded-lg border border-[#DDD4C8] bg-white hover:border-[#747E67] transition-colors"
                        >
                          <div className="font-semibold text-[#1B1713] truncate">{pt.name}</div>
                          <div className="text-[10px] font-mono text-[#837A72] truncate">
                            {pt.publicTypeId} · {[pt.brand, pt.model, pt.sku].filter(Boolean).join(' · ') || pt.category}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-white border border-[#DDD4C8] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block font-medium mb-1">ProductType Name *</label>
                    <input
                      type="text"
                      placeholder="e.g., Dell Latitude 5450, Organic Basmati Rice, Cement 53 Grade"
                      value={newType.name}
                      onChange={(e) => setNewType({ ...newType, name: e.target.value })}
                      className="w-full border border-[#DDD4C8] rounded p-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Brand</label>
                    <input
                      type="text"
                      placeholder="e.g., Dell, OrganicHarvest"
                      value={newType.brand}
                      onChange={(e) => setNewType({ ...newType, brand: e.target.value })}
                      className="w-full border border-[#DDD4C8] rounded p-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Model</label>
                    <input
                      type="text"
                      placeholder="e.g., Latitude 5450"
                      value={newType.model}
                      onChange={(e) => setNewType({ ...newType, model: e.target.value })}
                      className="w-full border border-[#DDD4C8] rounded p-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">SKU</label>
                    <input
                      type="text"
                      placeholder="e.g., DL-5450-16G"
                      value={newType.sku}
                      onChange={(e) => setNewType({ ...newType, sku: e.target.value })}
                      className="w-full border border-[#DDD4C8] rounded p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Default Tracking Mode</label>
                    <select
                      value={newType.defaultTrackingMode}
                      onChange={(e) =>
                        setNewType({ ...newType, defaultTrackingMode: e.target.value as TrackingMode })
                      }
                      className="w-full border border-[#DDD4C8] rounded p-2 text-xs bg-white"
                    >
                      <option value="BATCH">Batch Only (e.g. Rice, Cement, Medicines)</option>
                      <option value="INDIVIDUAL">Individual Item (e.g. Laptop, Vehicle, Device)</option>
                      <option value="HYBRID">Hybrid Batch + Tracked Units</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Category *</label>
                    <select
                      value={newType.category}
                      onChange={(e) => {
                        const cat = categories.find((c) => c.key === e.target.value);
                        setNewType({
                          ...newType,
                          category: e.target.value,
                          subcategory: cat?.subcategories[0]?.key || '',
                        });
                        setAttributeValues({});
                      }}
                      className="w-full border border-[#DDD4C8] rounded p-2 text-xs bg-white"
                    >
                      {categories.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Subcategory *</label>
                    <select
                      value={newType.subcategory}
                      onChange={(e) => setNewType({ ...newType, subcategory: e.target.value })}
                      className="w-full border border-[#DDD4C8] rounded p-2 text-xs bg-white"
                    >
                      {(newTypeCategory?.subcategories || []).map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Country of Origin</label>
                    <input
                      type="text"
                      placeholder="e.g., India, Taiwan"
                      value={newType.countryOfOrigin}
                      onChange={(e) => setNewType({ ...newType, countryOfOrigin: e.target.value })}
                      className="w-full border border-[#DDD4C8] rounded p-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Description</label>
                    <input
                      type="text"
                      placeholder="Reusable catalogue description"
                      value={newType.description}
                      onChange={(e) => setNewType({ ...newType, description: e.target.value })}
                      className="w-full border border-[#DDD4C8] rounded p-2 text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={creatingType}
                    onClick={() => void handleCreateProductType()}
                    className="px-3.5 py-1.5 rounded bg-[#3E2B22] text-white text-xs font-semibold hover:bg-[#1B1713] disabled:opacity-50"
                  >
                    {creatingType ? 'Saving to Catalogue...' : 'Save ProductType to Catalogue'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* STEP 2: Tracking Mode Selection */}
          <div className="space-y-3">
            <h4 className="font-semibold text-[#1B1713] text-xs uppercase tracking-wide">
              2. Physical Registration Mode
            </h4>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { mode: 'BATCH' as TrackingMode, label: 'Batch Only', icon: Package, desc: 'Bulk lot (e.g., Rice, Medicine)' },
                  { mode: 'INDIVIDUAL' as TrackingMode, label: 'Individual Item', icon: Tag, desc: 'Single serialized item' },
                  { mode: 'HYBRID' as TrackingMode, label: 'Hybrid Batch + Units', icon: Layers, desc: 'Batch with tracked serials' },
                ] as const
              ).map(({ mode, label, icon: Icon, desc }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTrackingMode(mode)}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    trackingMode === mode
                      ? 'border-[#747E67] bg-[#F6F2EA] text-[#1B1713]'
                      : 'border-[#DDD4C8] bg-white text-[#837A72] hover:border-[#3E2B22]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold text-xs">
                    <Icon className="w-3.5 h-3.5 text-[#747E67]" />
                    {label}
                  </div>
                  <div className="text-[10px] mt-0.5">{desc}</div>
                </button>
              ))}
            </div>

            {/* Physical Identifiers & Quantities */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {trackingMode !== 'INDIVIDUAL' && (
                <>
                  <div>
                    <label className="block font-medium mb-1">Batch Number *</label>
                    <input
                      type="text"
                      required
                      value={regForm.batchNumber}
                      onChange={(e) => setRegForm({ ...regForm, batchNumber: e.target.value })}
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Batch Quantity *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={regForm.quantity}
                      onChange={(e) => setRegForm({ ...regForm, quantity: e.target.value })}
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Unit *</label>
                    <select
                      value={regForm.unit}
                      onChange={(e) => setRegForm({ ...regForm, unit: e.target.value })}
                      className="w-full border border-[#DDD4C8] rounded-lg p-2 text-xs bg-white"
                    >
                      <option value="units">units</option>
                      <option value="kg">kg</option>
                      <option value="ton">ton</option>
                      <option value="boxes">boxes</option>
                      <option value="cartons">cartons</option>
                      <option value="packs">packs</option>
                      <option value="bottles">bottles</option>
                      <option value="pieces">pieces</option>
                    </select>
                  </div>
                </>
              )}

              {trackingMode === 'INDIVIDUAL' && (
                <>
                  <div>
                    <label className="block font-medium mb-1">Serial Number *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., SN-DL5450-001"
                      value={regForm.serialNumber}
                      onChange={(e) => setRegForm({ ...regForm, serialNumber: e.target.value })}
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">IMEI / Secondary ID (Optional)</label>
                    <input
                      type="text"
                      placeholder="IMEI or asset tag"
                      value={regForm.imei}
                      onChange={(e) => setRegForm({ ...regForm, imei: e.target.value })}
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Warranty (Months)</label>
                    <input
                      type="number"
                      min="0"
                      value={regForm.warrantyMonths}
                      onChange={(e) => setRegForm({ ...regForm, warrantyMonths: e.target.value })}
                      className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs font-mono"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-medium mb-1">Manufacturer Base Price *</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={regForm.basePrice}
                  onChange={(e) => setRegForm({ ...regForm, basePrice: e.target.value })}
                  className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs font-mono"
                />
              </div>
              {policy.supportsManufacturingDate && (
                <div>
                  <label className="block font-medium mb-1">Manufacturing Date</label>
                  <input
                    type="date"
                    value={regForm.manufacturingDate}
                    onChange={(e) => setRegForm({ ...regForm, manufacturingDate: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs"
                  />
                </div>
              )}
              {policy.supportsExpiry && trackingMode !== 'INDIVIDUAL' && (
                <div>
                  <label className="block font-medium mb-1">
                    Expiry Date {policy.requireExpiry ? '*' : '(Optional)'}
                  </label>
                  <input
                    type="date"
                    required={policy.requireExpiry}
                    value={regForm.expiryDate}
                    onChange={(e) => setRegForm({ ...regForm, expiryDate: e.target.value })}
                    className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs"
                  />
                </div>
              )}
            </div>

            {trackingMode === 'HYBRID' && (
              <div className="p-3 rounded-lg border border-[#DDD4C8] bg-[#F6F2EA]/50 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-[#1B1713]">
                    Individual Unit Serial Numbers (one per line or comma-separated) *
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoGenerateSerials}
                    className="px-2.5 py-1 rounded bg-[#EADDD0] hover:bg-[#DDD4C8] text-[#3E2B22] text-[11px] font-medium"
                  >
                    Auto-generate {regForm.quantity} serials
                  </button>
                </div>
                <textarea
                  rows={3}
                  placeholder="ITEM-SN-001&#10;ITEM-SN-002&#10;ITEM-SN-003"
                  value={regForm.bulkSerialsText}
                  onChange={(e) => setRegForm({ ...regForm, bulkSerialsText: e.target.value })}
                  className="w-full border border-[#DDD4C8] bg-white rounded-lg p-2 text-xs font-mono"
                />
              </div>
            )}
          </div>

          {/* STEP 3: Category & ProductType Attributes */}
          {applicableAttributes.length > 0 && (
            <div className="pt-3 border-t border-[#EADDD0] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#747E67]" />
                  <h4 className="font-semibold text-[#1B1713] text-xs uppercase tracking-wide">
                    3. {currentCategory?.name} Attributes
                  </h4>
                </div>
                {selectedProductType && (
                  <div className="flex items-center gap-3 text-[11px]">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="radio"
                        checked={!updateDefaultsOnSave}
                        onChange={() => setUpdateDefaultsOnSave(false)}
                      />
                      This registration only
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="radio"
                        checked={updateDefaultsOnSave}
                        onChange={() => setUpdateDefaultsOnSave(true)}
                      />
                      Update ProductType defaults
                    </label>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {applicableAttributes.map((attr) => {
                  const val = attributeValues[attr.key];
                  return (
                    <div key={attr.key}>
                      <label className="block text-[#1B1713] font-medium mb-1">
                        {attr.name} {attr.required ? '*' : ''}
                        {attr.unit && !attr.allowedUnits && (
                          <span className="text-[#837A72] font-normal"> ({attr.unit})</span>
                        )}
                      </label>
                      {attr.dataType === 'BOOLEAN' ? (
                        <label className="flex items-center gap-2 p-2 border border-[#DDD4C8] rounded-lg bg-[#F6F2EA]/40 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) =>
                              setAttributeValues((prev) => ({ ...prev, [attr.key]: e.target.checked }))
                            }
                          />
                          <span className="text-xs text-[#3E2B22]">{attr.description}</span>
                        </label>
                      ) : attr.dataType === 'SELECT' && attr.allowedValues ? (
                        <select
                          required={attr.required}
                          value={typeof val === 'string' ? val : ''}
                          onChange={(e) =>
                            setAttributeValues((prev) => ({ ...prev, [attr.key]: e.target.value }))
                          }
                          className="w-full border border-[#DDD4C8] rounded-lg p-2 text-xs bg-white"
                        >
                          <option value="">Select {attr.name}...</option>
                          {attr.allowedValues.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="flex gap-1.5">
                          <input
                            type={attr.dataType === 'NUMBER' ? 'number' : attr.dataType === 'DATE' ? 'date' : 'text'}
                            step={attr.dataType === 'NUMBER' ? 'any' : undefined}
                            placeholder={attr.placeholder || attr.description}
                            value={typeof val === 'string' ? val : ''}
                            onChange={(e) =>
                              setAttributeValues((prev) => ({ ...prev, [attr.key]: e.target.value }))
                            }
                            className="flex-1 border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs"
                          />
                          {attr.allowedUnits && (
                            <select
                              value={attributeUnits[attr.key] || attr.unit || attr.allowedUnits[0]}
                              onChange={(e) =>
                                setAttributeUnits((prev) => ({ ...prev, [attr.key]: e.target.value }))
                              }
                              className="w-20 border border-[#DDD4C8] rounded-lg p-2 text-xs bg-white"
                            >
                              {attr.allowedUnits.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: Add New Property */}
          <div className="pt-3 border-t border-[#EADDD0] space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-[#1B1713] text-xs uppercase tracking-wide">
                4. Custom Properties
              </h4>
              <button
                type="button"
                onClick={() => {
                  setPropError(null);
                  setShowAddPropForm((v) => !v);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold border border-[#747E67] text-[#747E67] hover:bg-[#F6F2EA]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add New Property
              </button>
            </div>

            {showAddPropForm && (
              <div className="p-3 rounded-lg border border-[#DDD4C8] bg-[#F6F2EA]/60 space-y-2">
                {propError && <div className="text-[11px] text-red-700 font-medium">{propError}</div>}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    placeholder="Property Name *"
                    value={newProp.name}
                    onChange={(e) => setNewProp({ ...newProp, name: e.target.value })}
                    className="sm:col-span-2 border border-[#DDD4C8] bg-white rounded p-1.5 text-xs"
                  />
                  <select
                    value={newProp.dataType}
                    onChange={(e) =>
                      setNewProp({
                        ...newProp,
                        dataType: e.target.value as AttributeDataType,
                        value: e.target.value === 'BOOLEAN' ? 'true' : '',
                      })
                    }
                    className="border border-[#DDD4C8] bg-white rounded p-1.5 text-xs"
                  >
                    <option value="TEXT">Text</option>
                    <option value="NUMBER">Number</option>
                    <option value="BOOLEAN">Boolean</option>
                    <option value="DATE">Date</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Unit"
                    value={newProp.unit}
                    onChange={(e) => setNewProp({ ...newProp, unit: e.target.value })}
                    className="border border-[#DDD4C8] bg-white rounded p-1.5 text-xs"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type={newProp.dataType === 'NUMBER' ? 'number' : newProp.dataType === 'DATE' ? 'date' : 'text'}
                    step="any"
                    placeholder="Value *"
                    value={newProp.value}
                    onChange={(e) => setNewProp({ ...newProp, value: e.target.value })}
                    className="border border-[#DDD4C8] bg-white rounded p-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Description (optional)"
                    value={newProp.description}
                    onChange={(e) => setNewProp({ ...newProp, description: e.target.value })}
                    className="border border-[#DDD4C8] bg-white rounded p-1.5 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleAddCustomProperty}
                    className="px-3 py-1 rounded bg-[#747E67] text-white text-xs font-semibold hover:bg-[#5E6752]"
                  >
                    Add Property
                  </button>
                </div>
              </div>
            )}

            {customProperties.map((cp) => (
              <div
                key={cp.key}
                className="flex items-center justify-between px-3 py-2 rounded-lg border border-[#DDD4C8] bg-white"
              >
                <div>
                  <span className="font-semibold text-[#1B1713]">{cp.name}</span>{' '}
                  <span className="font-mono text-[11px] text-[#3E2B22]">
                    {String(cp.value)} {cp.unit || ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCustomProperties((p) => p.filter((x) => x.key !== cp.key))}
                  className="text-[#837A72] hover:text-red-600 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* STEP 5: Reusable Manufacturing Conditions (1-hour preset) */}
          {trackingMode !== 'INDIVIDUAL' && (
            <div className="pt-3 border-t border-[#EADDD0] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold text-[#1B1713] text-xs uppercase tracking-wide flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#747E67]" />
                  5. Reusable Manufacturing Conditions
                </h4>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={savingPreset}
                    onClick={() => void handleSaveConditionsForReuse()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border border-[#DDD4C8] bg-[#F6F2EA] hover:bg-[#EADDD0]"
                  >
                    <Save className="w-3.5 h-3.5 text-[#747E67]" />
                    {savingPreset ? 'Saving...' : 'Save Conditions for Reuse'}
                  </button>
                  <button
                    type="button"
                    disabled={!savedPresetConditions || presetRemainingSec <= 0}
                    onClick={handleFillWithSavedConditions}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#3E2B22] text-white hover:bg-[#1B1713] disabled:opacity-40"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Fill with Saved Conditions
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F6F2EA] border border-[#EADDD0] text-[11px]">
                {savedPresetConditions && presetRemainingSec > 0 ? (
                  <span className="inline-flex items-center gap-1.5 text-[#3E2B22] font-medium">
                    <Clock className="w-3.5 h-3.5 text-[#747E67]" />
                    Active preset · <strong className="font-mono">{formatCountdown(presetRemainingSec)}</strong> remaining
                  </span>
                ) : (
                  <span className="text-[#837A72]">
                    Save compatible conditions to reuse them for 1 hour.
                  </span>
                )}
                {presetStatusMsg && <span className="text-[#747E67] font-medium">{presetStatusMsg}</span>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {applicableConditions.map((field) => {
                  const val = conditions[field.key];
                  return (
                    <div key={field.key}>
                      <label className="block font-medium mb-1">{field.name}</label>
                      {field.dataType === 'BOOLEAN' ? (
                        <label className="flex items-center gap-2 p-2 border border-[#DDD4C8] rounded-lg bg-[#F6F2EA]/40">
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) =>
                              setConditions((prev) => ({ ...prev, [field.key]: e.target.checked }))
                            }
                          />
                          <span className="text-xs">{field.description}</span>
                        </label>
                      ) : (
                        <input
                          type="text"
                          placeholder={field.placeholder || field.description}
                          value={typeof val === 'string' ? val : ''}
                          onChange={(e) =>
                            setConditions((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="w-full border border-[#DDD4C8] bg-[#F6F2EA]/40 rounded-lg p-2 text-xs"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#EADDD0] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="py-2 px-3 text-xs text-[#837A72] hover:bg-[#F6F2EA] rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="py-2 px-4 text-xs font-semibold text-white bg-[#747E67] hover:bg-[#5E6752] rounded-lg disabled:opacity-50"
            >
              {isSubmitting ? 'Registering...' : 'Register & Generate QR Identity'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
