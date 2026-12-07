"use client";

import { Button, Icon, Input, Select } from "@/components/atoms";
import { faDateTime, faDigits } from "@/lib/format";
import { JALALI_MONTHS } from "@/lib/jalali";
import { toLatinDigits } from "@/lib/phone";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function PrintStamp() {
  const [text, setText] = useState("");

  useEffect(() => {
    setText(faDateTime(new Date().toISOString()));
  }, []);

  return <span data-print-stamp>{text}</span>;
}

export function UnitReportBar({
  units,
  unitId,
  unitLocked,
  fromYear,
  fromMonth,
  toYear,
  toMonth,
}: {
  units: { id: string; number: string }[];
  unitId: string;
  unitLocked: boolean;
  fromYear: number;
  fromMonth: number;
  toYear: number;
  toMonth: number;
}) {
  const router = useRouter();
  const [unit, setUnit] = useState(unitId);
  const [startYear, setStartYear] = useState(fromYear);
  const [startMonth, setStartMonth] = useState(fromMonth);
  const [endYear, setEndYear] = useState(toYear);
  const [endMonth, setEndMonth] = useState(toMonth);

  useEffect(() => {
    document.documentElement.dataset.unitReport = "1";
    return () => {
      delete document.documentElement.dataset.unitReport;
    };
  }, []);

  useEffect(() => {
    setUnit(unitId);
    setStartYear(fromYear);
    setStartMonth(fromMonth);
    setEndYear(toYear);
    setEndMonth(toMonth);
  }, [unitId, fromYear, fromMonth, toYear, toMonth]);

  function go(next: {
    unitId: string;
    fromYear: number;
    fromMonth: number;
    toYear: number;
    toMonth: number;
  }) {
    const params = new URLSearchParams({
      unit: next.unitId,
      fromYear: String(next.fromYear),
      fromMonth: String(next.fromMonth),
      toYear: String(next.toYear),
      toMonth: String(next.toMonth),
    });
    router.push(`/panel/unit/report?${params.toString()}`);
  }

  function apply(nextUnit = unit) {
    go({
      unitId: nextUnit,
      fromYear: startYear,
      fromMonth: startMonth,
      toYear: endYear,
      toMonth: endMonth,
    });
  }

  function printReport() {
    const stamp = faDateTime(new Date().toISOString());
    document.querySelectorAll<HTMLElement>("[data-print-stamp]").forEach((node) => {
      node.textContent = stamp;
    });
    window.print();
  }

  return (
    <div className="unit-report-controls">
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs font-medium text-ink-muted">
          واحد
          <Select
            value={unit}
            disabled={unitLocked}
            className="sm:w-36 disabled:cursor-not-allowed disabled:opacity-70"
            onChange={(event) => {
              const next = event.target.value;
              setUnit(next);
              go({
                unitId: next,
                fromYear: startYear,
                fromMonth: startMonth,
                toYear: endYear,
                toMonth: endMonth,
              });
            }}
          >
            {units.map((item) => (
              <option key={item.id} value={item.id}>
                {faDigits(item.number)}
              </option>
            ))}
          </Select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-ink-muted">
          از
          <Select
            value={String(startMonth)}
            className="sm:w-36"
            onChange={(event) => setStartMonth(Number(event.target.value))}
          >
            {JALALI_MONTHS.map((label, index) => (
              <option key={label} value={index + 1}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-ink-muted">
          سال
          <Input
            value={faDigits(startYear)}
            inputMode="numeric"
            className="sm:w-28"
            onChange={(event) => {
              const latin = toLatinDigits(event.target.value).replace(/\D/g, "");
              setStartYear(Number(latin) || startYear);
            }}
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-ink-muted">
          تا
          <Select
            value={String(endMonth)}
            className="sm:w-36"
            onChange={(event) => setEndMonth(Number(event.target.value))}
          >
            {JALALI_MONTHS.map((label, index) => (
              <option key={`end-${label}`} value={index + 1}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-ink-muted">
          سال
          <Input
            value={faDigits(endYear)}
            inputMode="numeric"
            className="sm:w-28"
            onChange={(event) => {
              const latin = toLatinDigits(event.target.value).replace(/\D/g, "");
              setEndYear(Number(latin) || endYear);
            }}
          />
        </label>
        <Button type="button" onClick={() => apply()}>
          نمایش گزارش
        </Button>
        <Button type="button" variant="secondary" onClick={printReport}>
          <Icon name="printer" className="size-4" />
          چاپ
        </Button>
      </div>
    </div>
  );
}
