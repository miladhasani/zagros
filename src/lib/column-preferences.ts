export type ColumnMeta = {
  key: string;
  header: string;
  locked?: boolean;
  defaultHidden?: boolean;
};

export const PAGE_SIZES = [10, 20, 50, 100, 1000] as const;

export type PageSize = (typeof PAGE_SIZES)[number];

const TABLE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const COLUMN_KEY = /^[A-Za-z0-9_-]{1,64}$/;

export function isTableId(value: string) {
  return TABLE_ID.test(value);
}

export function isPageSize(value: number): value is PageSize {
  return (PAGE_SIZES as readonly number[]).includes(value);
}

export function pageSizeMapFromPreferences(preferences: unknown) {
  const map: Record<string, PageSize> = {};
  if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) return map;
  const source = (preferences as Record<string, unknown>).pageSizes;
  if (!source || typeof source !== "object" || Array.isArray(source)) return map;
  for (const [id, value] of Object.entries(source)) {
    if (!isTableId(id) || typeof value !== "number" || !isPageSize(value)) continue;
    map[id] = value;
  }
  return map;
}

export function sanitizeStoredKeys(input: unknown) {
  if (!Array.isArray(input)) return null;
  const seen = new Set<string>();
  const next: string[] = [];
  for (const item of input) {
    if (typeof item !== "string" || !COLUMN_KEY.test(item) || seen.has(item)) continue;
    seen.add(item);
    next.push(item);
    if (next.length >= 40) break;
  }
  return next.length ? next : null;
}

export function columnMapFromPreferences(preferences: unknown) {
  const map: Record<string, string[]> = {};
  if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) return map;
  const record = preferences as Record<string, unknown>;
  const source = record.columns;
  if (source && typeof source === "object" && !Array.isArray(source)) {
    for (const [id, value] of Object.entries(source)) {
      if (!isTableId(id)) continue;
      const keys = sanitizeStoredKeys(value);
      if (keys) map[id] = keys;
    }
  }
  if (!map["unit-status"]) {
    const legacy = sanitizeStoredKeys(record.unitStatusColumns);
    if (legacy) map["unit-status"] = legacy;
  }
  if (map["unit-status"]) {
    map["unit-status"] = splitUnitStatusNameColumns(splitUnitStatusDebtColumns(map["unit-status"]));
  }
  return map;
}

const PAYMENT_COLUMNS = ["pastDueOps", "chargeOps", "payOps", "remainingOps", "pastDueRes", "chargeRes", "payRes", "remainingRes"];

function splitUnitStatusDebtColumns(keys: string[]) {
  let next = keys;
  if (next.includes("pastDue")) {
    next = next.filter((key) => key !== "pastDue");
    for (const key of PAYMENT_COLUMNS) {
      if (!next.includes(key)) next.push(key);
    }
  }
  if (next.includes("lastPaidAt")) {
    next = next.flatMap((key) => (key === "lastPaidAt" ? ["lastPaidOps", "lastPaidRes"] : [key]));
  }
  return next;
}

function splitUnitStatusNameColumns(keys: string[]) {
  return keys.flatMap((key) => {
    if (key === "owners") return ["ownerLast"];
    if (key === "tenants") return ["tenantLast"];
    return [key];
  });
}

export function resolveVisible(columns: ColumnMeta[], stored: string[] | undefined) {
  const allowed = new Set(columns.map((column) => column.key));
  const locked = columns.filter((column) => column.locked).map((column) => column.key);
  const defaults = columns.filter((column) => column.locked || !column.defaultHidden).map((column) => column.key);
  const picked = new Set<string>();
  if (stored) {
    for (const key of stored) {
      if (allowed.has(key)) picked.add(key);
    }
  }
  const chosen = stored && picked.size ? picked : new Set(defaults);
  for (const key of locked) chosen.add(key);
  const visible = columns.map((column) => column.key).filter((key) => chosen.has(key));
  return visible.length ? visible : defaults;
}

export function defaultVisibleKeys(columns: ColumnMeta[]) {
  return columns.filter((column) => column.locked || !column.defaultHidden).map((column) => column.key);
}
