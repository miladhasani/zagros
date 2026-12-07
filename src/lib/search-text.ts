import { toLatinDigits } from "@/lib/phone";
import { isValidElement, type ReactNode } from "react";

export function normalizeSearch(value: string) {
  return toLatinDigits(value)
    .toLowerCase()
    .replace(/تومان/g, "")
    .replace(/[\s,،\-–—\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
}

export function nodeText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).filter(Boolean).join(" ");
  if (isValidElement(node)) {
    const props = node.props as { children?: ReactNode };
    return nodeText(props.children);
  }
  return "";
}

export function columnIsSearchable(key: string, searchable?: boolean) {
  if (searchable === false) return false;
  if (searchable === true) return true;
  return key !== "actions";
}
