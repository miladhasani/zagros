import { normalizeLandline, toLatinDigits } from "@/lib/phone";

export type NormalizedUnit = {
  number: string;
  floor: number | null;
  areaM2: string | null;
  parkingCount: number;
  storageCount: number;
  electricityBillId: string | null;
  gasBillId: string | null;
  waterBillId: string | null;
  phoneLines: string[];
  propertyId: string | null;
  postalCode: string | null;
  residentCount: number;
  notes: string | null;
};

export type UnitInput = {
  number: string;
  floor?: string;
  areaM2?: string;
  parkingCount?: string;
  storageCount?: string;
  electricityBillId?: string;
  gasBillId?: string;
  waterBillId?: string;
  propertyId?: string;
  postalCode?: string;
  residentCount?: string;
  notes?: string;
  phoneLines: string[];
};

function latinNumeric(value: string) {
  return toLatinDigits(value).trim().replace(/[^\d.-]/g, "");
}

function emptyLatin(value: string | undefined) {
  const trimmed = toLatinDigits(value ?? "").trim();
  return trimmed.length ? trimmed : null;
}

function emptyText(value: string | undefined) {
  const trimmed = (value ?? "").trim();
  return trimmed.length ? trimmed : null;
}

function parseFloor(raw: string | undefined): { value: number | null } | { error: string } {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { value: null };
  const numeric = latinNumeric(trimmed);
  if (!/^-?\d+$/.test(numeric)) return { error: "طبقه نامعتبر است" };
  return { value: Number(numeric) };
}

function parseArea(raw: string | undefined): { value: string | null } | { error: string } {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { value: null };
  const numeric = latinNumeric(trimmed);
  if (!/^\d+(\.\d+)?$/.test(numeric)) return { error: "متراژ نامعتبر است" };
  return { value: numeric };
}

function parseCount(raw: string | undefined, label: string): { value: number } | { error: string } {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { value: 0 };
  const numeric = latinNumeric(trimmed);
  if (!/^-?\d+$/.test(numeric)) return { error: `${label} نامعتبر است` };
  return { value: Number(numeric) };
}

function parseResident(raw: string | undefined): { value: number } | { error: string } {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { value: 0 };
  const numeric = latinNumeric(trimmed);
  const value = Number(numeric);
  if (!/^\d+$/.test(numeric) || value < 0 || value > 10) {
    return { error: "تعداد نفرات ساکن باید بین ۰ تا ۱۰ باشد" };
  }
  return { value };
}

function parsePostal(raw: string | undefined): { value: string | null } | { error: string } {
  const digits = toLatinDigits(raw ?? "").replace(/\D/g, "");
  if (!digits) return { value: null };
  if (!/^\d{10}$/.test(digits)) return { error: "کد پستی باید ۱۰ رقم باشد" };
  return { value: digits };
}

function parsePhoneLines(values: string[]): { value: string[] } | { error: string } {
  const lines: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    const line = normalizeLandline(trimmed);
    if (!line) return { error: "شماره تلفن ثابت باید ۸ رقم باشد، بدون کد شهر" };
    lines.push(line);
  }
  return { value: [...new Set(lines)] };
}

export function normalizeUnitInput(input: UnitInput): { data: NormalizedUnit } | { error: string } {
  const number = toLatinDigits(input.number).trim();
  if (!number) return { error: "شماره واحد الزامی است" };

  const floor = parseFloor(input.floor);
  if ("error" in floor) return floor;
  const areaM2 = parseArea(input.areaM2);
  if ("error" in areaM2) return areaM2;
  const parkingCount = parseCount(input.parkingCount, "تعداد پارکینگ");
  if ("error" in parkingCount) return parkingCount;
  const storageCount = parseCount(input.storageCount, "تعداد انباری");
  if ("error" in storageCount) return storageCount;
  const residentCount = parseResident(input.residentCount);
  if ("error" in residentCount) return residentCount;
  const postalCode = parsePostal(input.postalCode);
  if ("error" in postalCode) return postalCode;
  const phoneLines = parsePhoneLines(input.phoneLines);
  if ("error" in phoneLines) return phoneLines;

  return {
    data: {
      number,
      floor: floor.value,
      areaM2: areaM2.value,
      parkingCount: parkingCount.value,
      storageCount: storageCount.value,
      electricityBillId: emptyLatin(input.electricityBillId),
      gasBillId: emptyLatin(input.gasBillId),
      waterBillId: emptyLatin(input.waterBillId),
      phoneLines: phoneLines.value,
      propertyId: emptyLatin(input.propertyId),
      postalCode: postalCode.value,
      residentCount: residentCount.value,
      notes: emptyText(input.notes),
    },
  };
}
