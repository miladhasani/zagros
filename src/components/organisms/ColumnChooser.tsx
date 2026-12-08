"use client";

import { saveTableColumnsAction, saveTablePageSizeAction } from "@/actions/preferences";
import { Button, Icon } from "@/components/atoms";
import {
  defaultVisibleKeys,
  isPageSize,
  resolveVisible,
  type ColumnMeta,
  type PageSize,
} from "@/lib/column-preferences";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

type ColumnPreferences = {
  map: Record<string, string[]>;
  setColumns: (tableId: string, keys: string[]) => void;
  pageSizes: Record<string, PageSize>;
  setPageSize: (tableId: string, size: PageSize) => void;
};

const ColumnPreferencesContext = createContext<ColumnPreferences | null>(null);

export function ColumnPreferencesProvider({
  initial,
  pageSizes: initialPageSizes,
  children,
}: {
  initial: Record<string, string[]>;
  pageSizes: Record<string, PageSize>;
  children: ReactNode;
}) {
  const [map, setMap] = useState(initial);
  const [pageSizes, setPageSizes] = useState(initialPageSizes);
  const initialKey = JSON.stringify(initial);
  const pageSizeKey = JSON.stringify(initialPageSizes);
  const pending = useRef(new Map<string, string[]>());
  const timers = useRef(new Map<string, number>());
  const pendingSizes = useRef(new Map<string, PageSize>());
  const sizeTimers = useRef(new Map<string, number>());

  useEffect(() => {
    if (pending.current.size) return;
    setMap(JSON.parse(initialKey) as Record<string, string[]>);
  }, [initialKey]);

  useEffect(() => {
    if (pendingSizes.current.size) return;
    setPageSizes(JSON.parse(pageSizeKey) as Record<string, PageSize>);
  }, [pageSizeKey]);

  useEffect(() => {
    const pendingKeys = pending.current;
    const timerIds = timers.current;
    const pendingPageSizes = pendingSizes.current;
    const pageTimers = sizeTimers.current;
    return () => {
      for (const timer of timerIds.values()) window.clearTimeout(timer);
      timerIds.clear();
      for (const [tableId, keys] of pendingKeys) void saveTableColumnsAction(tableId, keys);
      pendingKeys.clear();
      for (const timer of pageTimers.values()) window.clearTimeout(timer);
      pageTimers.clear();
      for (const [tableId, size] of pendingPageSizes) void saveTablePageSizeAction(tableId, size);
      pendingPageSizes.clear();
    };
  }, []);

  const setColumns = useCallback((tableId: string, keys: string[]) => {
    setMap((current) => ({ ...current, [tableId]: keys }));
    pending.current.set(tableId, keys);
    const existing = timers.current.get(tableId);
    if (existing) window.clearTimeout(existing);
    timers.current.set(
      tableId,
      window.setTimeout(() => {
        timers.current.delete(tableId);
        const next = pending.current.get(tableId);
        pending.current.delete(tableId);
        if (next) void saveTableColumnsAction(tableId, next);
      }, 300),
    );
  }, []);

  const setPageSize = useCallback((tableId: string, size: PageSize) => {
    setPageSizes((current) => ({ ...current, [tableId]: size }));
    pendingSizes.current.set(tableId, size);
    const existing = sizeTimers.current.get(tableId);
    if (existing) window.clearTimeout(existing);
    sizeTimers.current.set(
      tableId,
      window.setTimeout(() => {
        sizeTimers.current.delete(tableId);
        const next = pendingSizes.current.get(tableId);
        pendingSizes.current.delete(tableId);
        if (next) void saveTablePageSizeAction(tableId, next);
      }, 300),
    );
  }, []);

  const value = useMemo(
    () => ({ map, setColumns, pageSizes, setPageSize }),
    [map, setColumns, pageSizes, setPageSize],
  );
  return <ColumnPreferencesContext.Provider value={value}>{children}</ColumnPreferencesContext.Provider>;
}

export function useColumnPreferences() {
  const context = useContext(ColumnPreferencesContext);
  if (!context) throw new Error("Column preferences are only available inside the panel.");
  return context;
}

export function useColumnVisibility(tableId: string, columns: ColumnMeta[]) {
  const { map, setColumns } = useColumnPreferences();
  const visible = resolveVisible(columns, map[tableId]);

  function toggle(key: string) {
    const column = columns.find((item) => item.key === key);
    if (!column || column.locked) return;
    const next = visible.includes(key) ? visible.filter((item) => item !== key) : [...visible, key];
    if (!next.length) return;
    setColumns(
      tableId,
      columns.map((item) => item.key).filter((item) => next.includes(item)),
    );
  }

  function reset() {
    setColumns(tableId, defaultVisibleKeys(columns));
  }

  return { visible, toggle, reset };
}

export function ColumnChooser({
  columns,
  visible,
  onToggle,
  onReset,
}: {
  columns: ColumnMeta[];
  visible: string[];
  onToggle: (key: string) => void;
  onReset: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative print:hidden">
      <Button
        variant="outline"
        size="sm"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="columns" className="size-4" />
        ستون‌ها
      </Button>
      {open ? (
        <div
          role="dialog"
          aria-label="انتخاب ستون‌ها"
          className="absolute top-full left-0 z-40 mt-1 w-64 rounded-[var(--radius-lg)] border border-border bg-surface p-3 shadow-md"
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium">نمایش ستون</p>
            <button type="button" className="text-xs text-accent hover:underline" onClick={onReset}>
              پیش‌فرض
            </button>
          </div>
          <ul className="grid max-h-80 gap-1 overflow-auto">
            {columns.map((column) => {
              const checked = visible.includes(column.key);
              const lastVisible = checked && visible.length === 1;
              return (
                <li key={column.key}>
                  <label className="flex min-h-9 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] px-1 text-sm hover:bg-surface-muted">
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--accent)]"
                      checked={checked}
                      disabled={column.locked || lastVisible}
                      onChange={() => onToggle(column.key)}
                    />
                    {column.header}
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export function ColumnFrame({
  id,
  columns,
  children,
}: {
  id: string;
  columns: ColumnMeta[];
  children: ReactNode;
}) {
  const { visible, toggle, reset } = useColumnVisibility(id, columns);
  const hidden = columns.filter((column) => !visible.includes(column.key));

  return (
    <div className="grid gap-3">
      <div className="flex justify-end">
        <ColumnChooser columns={columns} visible={visible} onToggle={toggle} onReset={reset} />
      </div>
      {hidden.length ? (
        <style>
          {hidden
            .map((column) => `[data-grid="${id}"] [data-col="${column.key}"]{display:none}`)
            .join("")}
        </style>
      ) : null}
      <div data-grid={id}>{children}</div>
    </div>
  );
}
