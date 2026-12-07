"use client";

import { Icon } from "@/components/atoms";
import { cn } from "@/lib/cn";
import { toLatinDigits } from "@/lib/phone";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

export type PickOption = {
  id: string;
  label: string;
  hint?: string;
};

function fold(value: string) {
  return toLatinDigits(value).toLowerCase().replace(/\s+/g, "");
}

export function PickList({
  name,
  options,
  selected,
  placeholder,
  emptyLabel,
}: {
  name: string;
  options: PickOption[];
  selected: string[];
  placeholder: string;
  emptyLabel: string;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState(() => selected.filter((id, index) => selected.indexOf(id) === index));
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const byId = useMemo(() => new Map(options.map((option) => [option.id, option])), [options]);
  const foldedQuery = fold(query);
  const matches = useMemo(() => {
    const available = options.filter((option) => !picked.includes(option.id));
    const ranked = foldedQuery
      ? available
          .map((option) => ({ option, haystack: fold(`${option.label} ${option.hint ?? ""}`) }))
          .filter((item) => item.haystack.includes(foldedQuery))
          .sort((a, b) => {
            const aStart = a.haystack.startsWith(foldedQuery) ? 0 : 1;
            const bStart = b.haystack.startsWith(foldedQuery) ? 0 : 1;
            return aStart - bStart;
          })
          .map((item) => item.option)
      : available;
    return ranked.slice(0, foldedQuery ? 12 : 8);
  }, [foldedQuery, options, picked]);

  useEffect(() => {
    setActive(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function add(id: string) {
    setPicked((current) => (current.includes(id) ? current : [...current, id]));
    setQuery("");
    setOpen(true);
    inputRef.current?.focus();
  }

  function remove(id: string) {
    setPicked((current) => current.filter((item) => item !== id));
    inputRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((index) => (matches.length ? (index + 1) % matches.length : 0));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActive((index) => (matches.length ? (index - 1 + matches.length) % matches.length : 0));
      return;
    }
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const choice = matches[active] ?? matches[0];
      if (open && choice) add(choice.id);
      return;
    }
    if (event.key === "Backspace" && query === "" && picked.length) {
      setPicked((current) => current.slice(0, -1));
    }
  }

  const hiddenCount = foldedQuery ? 0 : Math.max(options.length - picked.length - matches.length, 0);

  return (
    <div ref={rootRef} className="relative">
      {picked.map((id) => (
        <input key={id} type="hidden" name={name} value={id} />
      ))}
      <div
        className={cn(
          "flex min-h-[var(--touch)] flex-wrap items-center gap-1.5 rounded-[var(--radius-md)] border border-border bg-surface px-2 py-1.5",
          "focus-within:border-accent focus-within:shadow-[0_0_0_4px_var(--accent-soft)]",
        )}
        onClick={() => inputRef.current?.focus()}
      >
        {picked.map((id) => {
          const option = byId.get(id);
          const label = option?.label ?? id;
          return (
            <span
              key={id}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-surface-muted py-0.5 ps-2.5 pe-0.5 text-sm text-ink"
            >
              <span className="truncate">{label}</span>
              {option?.hint ? (
                <span className="text-ink-faint" dir="ltr">
                  {option.hint}
                </span>
              ) : null}
              <button
                type="button"
                className="flex size-6 shrink-0 items-center justify-center rounded-full text-ink-faint hover:bg-danger-soft hover:text-danger"
                aria-label={`حذف ${label}`}
                onClick={(event) => {
                  event.stopPropagation();
                  remove(id);
                }}
              >
                <Icon name="close" className="size-3.5" />
              </button>
            </span>
          );
        })}
        <input
          ref={inputRef}
          value={query}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          placeholder={picked.length ? placeholder : emptyLabel}
          autoComplete="off"
          className="min-w-36 flex-1 bg-transparent px-1 py-1 text-sm text-ink outline-none placeholder:text-ink-faint"
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
      </div>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-40 mt-1 max-h-60 w-full overflow-auto rounded-[var(--radius-md)] border border-border bg-surface py-1 shadow-md"
        >
          {matches.length ? (
            matches.map((option, index) => (
              <li key={option.id} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 px-3 py-2 text-right text-sm",
                    index === active ? "bg-accent-soft text-accent-ink" : "text-ink hover:bg-surface-muted",
                  )}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => add(option.id)}
                >
                  <span className="truncate">{option.label}</span>
                  {option.hint ? (
                    <span className="shrink-0 text-ink-faint" dir="ltr">
                      {option.hint}
                    </span>
                  ) : null}
                </button>
              </li>
            ))
          ) : (
            <li className="px-3 py-2 text-sm text-ink-faint">{foldedQuery ? "موردی پیدا نشد" : "مورد دیگری نمانده"}</li>
          )}
          {hiddenCount > 0 ? (
            <li className="px-3 py-2 text-xs text-ink-faint">برای دیدن بقیه، بنویسید و جستجو کنید.</li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
