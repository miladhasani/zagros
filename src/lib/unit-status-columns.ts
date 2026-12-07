export const UNIT_STATUS_COLUMN_KEYS = [
  "number",
  "floor",
  "area",
  "ownerFirst",
  "ownerLast",
  "tenantFirst",
  "tenantLast",
  "residents",
  "parking",
  "storage",
  "amenities",
  "phones",
  "pastDueOps",
  "chargeOps",
  "payOps",
  "lastPaidOps",
  "remainingOps",
  "pastDueRes",
  "chargeRes",
  "payRes",
  "lastPaidRes",
  "remainingRes",
  "electricity",
  "gas",
  "water",
  "propertyId",
  "postalCode",
  "notes",
] as const;

export type UnitStatusColumnKey = (typeof UNIT_STATUS_COLUMN_KEYS)[number];

const COLUMN_KEYS = new Set<string>(UNIT_STATUS_COLUMN_KEYS);
const RESERVE_COLUMNS = new Set<UnitStatusColumnKey>([
  "chargeRes",
  "payRes",
  "remainingRes",
  "pastDueRes",
  "lastPaidRes",
]);

export function sanitizeUnitStatusColumns(input: unknown, canSeeReserve: boolean) {
  if (!Array.isArray(input)) return null;
  const seen = new Set<string>();
  const next: UnitStatusColumnKey[] = [];
  for (const item of input) {
    if (typeof item !== "string" || !COLUMN_KEYS.has(item) || seen.has(item)) continue;
    const key = item as UnitStatusColumnKey;
    if (!canSeeReserve && RESERVE_COLUMNS.has(key)) continue;
    seen.add(key);
    next.push(key);
  }
  if (!next.length) return null;
  if (!seen.has("number")) next.unshift("number");
  return next;
}
