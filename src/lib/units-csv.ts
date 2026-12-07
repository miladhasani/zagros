const DELIMITER = ";";

export type UnitCsvRecord = {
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
  ownerPhones: string[];
  tenantPhones: string[];
};

export type ParsedUnitRow = {
  line: number;
  number: string;
  floor: string;
  areaM2: string;
  parkingCount: string;
  storageCount: string;
  electricityBillId: string;
  gasBillId: string;
  waterBillId: string;
  phoneLines: string;
  propertyId: string;
  postalCode: string;
  residentCount: string;
  notes: string;
  owners: string;
  tenants: string;
  ownerNames: string;
  ownerLastNames: string;
  ownerNationalIds: string;
  tenantNames: string;
  tenantLastNames: string;
  tenantNationalIds: string;
};

const COLUMNS: { key: keyof ParsedUnitRow; header: string; aliases: string[] }[] = [
  { key: "number", header: "شماره واحد", aliases: [] },
  { key: "floor", header: "طبقه", aliases: [] },
  { key: "areaM2", header: "متراژ", aliases: [] },
  { key: "parkingCount", header: "پارکینگ", aliases: ["تعداد پارکینگ"] },
  { key: "storageCount", header: "انباری", aliases: ["تعداد انباری"] },
  { key: "electricityBillId", header: "شناسه برق", aliases: ["شناسه قبض برق"] },
  { key: "gasBillId", header: "شناسه گاز", aliases: ["شناسه قبض گاز"] },
  { key: "waterBillId", header: "شناسه آب", aliases: ["شناسه قبض آب"] },
  { key: "phoneLines", header: "خطوط تلفن", aliases: ["تلفن"] },
  { key: "propertyId", header: "شناسه ملک", aliases: ["شماره شناسایی ملک"] },
  { key: "postalCode", header: "کد پستی", aliases: ["کد پستی ملک"] },
  { key: "residentCount", header: "نفرات ساکن", aliases: ["تعداد نفرات ساکن"] },
  { key: "notes", header: "یادداشت", aliases: [] },
  { key: "owners", header: "مالک", aliases: ["مالک‌ها", "مالک ها"] },
  { key: "tenants", header: "مستاجر", aliases: ["مستأجر", "مستاجرها"] },
];

const OPTIONAL_COLUMNS: { key: keyof ParsedUnitRow; header: string; aliases: string[] }[] = [
  { key: "ownerNames", header: "نام مالک", aliases: [] },
  { key: "ownerLastNames", header: "نام خانوادگی مالک", aliases: [] },
  { key: "ownerNationalIds", header: "کد ملی مالک", aliases: [] },
  { key: "tenantNames", header: "نام مستاجر", aliases: ["نام مستأجر"] },
  { key: "tenantLastNames", header: "نام خانوادگی مستاجر", aliases: ["نام خانوادگی مستأجر"] },
  { key: "tenantNationalIds", header: "کد ملی مستاجر", aliases: ["کد ملی مستأجر"] },
];

function headerToken(value: string) {
  return value.replace(/^\uFEFF/, "").replace(/\u200c/g, "").replace(/\s+/g, "").trim();
}

const HEADER_KEYS = new Map<string, keyof ParsedUnitRow>();
for (const column of [...COLUMNS, ...OPTIONAL_COLUMNS]) {
  HEADER_KEYS.set(headerToken(column.header), column.key);
  for (const alias of column.aliases) HEADER_KEYS.set(headerToken(alias), column.key);
}

export function splitList(value: string) {
  return value
    .split(/[|،,;/]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function joinList(values: string[]) {
  return values.filter(Boolean).join("|");
}

function excelSafe(value: string) {
  if (/^[=+@]/.test(value) || (/^-/.test(value) && !/^-?\d+(\.\d+)?$/.test(value))) {
    return `\t${value}`;
  }
  return value;
}

function escapeCell(value: string) {
  const safe = excelSafe(value);
  if (/["\n\r\t]/.test(safe) || safe.includes(DELIMITER)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function cell(value: string | number | null | undefined) {
  if (value == null) return "";
  return String(value);
}

export function unitsToCsv(units: UnitCsvRecord[]) {
  const header = COLUMNS.map((column) => column.header).join(DELIMITER);
  const lines = units.map((unit) => {
    const values: Record<keyof ParsedUnitRow, string> = {
      line: "",
      number: unit.number,
      floor: cell(unit.floor),
      areaM2: cell(unit.areaM2),
      parkingCount: cell(unit.parkingCount),
      storageCount: cell(unit.storageCount),
      electricityBillId: cell(unit.electricityBillId),
      gasBillId: cell(unit.gasBillId),
      waterBillId: cell(unit.waterBillId),
      phoneLines: joinList(unit.phoneLines),
      propertyId: cell(unit.propertyId),
      postalCode: cell(unit.postalCode),
      residentCount: cell(unit.residentCount),
      notes: cell(unit.notes),
      owners: joinList(unit.ownerPhones),
      tenants: joinList(unit.tenantPhones),
      ownerNames: "",
      ownerLastNames: "",
      ownerNationalIds: "",
      tenantNames: "",
      tenantLastNames: "",
      tenantNationalIds: "",
    };
    return COLUMNS.map((column) => escapeCell(values[column.key])).join(DELIMITER);
  });
  return `\uFEFF${[header, ...lines].join("\r\n")}\r\n`;
}

function detectDelimiter(line: string) {
  const scores = [";", ",", "\t"].map((delimiter) => ({
    delimiter,
    count: countDelimiter(line, delimiter),
  }));
  scores.sort((a, b) => b.count - a.count);
  return scores[0].count > 0 ? scores[0].delimiter : DELIMITER;
}

function countDelimiter(line: string, delimiter: string) {
  let count = 0;
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        index += 1;
        continue;
      }
      quoted = !quoted;
      continue;
    }
    if (!quoted && char === delimiter) count += 1;
  }
  return count;
}

function parseGrid(text: string, delimiter: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cellValue = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cellValue += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cellValue += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === delimiter) {
      row.push(cellValue);
      cellValue = "";
      continue;
    }
    if (char === "\n") {
      row.push(cellValue);
      rows.push(row);
      row = [];
      cellValue = "";
      continue;
    }
    cellValue += char;
  }

  if (cellValue.length || row.length) {
    row.push(cellValue);
    rows.push(row);
  }
  return rows;
}

export function parseUnitsCsv(text: string): { rows: ParsedUnitRow[] } | { error: string } {
  const source = text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/^sep=.\n/i, "");
  if (!source.trim()) return { error: "فایل خالی است" };

  const firstLine = source.split("\n")[0] ?? "";
  const grid = parseGrid(source, detectDelimiter(firstLine));
  const header = grid[0]?.map((value) => value.replace(/^\uFEFF/, "").trim()) ?? [];
  const columns = new Map<keyof ParsedUnitRow, number>();
  const seen = new Set<keyof ParsedUnitRow>();

  header.forEach((label, index) => {
    const key = HEADER_KEYS.get(headerToken(label));
    if (!key || key === "line") return;
    if (seen.has(key)) return;
    seen.add(key);
    columns.set(key, index);
  });

  const missing = COLUMNS.filter((column) => !columns.has(column.key)).map((column) => column.header);
  if (missing.length) {
    return {
      error: `این ستون‌ها در فایل نیست: ${missing.join("، ")}. فایل را از خروجی همین صفحه و با رمزگذاری UTF-8 ذخیره کنید.`,
    };
  }

  const rows: ParsedUnitRow[] = [];
  grid.slice(1).forEach((cells, index) => {
    if (!cells.some((value) => value.trim())) return;
    const read = (key: keyof ParsedUnitRow) => (cells[columns.get(key) ?? -1] ?? "").trim();
    rows.push({
      line: index + 2,
      number: read("number"),
      floor: read("floor"),
      areaM2: read("areaM2"),
      parkingCount: read("parkingCount"),
      storageCount: read("storageCount"),
      electricityBillId: read("electricityBillId"),
      gasBillId: read("gasBillId"),
      waterBillId: read("waterBillId"),
      phoneLines: read("phoneLines"),
      propertyId: read("propertyId"),
      postalCode: read("postalCode"),
      residentCount: read("residentCount"),
      notes: read("notes"),
      owners: read("owners"),
      tenants: read("tenants"),
      ownerNames: read("ownerNames"),
      ownerLastNames: read("ownerLastNames"),
      ownerNationalIds: read("ownerNationalIds"),
      tenantNames: read("tenantNames"),
      tenantLastNames: read("tenantLastNames"),
      tenantNationalIds: read("tenantNationalIds"),
    });
  });

  if (!rows.length) return { error: "ردیفی برای ورود نیست" };
  return { rows };
}
