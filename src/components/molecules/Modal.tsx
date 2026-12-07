"use client";

import { Button, Icon } from "@/components/atoms";
import { cn } from "@/lib/cn";
import {
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

const FormDialogClose = createContext<(() => void) | null>(null);

export function useDialogDone(onDone?: () => void) {
  const closeDialog = useContext(FormDialogClose);
  return onDone ?? closeDialog ?? undefined;
}

export function Modal({
  open,
  title,
  onClose,
  children,
  size = "lg",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  size?: "md" | "lg";
}) {
  const titleId = useId();
  const [mounted, setMounted] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCloseRef.current();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center print:hidden">
      <button type="button" className="absolute inset-0 bg-ink/40" aria-label="بستن" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          "relative z-10 max-h-[min(92vh,52rem)] w-full overflow-y-auto rounded-[var(--radius-lg)] border border-border bg-surface p-5 shadow-lg sm:p-6",
          size === "md" ? "max-w-lg" : "max-w-3xl",
        )}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-lg font-semibold text-ink">
            {title}
          </h2>
          <Button
            variant="ghost"
            size="sm"
            className="size-8 min-h-8 px-0"
            aria-label="بستن"
            onClick={onClose}
          >
            <Icon name="close" className="size-4" />
          </Button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function AddButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <Button onClick={onClick} disabled={disabled}>
        <Icon name="plus" className="size-4" />
        {label}
      </Button>
    </div>
  );
}

export function FormDialog({
  label,
  title,
  size = "lg",
  children,
}: {
  label: string;
  title: string;
  size?: "md" | "lg";
  children: ReactElement<{ onDone?: () => void }>;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const content =
    isValidElement(children) && typeof children.type === "function"
      ? cloneElement(children, { onDone: close })
      : children;

  return (
    <FormDialogClose.Provider value={close}>
      <AddButton label={label} onClick={() => setOpen(true)} />
      <Modal open={open} title={title} size={size} onClose={close}>
        {content}
      </Modal>
    </FormDialogClose.Provider>
  );
}
