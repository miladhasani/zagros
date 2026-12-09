import type { FundType } from "@prisma/client";

export function fundShortName(fund: FundType) {
  return fund === "RESERVE" ? "صندوق" : "شارژ";
}

export function transferDirection(fromFund: FundType, toFund: FundType) {
  return `از ${fundShortName(fromFund)} به ${fundShortName(toFund)}`;
}

/** Positive when this fund received cash. Omitted from reports when the net is zero. */
export function loanSummaryLine(fund: FundType, net: number) {
  if (!net) return null;
  const other = fund === "RESERVE" ? "شارژ" : "صندوق ذخیره";
  if (net > 0) return { label: `وام گرفته‌شده از ${other}`, amount: net };
  return { label: `وام داده‌شده به ${other}`, amount: -net };
}
