import crypto from "crypto";
import {
  AttributeDataType,
  AttributeDefinition,
  CategoryDefinition,
  findCategoryByKeyOrName,
  findSubcategory,
} from "../config/categoryCatalog";

export interface CustomPropertyInput {
  key?: string;
  name: string;
  dataType: AttributeDataType;
  value: unknown;
  unit?: string;
  description?: string;
  submitForPromotion?: boolean;
}

export interface NormalizedCustomProperty {
  key: string;
  name: string;
  dataType: AttributeDataType;
  value: string | number | boolean;
  unit: string | null;
  description: string | null;
  promotionStatus: "NONE" | "PENDING_REVIEW";
}

export type AttributeEntry = {
  value: string | number | boolean;
  dataType: AttributeDataType;
  unit?: string;
};

const VALID_DATA_TYPES: AttributeDataType[] = ["TEXT", "NUMBER", "BOOLEAN", "DATE", "SELECT"];

const FORBIDDEN_CONDITION_KEYS = new Set([
  "productid",
  "publicproductid",
  "name",
  "sku",
  "serialnumber",
  "batchnumber",
  "manufacturingdate",
  "expirydate",
  "quantity",
  "quantityoriginal",
  "baseprice",
]);

export function slugifyPropertyKey(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function generatePublicProductId(): string {
  const year = new Date().getUTCFullYear();
  const token = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `TC-${year}-${token}`;
}

export function generatePublicTypeId(): string {
  const year = new Date().getUTCFullYear();
  const token = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `PT-${year}-${token}`;
}

export function generatePublicBatchId(): string {
  const year = new Date().getUTCFullYear();
  const token = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `BAT-${year}-${token}`;
}

export function generatePublicUnitId(): string {
  const year = new Date().getUTCFullYear();
  const token = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `ITEM-${year}-${token}`;
}

export function buildEntityRedirectUrl(
  entityType: "PRODUCT" | "PRODUCT_TYPE" | "BATCH" | "UNIT",
  id: string
): string {
  const base = (process.env.QR_BASE_URL || "https://tracechain.app").replace(/\/$/, "");
  switch (entityType) {
    case "PRODUCT_TYPE":
      return `${base}/catalog/${id}`;
    case "BATCH":
      return `${base}/batch/${id}`;
    case "UNIT":
      return `${base}/unit/${id}`;
    case "PRODUCT":
    default:
      return `${base}/batch/${id}`;
  }
}

function coerceAndValidateValue(
  rawValue: unknown,
  dataType: AttributeDataType,
  label: string,
  options?: { min?: number; max?: number; allowedValues?: string[] }
): { ok: true; value: string | number | boolean } | { ok: false; error: string } {
  if (rawValue === undefined || rawValue === null || rawValue === "") {
    return { ok: false, error: `${label} cannot be empty` };
  }

  switch (dataType) {
    case "NUMBER": {
      const num = typeof rawValue === "number" ? rawValue : Number(rawValue);
      if (!Number.isFinite(num)) {
        return { ok: false, error: `${label} must be a valid number` };
      }
      if (options?.min !== undefined && num < options.min) {
        return { ok: false, error: `${label} must be at least ${options.min}` };
      }
      if (options?.max !== undefined && num > options.max) {
        return { ok: false, error: `${label} must be at most ${options.max}` };
      }
      return { ok: true, value: num };
    }
    case "BOOLEAN": {
      if (typeof rawValue === "boolean") return { ok: true, value: rawValue };
      if (rawValue === "true" || rawValue === "1") return { ok: true, value: true };
      if (rawValue === "false" || rawValue === "0") return { ok: true, value: false };
      return { ok: false, error: `${label} must be a boolean` };
    }
    case "DATE": {
      const str = String(rawValue).trim();
      const parsed = new Date(str);
      if (Number.isNaN(parsed.getTime())) {
        return { ok: false, error: `${label} must be a valid date` };
      }
      return { ok: true, value: str };
    }
    case "SELECT": {
      const str = String(rawValue).trim();
      if (options?.allowedValues && !options.allowedValues.includes(str)) {
        return {
          ok: false,
          error: `${label} must be one of: ${options.allowedValues.join(", ")}`,
        };
      }
      return { ok: true, value: str };
    }
    case "TEXT":
    default: {
      const str = String(rawValue).trim();
      if (!str) return { ok: false, error: `${label} cannot be blank` };
      return { ok: true, value: str };
    }
  }
}

export function validateCategoryAttributes(
  categoryDef: CategoryDefinition | undefined,
  subcategoryKey: string | undefined,
  rawAttributes: unknown
): { ok: true; attributes: Record<string, AttributeEntry> } | { ok: false; error: string } {
  if (!rawAttributes || typeof rawAttributes !== "object" || Array.isArray(rawAttributes)) {
    // Check if any required attributes exist for this category/subcategory
    if (categoryDef) {
      const missingRequired = getApplicableAttributes(categoryDef, subcategoryKey).filter(
        (attr) => attr.required
      );
      if (missingRequired.length > 0) {
        return {
          ok: false,
          error: `Missing required attribute(s): ${missingRequired.map((a) => a.name).join(", ")}`,
        };
      }
    }
    return { ok: true, attributes: {} };
  }

  const inputMap = rawAttributes as Record<string, unknown>;
  const result: Record<string, AttributeEntry> = {};

  if (!categoryDef) {
    for (const [k, v] of Object.entries(inputMap)) {
      if (v === undefined || v === null || v === "") continue;
      if (typeof v === "object" && v !== null && "value" in v) {
        const entry = v as { value: unknown; dataType?: AttributeDataType; unit?: string };
        if (entry.value === undefined || entry.value === null || entry.value === "") continue;
        const dt = entry.dataType && VALID_DATA_TYPES.includes(entry.dataType) ? entry.dataType : "TEXT";
        const check = coerceAndValidateValue(entry.value, dt, k);
        if (!check.ok) return check;
        result[k] = { value: check.value, dataType: dt, ...(entry.unit ? { unit: String(entry.unit) } : {}) };
      } else {
        result[k] = { value: String(v), dataType: "TEXT" };
      }
    }
    return { ok: true, attributes: result };
  }

  const applicable = getApplicableAttributes(categoryDef, subcategoryKey);
  const attrByKey = new Map(applicable.map((a) => [a.key, a]));

  for (const attr of applicable) {
    const rawEntry = inputMap[attr.key];
    const hasObjectWrapper =
      typeof rawEntry === "object" && rawEntry !== null && "value" in (rawEntry as Record<string, unknown>);
    const rawVal = hasObjectWrapper ? (rawEntry as { value: unknown }).value : rawEntry;
    const rawUnit = hasObjectWrapper ? (rawEntry as { unit?: string }).unit : attr.unit;

    const isEmpty = rawVal === undefined || rawVal === null || rawVal === "";
    if (isEmpty) {
      if (attr.required) {
        return { ok: false, error: `Attribute "${attr.name}" is required for ${categoryDef.name}` };
      }
      continue;
    }

    const validated = coerceAndValidateValue(rawVal, attr.dataType, attr.name, {
      min: attr.min,
      max: attr.max,
      allowedValues: attr.allowedValues,
    });
    if (!validated.ok) return validated;

    const finalUnit = rawUnit || attr.unit;
    if (finalUnit && attr.allowedUnits && !attr.allowedUnits.includes(finalUnit)) {
      return {
        ok: false,
        error: `Unit "${finalUnit}" is not allowed for ${attr.name}. Allowed: ${attr.allowedUnits.join(", ")}`,
      };
    }

    result[attr.key] = {
      value: validated.value,
      dataType: attr.dataType,
      ...(finalUnit ? { unit: finalUnit } : {}),
    };
  }

  // Reject unknown keys in standard attributes so custom properties stay separate
  for (const key of Object.keys(inputMap)) {
    if (!attrByKey.has(key) && inputMap[key] !== undefined && inputMap[key] !== null && inputMap[key] !== "") {
      return {
        ok: false,
        error: `Unknown standard attribute "${key}". Use customProperties to add custom fields.`,
      };
    }
  }

  return { ok: true, attributes: result };
}

export function getApplicableAttributes(
  categoryDef: CategoryDefinition,
  subcategoryKey?: string
): AttributeDefinition[] {
  const sub = findSubcategory(categoryDef, subcategoryKey);
  const subKey = sub?.key;
  return categoryDef.attributes.filter(
    (attr) => !attr.subcategoryKeys || (subKey && attr.subcategoryKeys.includes(subKey))
  );
}

export function validateCustomProperties(
  rawProps: unknown
): { ok: true; properties: NormalizedCustomProperty[] } | { ok: false; error: string } {
  if (rawProps === undefined || rawProps === null) {
    return { ok: true, properties: [] };
  }
  if (!Array.isArray(rawProps)) {
    return { ok: false, error: "customProperties must be an array" };
  }

  const seenKeys = new Set<string>();
  const normalized: NormalizedCustomProperty[] = [];

  for (const item of rawProps) {
    if (!item || typeof item !== "object") {
      return { ok: false, error: "Each custom property must be an object" };
    }
    const prop = item as CustomPropertyInput;
    const name = typeof prop.name === "string" ? prop.name.trim() : "";
    if (!name) {
      return { ok: false, error: "Custom property name is required" };
    }

    const key = slugifyPropertyKey(prop.key && typeof prop.key === "string" ? prop.key : name);
    if (!key) {
      return { ok: false, error: `Invalid custom property key for "${name}"` };
    }
    if (seenKeys.has(key)) {
      return { ok: false, error: `Duplicate custom property key "${key}" within the same product` };
    }
    seenKeys.add(key);

    if (!VALID_DATA_TYPES.includes(prop.dataType)) {
      return {
        ok: false,
        error: `Invalid dataType "${prop.dataType}" for custom property "${name}". Allowed: ${VALID_DATA_TYPES.join(", ")}`,
      };
    }

    const valCheck = coerceAndValidateValue(prop.value, prop.dataType, name);
    if (!valCheck.ok) return valCheck;

    normalized.push({
      key,
      name,
      dataType: prop.dataType,
      value: valCheck.value,
      unit: typeof prop.unit === "string" && prop.unit.trim() ? prop.unit.trim() : null,
      description:
        typeof prop.description === "string" && prop.description.trim()
          ? prop.description.trim()
          : null,
      promotionStatus: prop.submitForPromotion ? "PENDING_REVIEW" : "NONE",
    });
  }

  return { ok: true, properties: normalized };
}

export function sanitizeManufacturingConditions(
  categoryKey: string | undefined,
  rawConditions: unknown
): { ok: true; conditions: Record<string, string | number | boolean> } | { ok: false; error: string } {
  if (rawConditions === undefined || rawConditions === null) {
    return { ok: true, conditions: {} };
  }
  if (typeof rawConditions !== "object" || Array.isArray(rawConditions)) {
    return { ok: false, error: "manufacturingConditions must be an object" };
  }

  const categoryDef = findCategoryByKeyOrName(categoryKey);
  const allowedFieldMap = new Map(
    (categoryDef?.conditionFields || []).map((f) => [f.key, f])
  );

  const input = rawConditions as Record<string, unknown>;
  const cleaned: Record<string, string | number | boolean> = {};

  for (const [key, rawVal] of Object.entries(input)) {
    if (rawVal === undefined || rawVal === null || rawVal === "") continue;
    if (FORBIDDEN_CONDITION_KEYS.has(key.toLowerCase())) {
      return {
        ok: false,
        error: `Field "${key}" cannot be stored as a reusable manufacturing condition`,
      };
    }

    const def = allowedFieldMap.get(key);
    if (def) {
      const check = coerceAndValidateValue(rawVal, def.dataType, def.name, {
        allowedValues: def.allowedValues,
      });
      if (!check.ok) return check;
      cleaned[key] = check.value;
    } else if (!categoryDef) {
      cleaned[key] = typeof rawVal === "boolean" || typeof rawVal === "number" ? rawVal : String(rawVal).trim();
    } else {
      return {
        ok: false,
        error: `Condition field "${key}" is not compatible with category "${categoryDef.name}"`,
      };
    }
  }

  return { ok: true, conditions: cleaned };
}
