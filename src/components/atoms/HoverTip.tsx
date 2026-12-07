"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function HoverTip({ label, children }: { label: string; children: ReactNode }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState({ top: 0, left: 0 });

  function place() {
    const rect = anchor.current?.getBoundingClientRect();
    if (!rect) return;
    setBox({ top: rect.top, left: rect.left + rect.width / 2 });
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const hide = () => setOpen(false);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [open]);

  return (
    <span
      ref={anchor}
      className="inline-flex"
      onMouseEnter={place}
      onMouseLeave={() => setOpen(false)}
      onFocus={place}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open
        ? createPortal(
            <span
              role="tooltip"
              style={{ top: box.top, left: box.left }}
              className="pointer-events-none fixed z-[70] -translate-x-1/2 -translate-y-[calc(100%+0.45rem)] whitespace-nowrap rounded-[var(--radius-sm)] bg-ink px-2.5 py-1.5 text-xs font-medium text-white shadow-md"
            >
              {label}
              <span className="absolute top-full left-1/2 -translate-x-1/2 border-x-[5px] border-t-[6px] border-x-transparent border-t-ink" />
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}
