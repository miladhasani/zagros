import { Badge } from "@/components/atoms";
import { EmptyState } from "@/components/molecules";
import { DataTableView } from "@/components/organisms/DataTableView";
import { nodeText } from "@/lib/search-text";
import type { ReactNode } from "react";

export type Column<T> = {
  key: string;
  header: string;
  numeric?: boolean;
  searchable?: boolean;
  hideOnMobile?: boolean;
  locked?: boolean;
  defaultHidden?: boolean;
  render?: (row: T) => ReactNode;
};

function cellText<T>(row: T, column: Column<T>) {
  if (column.render) return nodeText(column.render(row));
  const value = (row as Record<string, unknown>)[column.key];
  return value == null ? "" : String(value);
}

function cellNode<T>(row: T, column: Column<T>): ReactNode {
  if (column.render) return column.render(row);
  const value = (row as Record<string, unknown>)[column.key];
  return value == null ? "" : String(value);
}

export function DataTable<T>({
  id,
  columns,
  rows,
  rowKey,
  emptyTitle = "موردی یافت نشد",
  emptyDescription,
  mobileTitle,
  footer,
}: {
  id: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  emptyTitle?: string;
  emptyDescription?: string;
  mobileTitle: (row: T) => ReactNode;
  footer?: Record<string, ReactNode>;
}) {
  if (!rows.length && !footer) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <DataTableView
      id={id}
      emptyTitle={emptyTitle}
      footer={footer}
      columns={columns.map((column) => ({
        key: column.key,
        header: column.header,
        numeric: column.numeric,
        searchable: column.searchable,
        hideOnMobile: column.hideOnMobile,
        meta: {
          key: column.key,
          header: column.header,
          locked: column.locked || column.key === "actions",
          defaultHidden: column.defaultHidden,
        },
      }))}
      rows={rows.map((row) => ({
        id: rowKey(row),
        title: mobileTitle(row),
        text: Object.fromEntries(columns.map((column) => [column.key, cellText(row, column)])),
        cells: Object.fromEntries(columns.map((column) => [column.key, cellNode(row, column)])),
      }))}
    />
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; variant: "default" | "accent" | "success" | "warning" | "danger" }> = {
    DRAFT: { label: "پیش‌نویس", variant: "warning" },
    ISSUED: { label: "صادر شده", variant: "accent" },
    CLOSED: { label: "بسته", variant: "default" },
  };
  const item = map[status] ?? { label: status, variant: "default" as const };
  return <Badge variant={item.variant}>{item.label}</Badge>;
}
