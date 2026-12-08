"use client";

import { Button, Select } from "@/components/atoms";
import { useColumnPreferences } from "@/components/organisms/ColumnChooser";
import { isPageSize, PAGE_SIZES } from "@/lib/column-preferences";
import { faDigits } from "@/lib/format";
import { useEffect, useState } from "react";

export function useGridPage(tableId: string, count: number, resetKey: string) {
  const { pageSizes, setPageSize } = useColumnPreferences();
  const stored = pageSizes[tableId];
  const pageSize = stored && isPageSize(stored) ? stored : 10;
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [resetKey, pageSize]);

  const pages = Math.max(1, Math.ceil(count / pageSize));
  const current = Math.min(Math.max(page, 1), pages);
  const start = count === 0 ? 0 : (current - 1) * pageSize;

  function onPageSize(next: number) {
    if (isPageSize(next)) setPageSize(tableId, next);
  }

  return {
    pageSize,
    page: current,
    pages,
    start,
    end: start + pageSize,
    total: count,
    onPage: setPage,
    onPageSize,
  };
}

export function rowOnPage(index: number, start: number, end: number) {
  return index >= start && index < end ? undefined : "screen-page-off";
}

export function GridPager({
  page,
  pages,
  pageSize,
  total,
  onPage,
  onPageSize,
}: {
  page: number;
  pages: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}) {
  if (total === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm print:hidden">
      <label className="flex items-center gap-2 text-ink-muted">
        تعداد در صفحه
        <Select
          className="h-10 min-h-10 w-auto px-2"
          value={String(pageSize)}
          onChange={(event) => onPageSize(Number(event.target.value))}
        >
          {PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {faDigits(size)}
            </option>
          ))}
        </Select>
      </label>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          قبلی
        </Button>
        <span className="tabular-nums text-ink">
          {faDigits(page)} از {faDigits(pages)}
        </span>
        <Button type="button" variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          بعدی
        </Button>
      </div>
    </div>
  );
}
