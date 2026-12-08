"use client";

import { Button, DateSpan, Icon } from "@/components/atoms";
import { ColumnChooser, useColumnPreferences, useColumnVisibility } from "@/components/organisms/ColumnChooser";
import { GridPager, rowOnPage, useGridPage } from "@/components/organisms/GridPager";
import { ColumnSearchRow, columnNodeText, filterByColumns, useColumnFilters } from "@/components/organisms/ColumnSearch";
import { faDateTime, faDigits, faMoney } from "@/lib/format";
import { cn } from "@/lib/cn";
import { sanitizeUnitStatusColumns, type UnitStatusColumnKey } from "@/lib/unit-status-columns";
import { Fragment, useEffect, useMemo, useRef } from "react";

export type UnitStatusRow = {
  id: string;
  number: string;
  floor: number | null;
  area: string | null;
  residents: number;
  ownerFirst: string;
  ownerLast: string;
  tenantFirst: string;
  tenantLast: string;
  tenantCount: number;
  parking: number;
  storage: number;
  amenities: string;
  phones: string;
  notes: string | null;
  chargeOps: number;
  payOps: number;
  remainingOps: number;
  chargeRes: number;
  payRes: number;
  remainingRes: number;
  pastDueOps: number;
  pastDueRes: number;
  lastPaidOps: string | null;
  lastPaidRes: string | null;
  electricity: string | null;
  gas: string | null;
  water: string | null;
  propertyId: string | null;
  postalCode: string | null;
};

type ColumnKey = UnitStatusColumnKey;

type Column = {
  key: ColumnKey;
  header: string;
  numeric?: boolean;
  locked?: boolean;
  defaultVisible?: boolean;
  reserve?: boolean;
  money?: boolean;
};

const COLUMNS: Column[] = [
  { key: "number", header: "واحد", locked: true, defaultVisible: true },
  { key: "floor", header: "طبقه", defaultVisible: false },
  { key: "area", header: "متراژ", numeric: true, defaultVisible: false },
  { key: "ownerFirst", header: "نام مالک", defaultVisible: false },
  { key: "ownerLast", header: "نام خانوادگی مالک", defaultVisible: true },
  { key: "tenantFirst", header: "نام مستاجر", defaultVisible: false },
  { key: "tenantLast", header: "نام خانوادگی مستاجر", defaultVisible: true },
  { key: "residents", header: "نفرات ساکن", defaultVisible: true },
  { key: "parking", header: "پارکینگ", defaultVisible: false },
  { key: "storage", header: "انباری", defaultVisible: false },
  { key: "amenities", header: "امکانات اضافه", defaultVisible: false },
  { key: "phones", header: "تلفن", defaultVisible: false },
  { key: "pastDueOps", header: "بدهی پیشین شارژ", numeric: true, money: true, defaultVisible: true },
  { key: "chargeOps", header: "شارژ صادر شده", numeric: true, money: true, defaultVisible: true },
  { key: "payOps", header: "واریزی شارژ", numeric: true, money: true, defaultVisible: true },
  { key: "lastPaidOps", header: "آخرین واریز شارژ", defaultVisible: true },
  { key: "remainingOps", header: "مانده شارژ", numeric: true, money: true, defaultVisible: true },
  { key: "pastDueRes", header: "بدهی پیشین صندوق", numeric: true, money: true, reserve: true, defaultVisible: true },
  { key: "chargeRes", header: "صندوق صادر شده", numeric: true, money: true, reserve: true, defaultVisible: true },
  { key: "payRes", header: "واریزی صندوق", numeric: true, money: true, reserve: true, defaultVisible: true },
  { key: "lastPaidRes", header: "آخرین واریز صندوق", reserve: true, defaultVisible: true },
  { key: "remainingRes", header: "مانده صندوق", numeric: true, money: true, reserve: true, defaultVisible: true },
  { key: "electricity", header: "شناسه برق", defaultVisible: false },
  { key: "gas", header: "شناسه گاز", defaultVisible: false },
  { key: "water", header: "شناسه آب", defaultVisible: false },
  { key: "propertyId", header: "شناسه ملک", defaultVisible: false },
  { key: "postalCode", header: "کد پستی", defaultVisible: false },
  { key: "notes", header: "یادداشت", defaultVisible: false },
];

const LEGACY_STORAGE_KEY = "zagros.unit-status.columns.v1";

function moneyTone(value: number) {
  if (value < 0) return "text-danger";
  if (value > 0) return "text-success";
  return "text-ink-muted";
}

export function UnitsStatusBoard({
  rows,
  currency,
  buildingName,
  printedAt,
  canSeeReserve,
}: {
  rows: UnitStatusRow[];
  currency: string;
  buildingName: string;
  printedAt: string;
  canSeeReserve: boolean;
}) {
  const catalog = useMemo(
    () => COLUMNS.filter((column) => canSeeReserve || !column.reserve),
    [canSeeReserve],
  );
  const columnMeta = useMemo(
    () =>
      catalog.map((column) => ({
        key: column.key,
        header: column.header,
        locked: column.locked,
        defaultHidden: !column.defaultVisible,
      })),
    [catalog],
  );
  const { map, setColumns } = useColumnPreferences();
  const { visible, toggle, reset } = useColumnVisibility("unit-status", columnMeta);
  const migrated = useRef(false);

  useEffect(() => {
    if (migrated.current) return;
    migrated.current = true;
    try {
      const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      if (!map["unit-status"]?.length && raw) {
        const next = sanitizeUnitStatusColumns(JSON.parse(raw) as unknown, canSeeReserve);
        if (next) setColumns("unit-status", next);
      }
    } catch {
      /* ignore unreadable browser settings */
    }
  }, [canSeeReserve, map, setColumns]);

  const active = catalog.filter((column) => visible.includes(column.key));
  const tenantCountKey = active.some((column) => column.key === "tenantLast") ? "tenantLast" : "tenantFirst";

  const totals = rows.reduce(
    (sum, row) => ({
      residents: sum.residents + row.residents,
      tenants: sum.tenants + row.tenantCount,
      chargeOps: sum.chargeOps + row.chargeOps,
      payOps: sum.payOps + row.payOps,
      remainingOps: sum.remainingOps + row.remainingOps,
      chargeRes: sum.chargeRes + row.chargeRes,
      payRes: sum.payRes + row.payRes,
      remainingRes: sum.remainingRes + row.remainingRes,
      pastDueOps: sum.pastDueOps + row.pastDueOps,
      pastDueRes: sum.pastDueRes + row.pastDueRes,
    }),
    {
      residents: 0,
      tenants: 0,
      chargeOps: 0,
      payOps: 0,
      remainingOps: 0,
      chargeRes: 0,
      payRes: 0,
      remainingRes: 0,
      pastDueOps: 0,
      pastDueRes: 0,
    },
  );

  const vacant = rows.filter((row) => row.residents === 0).length;

  const owedOps = rows.reduce((sum, row) => sum + owed(row.remainingOps), 0);
  const owedRes = rows.reduce((sum, row) => sum + owed(row.remainingRes), 0);
  const { queries, setQuery } = useColumnFilters();
  const tableRows = useMemo(
    () =>
      filterByColumns(rows, active, queries, (row, column) => {
        const source = active.find((item) => item.key === column.key);
        return source ? columnNodeText(cell(row, source, currency)) : "";
      }),
    [rows, active, queries, currency],
  );
  const queryKey = active.map((column) => queries[column.key] ?? "").join("\u0001");
  const paging = useGridPage("unit-status", tableRows.length, queryKey);
  const tableTotals = tableRows.reduce(
    (sum, row) => ({
      residents: sum.residents + row.residents,
      tenants: sum.tenants + row.tenantCount,
      chargeOps: sum.chargeOps + row.chargeOps,
      payOps: sum.payOps + row.payOps,
      remainingOps: sum.remainingOps + row.remainingOps,
      chargeRes: sum.chargeRes + row.chargeRes,
      payRes: sum.payRes + row.payRes,
      remainingRes: sum.remainingRes + row.remainingRes,
      pastDueOps: sum.pastDueOps + row.pastDueOps,
      pastDueRes: sum.pastDueRes + row.pastDueRes,
    }),
    {
      residents: 0,
      tenants: 0,
      chargeOps: 0,
      payOps: 0,
      remainingOps: 0,
      chargeRes: 0,
      payRes: 0,
      remainingRes: 0,
      pastDueOps: 0,
      pastDueRes: 0,
    },
  );
  const tableLatest = {
    lastPaidOps: latestIso(tableRows.map((row) => row.lastPaidOps)),
    lastPaidRes: latestIso(tableRows.map((row) => row.lastPaidRes)),
  };

  return (
    <div className="unit-status-grid">
      <div className="debt-detail-banner hidden" aria-hidden>
        <header className="debt-sheet-head">
          <h1>
            {faDigits(buildingName)}
            <span className="debt-title-sep">—</span>
            وضعیت واحدها
          </h1>
          <p className="debt-meta">
            <span>زمان تهیه</span>
            <strong data-print-stamp>{faDateTime(printedAt)}</strong>
            <span>
              {faDigits(rows.length)} واحد — مبالغ به {currency}
            </span>
          </p>
        </header>
      </div>
      <DebtSimpleSheet
        rows={rows}
        currency={currency}
        buildingName={buildingName}
        printedAt={printedAt}
        canSeeReserve={canSeeReserve}
        owedOps={owedOps}
        owedRes={owedRes}
        residents={totals.residents}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap gap-2 text-sm text-ink-muted">
          <span className="rounded-full bg-surface px-3 py-1.5 ring-1 ring-border">
            {faDigits(rows.length)} واحد
          </span>
          <span className="rounded-full bg-surface px-3 py-1.5 ring-1 ring-border">
            {faDigits(vacant)} خالی
          </span>
          <span
            className={cn(
              "rounded-full bg-surface px-3 py-1.5 ring-1 ring-border",
              moneyTone(totals.pastDueOps),
            )}
          >
            بدهی پیشین شارژ {faMoney(totals.pastDueOps, currency)}
          </span>
          <span
            className={cn(
              "rounded-full bg-surface px-3 py-1.5 ring-1 ring-border",
              moneyTone(totals.remainingOps),
            )}
          >
            مانده شارژ {faMoney(totals.remainingOps, currency)}
          </span>
          {canSeeReserve ? (
            <span
              className={cn(
                "rounded-full bg-surface px-3 py-1.5 ring-1 ring-border",
                moneyTone(totals.pastDueRes),
              )}
            >
              بدهی پیشین صندوق {faMoney(totals.pastDueRes, currency)}
            </span>
          ) : null}
          {canSeeReserve ? (
            <span
              className={cn(
                "rounded-full bg-surface px-3 py-1.5 ring-1 ring-border",
                moneyTone(totals.remainingRes),
              )}
            >
              مانده صندوق مالکین {faMoney(totals.remainingRes, currency)}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <ColumnChooser columns={columnMeta} visible={visible} onToggle={toggle} onReset={reset} />
          <Button variant="secondary" onClick={() => printDebts("simple")}>
            <Icon name="printer" className="size-4" />
            چاپ خلاصه
          </Button>
          <Button variant="secondary" onClick={() => printDebts("detailed")}>
            <Icon name="printer" className="size-4" />
            چاپ جزئیات
          </Button>
        </div>
      </div>

      {rows.length ? (
        <div className="debt-screen-table overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface shadow-sm print:rounded-none print:border-border print:shadow-none">
          <div className="overflow-x-auto">
            <table className="content-grid border-collapse text-sm">
              <thead className="bg-surface-muted text-ink-muted">
                <tr>
                  {active.map((column, index) => (
                    <th
                      key={column.key}
                      className={cn(
                        "whitespace-nowrap px-3 py-2.5 text-xs font-medium",
                        column.numeric ? "text-left" : "text-right",
                        index === 0 && "sticky right-0 z-10 bg-surface-muted print:static",
                      )}
                    >
                      {column.header}
                    </th>
                  ))}
                </tr>
                <ColumnSearchRow
                  columns={active}
                  queries={queries}
                  onChange={setQuery}
                  cellClassName={(_, index) =>
                    index === 0 ? "sticky right-0 z-10 bg-surface-muted" : undefined
                  }
                />
              </thead>
              {tableRows.length ? null : (
                <tbody>
                  <tr>
                    <td colSpan={active.length} className="px-3 py-8 text-center text-ink-muted">
                      موردی با این جستجو پیدا نشد.
                    </td>
                  </tr>
                </tbody>
              )}
              {[tableRows.slice(0, 28), tableRows.slice(28)].filter((group) => group.length).map((group, groupIndex) => (
              <tbody key={groupIndex} className={groupIndex > 0 ? "debt-detail-next" : undefined}>
                {group.map((row, index) => (
                  <tr
                    key={row.id}
                    className={cn(
                      "border-t border-border hover:bg-surface-muted/70",
                      rowOnPage(groupIndex * 28 + index, paging.start, paging.end),
                    )}
                  >
                    {active.map((column, index) => (
                      <td
                        key={column.key}
                        className={cn(
                          "whitespace-nowrap px-3 py-2 text-ink",
                          column.numeric && "text-left tabular-nums",
                          index === 0 && "sticky right-0 z-10 bg-surface font-medium print:static",
                        )}
                      >
                        {cell(row, column, currency)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              ))}
              <tfoot>
                <tr className="border-t-2 border-border-strong bg-surface-muted font-medium">
                  {active.map((column, index) => (
                    <td
                      key={column.key}
                      className={cn(
                        "whitespace-nowrap px-3 py-2.5",
                        column.numeric && "text-left tabular-nums",
                        index === 0 && "sticky right-0 z-10 bg-surface-muted print:static",
                      )}
                    >
                      {index === 0
                        ? "جمع"
                        : column.key === "residents"
                          ? faDigits(tableTotals.residents)
                          : column.key === tenantCountKey
                            ? faDigits(tableTotals.tenants)
                            : column.key === "lastPaidOps" || column.key === "lastPaidRes"
                              ? <DateSpan value={tableLatest[column.key]} />
                            : column.money
                              ? moneyCell(
                                  tableTotals[column.key as keyof typeof tableTotals],
                                  currency,
                                  isCarriedBalance(column.key),
                                )
                              : ""}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <GridPager {...paging} />
        </div>
      ) : (
        <p className="rounded-[var(--radius-lg)] border border-dashed border-border-strong bg-surface-muted px-6 py-12 text-center text-ink-muted">
          واحدی برای نمایش نیست.
        </p>
      )}
    </div>
  );
}

function DebtSimpleSheet({
  rows,
  currency,
  buildingName,
  printedAt,
  canSeeReserve,
  owedOps,
  owedRes,
  residents,
}: {
  rows: UnitStatusRow[];
  currency: string;
  buildingName: string;
  printedAt: string;
  canSeeReserve: boolean;
  owedOps: number;
  owedRes: number;
  residents: number;
}) {
  const midpoint = Math.ceil(rows.length / 2);
  const parts = [rows.slice(0, midpoint), rows.slice(midpoint)];

  return (
    <section className="debt-simple-sheet hidden">
      <header className="debt-sheet-head">
        <h1>
          {faDigits(buildingName)}
          <span className="debt-title-sep">—</span>
          مانده بدهی واحدها
        </h1>
        <p className="debt-meta">
          <span>زمان تهیه</span>
          <strong data-print-stamp>{faDateTime(printedAt)}</strong>
          <span>مبالغ به {currency}</span>
        </p>
      </header>
      <div className="debt-simple-pair">
        {parts.map((part, index) => (
          <Fragment key={part[0]?.id ?? "empty"}>
          {index > 0 ? <div className="debt-simple-rule" aria-hidden /> : null}
          <table>
            <colgroup>
              <col className="debt-col-unit" />
              <col />
              <col />
              <col className="debt-col-residents" />
              <col className="debt-col-money" />
              {canSeeReserve ? <col className="debt-col-money" /> : null}
            </colgroup>
            <thead>
              <tr>
                <th>واحد</th>
                <th>نام خانوادگی مالک</th>
                <th>نام خانوادگی مستاجر</th>
                <th className="debt-residents">
                  <span>نفرات ساکن</span>
                </th>
                <th className="debt-num">مانده بدهی شارژ</th>
                {canSeeReserve ? <th className="debt-num">مانده بدهی مالکین</th> : null}
              </tr>
            </thead>
            <tbody>
              {part.map((row) => (
                <tr key={row.id}>
                  <td className="debt-unit">{faDigits(row.number)}</td>
                  <td className={row.ownerLast ? undefined : "debt-empty"}>{row.ownerLast || "—"}</td>
                  <td className={row.tenantLast ? undefined : "debt-empty"}>{row.tenantLast || "—"}</td>
                  <td className="debt-residents">{row.residents === 0 ? "۰" : faDigits(row.residents)}</td>
                  <td className={owed(row.remainingOps) === 0 ? "debt-num debt-zero" : "debt-num debt-due"}>
                    {sheetAmount(owed(row.remainingOps))}
                  </td>
                  {canSeeReserve ? (
                    <td className={owed(row.remainingRes) === 0 ? "debt-num debt-zero" : "debt-num debt-due"}>
                      {sheetAmount(owed(row.remainingRes))}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
          </Fragment>
        ))}
      </div>
      <footer className="debt-sheet-foot">
        <div>
          <span>جمع نفرات</span>
          <strong>{faDigits(residents)}</strong>
        </div>
        <div>
          <span>جمع بدهی شارژ</span>
          <strong>{sheetAmount(owedOps)}</strong>
        </div>
        {canSeeReserve ? (
          <div>
            <span>جمع بدهی صندوق</span>
            <strong>{sheetAmount(owedRes)}</strong>
          </div>
        ) : null}
      </footer>
    </section>
  );
}

function printDebts(mode: "simple" | "detailed") {
  const stamp = faDateTime(new Date().toISOString());
  document.querySelectorAll<HTMLElement>("[data-print-stamp]").forEach((node) => {
    node.textContent = stamp;
  });
  document.documentElement.dataset.debtPrint = mode;
  const cleanup = () => {
    delete document.documentElement.dataset.debtPrint;
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
}

function owed(value: number) {
  return Math.min(0, value);
}

function sheetAmount(value: number) {
  return faMoney(value, "").trim();
}

function cell(row: UnitStatusRow, column: Column, currency: string) {
  const value = row[column.key];
  if (column.key === "residents") {
    return row.residents === 0 ? "خالی" : faDigits(row.residents);
  }
  if (column.key === "lastPaidOps" || column.key === "lastPaidRes") {
    return <DateSpan value={row[column.key]} />;
  }
  if (column.key === "floor") {
    return row.floor == null ? "—" : faDigits(row.floor);
  }
  if (column.key === "area") {
    return row.area ? faDigits(row.area) : "—";
  }
  if (column.key === "parking" || column.key === "storage") {
    return faDigits(Number(value));
  }
  if (column.money && typeof value === "number") {
    return moneyCell(value, currency, isCarriedBalance(column.key));
  }
  if (value == null || value === "") return "—";
  return faDigits(String(value));
}

function latestIso(values: (string | null)[]) {
  return values.reduce<string | null>((latest, value) => {
    if (!value) return latest;
    if (!latest || value > latest) return value;
    return latest;
  }, null);
}

function isCarriedBalance(key: string) {
  return key.startsWith("remaining") || key.startsWith("pastDue");
}

function moneyCell(value: number, currency: string, tint: boolean) {
  return (
    <span className={cn("tabular-nums", tint && moneyTone(value))}>
      {sheetAmount(value)}
      <span className="debt-currency"> {currency}</span>
    </span>
  );
}
