"use client";

import { ColumnFrame, useColumnVisibility } from "@/components/organisms/ColumnChooser";
import {
  ColumnSearchRow,
  ColumnSearchStack,
  filterByColumns,
  useColumnFilters,
} from "@/components/organisms/ColumnSearch";
import { GridPager, rowOnPage, useGridPage } from "@/components/organisms/GridPager";
import type { ColumnMeta } from "@/lib/column-preferences";
import { cn } from "@/lib/cn";
import { StaggerList } from "@/motion";
import { useMemo, type ReactNode } from "react";

export type DataTableViewColumn = {
  key: string;
  header: string;
  numeric?: boolean;
  searchable?: boolean;
  hideOnMobile?: boolean;
  meta: ColumnMeta;
};

export type DataTableViewRow = {
  id: string;
  title: ReactNode;
  text: Record<string, string>;
  cells: Record<string, ReactNode>;
};

export function DataTableView({
  id,
  columns,
  rows,
  emptyTitle = "موردی یافت نشد",
  footer,
}: {
  id: string;
  columns: DataTableViewColumn[];
  rows: DataTableViewRow[];
  emptyTitle?: string;
  footer?: Record<string, ReactNode>;
}) {
  const { queries, setQuery } = useColumnFilters();
  const { visible } = useColumnVisibility(
    id,
    columns.map((column) => column.meta),
  );
  const shown = columns.filter((column) => visible.includes(column.key));
  const filtered = useMemo(
    () => filterByColumns(rows, shown, queries, (row, column) => row.text[column.key] ?? ""),
    [rows, shown, queries],
  );
  const queryKey = shown.map((column) => queries[column.key] ?? "").join("\u0001");
  const paging = useGridPage(id, filtered.length, queryKey);

  return (
    <ColumnFrame id={id} columns={columns.map((column) => column.meta)}>
      <ColumnSearchStack columns={shown} queries={queries} onChange={setQuery} />
      <div className="hidden overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="content-grid text-sm">
            <thead className="bg-surface-muted text-ink-muted">
              <tr>
                {shown.map((col) => (
                  <th
                    key={col.key}
                    data-col={col.key}
                    className={cn("px-4 py-3 font-medium", col.numeric ? "text-left" : "text-right")}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
              <ColumnSearchRow columns={shown} queries={queries} onChange={setQuery} />
            </thead>
            <tbody>
              {filtered.length ? null : (
                <tr>
                  <td colSpan={shown.length} className="px-4 py-8 text-center text-ink-muted">
                    {rows.length ? "موردی با این جستجو پیدا نشد." : emptyTitle}
                  </td>
                </tr>
              )}
              {filtered.map((row, index) => (
                <tr key={row.id} className={cn("border-t border-border hover:bg-surface-muted/80", rowOnPage(index, paging.start, paging.end))}>
                  {shown.map((col) => (
                    <td
                      key={col.key}
                      data-col={col.key}
                      className={cn("px-4 py-3 text-ink", col.numeric && "text-left tabular-nums")}
                    >
                      {row.cells[col.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {footer ? (
              <tfoot>
                <tr className="border-t-2 border-border-strong bg-surface-muted font-medium">
                  {shown.map((col) => (
                    <td
                      key={col.key}
                      data-col={col.key}
                      className={cn("px-4 py-3 text-ink", col.numeric && "text-left tabular-nums")}
                    >
                      {footer[col.key] ?? ""}
                    </td>
                  ))}
                </tr>
            </tfoot>
          ) : null}
        </table>
        </div>
        <GridPager {...paging} />
      </div>

      <StaggerList className="grid gap-3 md:hidden">
        {filtered.length ? null : (
          <p className="rounded-[var(--radius-lg)] border border-dashed border-border-strong bg-surface-muted px-4 py-8 text-center text-sm text-ink-muted">
            {rows.length ? "موردی با این جستجو پیدا نشد." : emptyTitle}
          </p>
        )}
        {filtered.map((row, index) => (
          <div key={row.id} className={cn("rounded-[var(--radius-lg)] border border-border bg-surface p-4 shadow-sm", rowOnPage(index, paging.start, paging.end))}>
            <div className="mb-3 font-semibold text-ink">{row.title}</div>
            <dl className="grid gap-2">
              {shown
                .filter((col) => !col.hideOnMobile)
                .map((col) => (
                  <div key={col.key} data-col={col.key} className="flex items-start justify-between gap-3 text-sm">
                    <dt className="text-ink-muted">{col.header}</dt>
                    <dd className={cn("text-ink", col.numeric && "tabular-nums")}>{row.cells[col.key]}</dd>
                  </div>
                ))}
            </dl>
          </div>
        ))}
      </StaggerList>
      {paging.total ? (
        <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface md:hidden print:hidden">
          <GridPager {...paging} />
        </div>
      ) : null}
      {footer ? (
        <div className="rounded-[var(--radius-lg)] border border-border bg-surface-muted p-4 text-sm font-medium md:hidden">
          <div className="grid gap-2">
            {shown
              .filter((col) => footer[col.key])
              .map((col) => (
                <div key={col.key} data-col={col.key}>
                  {footer[col.key]}
                </div>
              ))}
          </div>
        </div>
      ) : null}
    </ColumnFrame>
  );
}
