"use client";

import { Button, Icon, type IconName } from "@/components/atoms";
import { cn } from "@/lib/cn";
import { faDigits } from "@/lib/format";
import type { MenuItem } from "@/lib/menu";
import { Collapse, useSafeReducedMotion } from "@/motion";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

function collectHrefs(items: MenuItem[]): string[] {
  return items.flatMap((item) => [
    ...(item.href ? [item.href] : []),
    ...(item.children ? collectHrefs(item.children) : []),
  ]);
}

function matchesHref(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isActive(pathname: string, href: string | undefined, hrefs: string[]) {
  if (!href || !matchesHref(pathname, href)) return false;
  return !hrefs.some((other) => other.length > href.length && matchesHref(pathname, other));
}

function IconTip({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState({ top: 0, left: 0 });

  function place() {
    const rect = anchor.current?.getBoundingClientRect();
    if (!rect) return;
    setBox({ top: rect.top + rect.height / 2, left: rect.left });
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
      className={className}
      onMouseEnter={place}
      onMouseLeave={() => setOpen(false)}
    >
      {children}
      {open
        ? createPortal(
            <span
              role="tooltip"
              style={{ top: box.top, left: box.left }}
              className="pointer-events-none fixed z-[70] -translate-x-[calc(100%+0.55rem)] -translate-y-1/2 whitespace-nowrap rounded-[var(--radius-sm)] bg-ink px-2.5 py-1.5 text-xs font-medium text-white shadow-md"
            >
              {label}
              <span className="absolute top-1/2 right-0 translate-x-full -translate-y-1/2 border-y-[5px] border-l-[6px] border-y-transparent border-l-ink" />
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}

function NavLeaf({
  item,
  collapsed,
  hrefs,
  onNavigate,
}: {
  item: MenuItem;
  collapsed: boolean;
  hrefs: string[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const active = isActive(pathname, item.href, hrefs);
  const link = (
    <Link
      href={item.href ?? "#"}
      onClick={onNavigate}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        "flex min-h-[var(--touch)] items-center gap-3 rounded-[var(--radius-md)] px-3 text-sm transition-colors duration-[var(--duration-fast)]",
        active ? "bg-accent-soft text-accent-ink" : "text-ink-muted hover:bg-surface-muted hover:text-ink",
        collapsed && "justify-center px-0",
      )}
    >
      <Icon name={item.icon as IconName} className="size-6" />
      {!collapsed ? <span className="truncate">{item.label}</span> : null}
    </Link>
  );

  if (!collapsed) return link;
  return (
    <IconTip label={item.label} className="block">
      {link}
    </IconTip>
  );
}

function NavGroup({
  item,
  collapsed,
  hrefs,
  onNavigate,
}: {
  item: MenuItem;
  collapsed: boolean;
  hrefs: string[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const childActive = item.children?.some((child) => isActive(pathname, child.href, hrefs));
  const [open, setOpen] = useState(Boolean(childActive));

  if (!item.children?.length) return <NavLeaf item={item} collapsed={collapsed} hrefs={hrefs} onNavigate={onNavigate} />;

  if (collapsed) {
    return (
      <div className="grid gap-1">
        {item.children.map((child) => (
          <NavLeaf key={child.id} item={child} collapsed hrefs={hrefs} onNavigate={onNavigate} />
        ))}
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex min-h-[var(--touch)] w-full items-center gap-3 rounded-[var(--radius-md)] px-3 text-sm",
          childActive ? "text-accent-ink" : "text-ink-muted hover:bg-surface-muted hover:text-ink",
        )}
      >
        <Icon name={item.icon as IconName} className="size-6" />
        <span className="flex-1 truncate text-right">{item.label}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} className="inline-flex">
          <Icon name="chevron" className="size-4" />
        </motion.span>
      </button>
      <Collapse open={open}>
        <div className="mt-1 mr-4 grid gap-1 border-r border-border pr-2">
          {item.children.map((child) => (
            <NavLeaf key={child.id} item={child} collapsed={false} hrefs={hrefs} onNavigate={onNavigate} />
          ))}
        </div>
      </Collapse>
    </div>
  );
}

export function Sidebar({
  items,
  buildingName,
  userName,
  collapsed,
  mobileOpen,
  onCloseMobile,
  onToggleCollapsed,
}: {
  items: MenuItem[];
  buildingName: string;
  userName: string;
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onToggleCollapsed: () => void;
}) {
  const reduce = useSafeReducedMotion();
  const hrefs = collectHrefs(items);
  const desktopWidth = collapsed ? "var(--sidebar-collapsed)" : "var(--sidebar-width)";
  const account = items.find((item) => item.id === "account");
  const menu = items.filter((item) => item.id !== "account");

  const body = (
    <div className="flex h-full flex-col">
      <div className={cn("flex items-center gap-3 px-3 py-4", collapsed && "justify-center px-2")}>
        <div className="flex size-10 items-center justify-center rounded-2xl bg-accent text-white shadow-sm">
          <Icon name="building" className="size-5" />
        </div>
        {!collapsed ? (
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-ink">{faDigits(buildingName)}</p>
            <p className="truncate text-xs text-ink-faint">{userName}</p>
          </div>
        ) : null}
      </div>
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-2">
        {menu.map((item) => (
          <NavGroup key={item.id} item={item} collapsed={collapsed} hrefs={hrefs} onNavigate={onCloseMobile} />
        ))}
      </nav>
      {account ? (
        <div className="shrink-0 border-t border-border px-2 py-2">
          <NavGroup item={account} collapsed={collapsed} hrefs={hrefs} onNavigate={onCloseMobile} />
        </div>
      ) : null}
    </div>
  );

  const collapseLabel = collapsed ? "باز کردن منو" : "جمع کردن منو";

  return (
    <>
      <motion.div
        className={cn(
          "fixed inset-0 z-40 bg-ink/30 backdrop-blur-sm print:hidden lg:hidden",
          mobileOpen ? "pointer-events-auto" : "pointer-events-none",
        )}
        animate={{ opacity: mobileOpen ? 1 : 0 }}
        transition={{ duration: reduce ? 0 : 0.25 }}
        onClick={onCloseMobile}
      />
      <motion.aside
        className="fixed inset-y-0 right-0 z-50 w-[min(18rem,88vw)] border-l border-border bg-surface shadow-lg print:hidden lg:hidden"
        initial={false}
        animate={{ x: mobileOpen ? 0 : "110%" }}
        transition={{ duration: reduce ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="flex justify-start p-2">
          <Button variant="ghost" size="sm" onClick={onCloseMobile} aria-label="بستن منو">
            <Icon name="close" />
          </Button>
        </div>
        {body}
      </motion.aside>
      <motion.div
        className="sticky top-0 z-20 hidden h-dvh shrink-0 print:hidden lg:block"
        initial={false}
        animate={{ width: desktopWidth }}
        transition={{ duration: reduce ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
      >
        <aside className="h-full overflow-hidden border-l border-border bg-surface">{body}</aside>
        <IconTip label={collapseLabel} className="absolute top-1/2 left-0 z-10 -translate-x-1/2 -translate-y-1/2">
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapseLabel}
            aria-expanded={!collapsed}
            className="flex size-10 items-center justify-center rounded-full bg-accent text-white shadow-lg ring-4 ring-canvas transition-colors duration-[var(--duration-fast)] hover:bg-accent-deep"
          >
            <Icon name={collapsed ? "sidebarOpen" : "sidebarClose"} className="size-4" />
          </button>
        </IconTip>
      </motion.div>
    </>
  );
}
