"use client";

import { Button } from "@/components/atoms/Button";
import { HoverTip } from "@/components/atoms/HoverTip";
import { Icon, type IconName } from "@/components/atoms/Icon";

export function IconAction({
  label,
  icon,
  variant = "outline",
  disabled,
  onClick,
}: {
  label: string;
  icon: IconName;
  variant?: "outline" | "danger" | "secondary";
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <HoverTip label={label}>
      <Button
        type="button"
        variant={variant}
        size="sm"
        className="size-9 min-h-9 px-0"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
      >
        <Icon name={icon} className="size-4" />
      </Button>
    </HoverTip>
  );
}
