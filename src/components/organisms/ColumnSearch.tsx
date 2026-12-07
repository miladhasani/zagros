"use client";

import { cn } from "@/lib/cn";
import { columnIsSearchable, nodeText, normalizeSearch } from "@/lib/search-text";
import { useMemo, useState, type ReactNode } from "react";

export type SearchColumn = {
  key: string;
  header: string;
  numeric?: boolean;
  searchable?: boolean;
};

export function useColumnFilters() {
  const [queries, setQueries] = useState<Record<string, string>>({});

  function setQuery(key: string, value: string) {
    setQueries((current) => ({ ...current, [key]: value }));
  }

  const active = useMemo(
    () => Object.values(queries).some((value) => normalizeSearch(value).length > 0),
    [queries],
  );

  return { queries, setQuery, active };
}

export function filterByColumns<T>(
  rows: T[],
  columns: SearchColumn[],
  queries: Record<string, string>,
  textOf: (row: T, column: SearchColumn) => string,
) {
  const active = columns.filter(
    (column) => columnIsSearchable(column.key, column.searchable) && normalizeSearch(queries[column.key] ?? ""),
  );
  if (!active.length) return rows;
  return rows.filter((row) =>
    active.every((column) =>
      normalizeSearch(textOf(row, column)).includes(normalizeSearch(queries[column.key] ?? "")),
    ),
  );
}

export function columnNodeText(node: ReactNode) {
  return nodeText(node);
}

export function ColumnSearchRow({
  columns,
  queries,
  onChange,
  cellClassName,
}: {
  columns: SearchColumn[];
  queries: Record<string, string>;
  onChange: (key: string, value: string) => void;
  cellClassName?: (column: SearchColumn, index: number) => string | undefined;
}) {
  return (
    <tr className="column-search print:hidden">
      {columns.map((column, index) => {
        const enabled = columnIsSearchable(column.key, column.searchable);
        return (
          <th
            key={column.key}
            data-col={column.key}
            className={cn("px-2 py-2 align-middle", cellClassName?.(column, index))}
          >
            {enabled ? (
              <div className="content-grid-search">
                <span className="content-grid-search-size" aria-hidden="true">
                  جستجو
                </span>
                <ColumnQuery
                  label={column.header}
                  numeric={column.numeric}
                  value={queries[column.key] ?? ""}
                  onChange={(value) => onChange(column.key, value)}
                />
              </div>
            ) : null}
          </th>
        );
      })}
    </tr>
  );
}

export function ColumnSearchStack({
  columns,
  queries,
  onChange,
}: {
  columns: SearchColumn[];
  queries: Record<string, string>;
  onChange: (key: string, value: string) => void;
}) {
  const fields = columns.filter((column) => columnIsSearchable(column.key, column.searchable));
  if (!fields.length) return null;
  return (
    <div className="grid gap-2 print:hidden md:hidden">
      {fields.map((column) => (
        <label key={column.key} data-col={column.key} className="grid gap-1 text-xs text-ink-muted">
          {column.header}
          <ColumnQuery
            label={column.header}
            numeric={column.numeric}
            value={queries[column.key] ?? ""}
            onChange={(value) => onChange(column.key, value)}
          />
        </label>
      ))}
    </div>
  );
}

function ColumnQuery({
  label,
  value,
  numeric,
  onChange,
}: {
  label: string;
  value: string;
  numeric?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <input
      type="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder="جستجو"
      aria-label={`جستجو در ${label}`}
      dir={numeric ? "ltr" : undefined}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.preventDefault();
      }}
      className="h-8 w-full min-w-[4.5rem] rounded-[var(--radius-sm)] border border-border bg-surface px-2 text-xs text-ink outline-none placeholder:text-ink-faint focus:border-accent"
    />
  );
}
