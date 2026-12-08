import { faDigits } from "@/lib/format";
import { isBeforeAzar1405 } from "@/lib/jalali";

export type LateFineRule = {
  enabled: boolean;
  months: number;
  percent: number;
};

export type LateFineSettings = {
  operating: LateFineRule;
  reserve: LateFineRule;
};

export function emptyLateFineRule(): LateFineRule {
  return { enabled: false, months: 2, percent: 10 };
}

export function emptyLateFineSettings(): LateFineSettings {
  return { operating: emptyLateFineRule(), reserve: emptyLateFineRule() };
}

function ruleFrom(value: unknown): LateFineRule {
  const fallback = emptyLateFineRule();
  if (!value || typeof value !== "object" || Array.isArray(value)) return fallback;
  const row = value as { enabled?: unknown; months?: unknown; percent?: unknown };
  const months = Number(row.months);
  const percent = Number(row.percent);
  return {
    enabled: row.enabled === true,
    months: Number.isInteger(months) && months >= 1 && months <= 36 ? months : fallback.months,
    percent: Number.isFinite(percent) && percent > 0 && percent <= 100 ? percent : fallback.percent,
  };
}

export function readLateFine(settings: unknown): LateFineSettings {
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) return emptyLateFineSettings();
  const raw = (settings as { lateFine?: unknown }).lateFine;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return emptyLateFineSettings();
  const row = raw as { operating?: unknown; reserve?: unknown };
  return { operating: ruleFrom(row.operating), reserve: ruleFrom(row.reserve) };
}

export function lateFineLabel(percent: number) {
  const text = Number.isInteger(percent) ? String(percent) : String(Math.round(percent * 100) / 100);
  return `جریمه دیرکرد ${faDigits(text)}٪`;
}

function monthBefore(year: number, month: number, asOf: { year: number; month: number }) {
  return year < asOf.year || (year === asOf.year && month < asOf.month);
}

/** Percent of unpaid debt from months before `asOf`, once that many real months are still unpaid. */
export function lateFineAmount(input: {
  rule: LateFineRule;
  charges: { year: number; month: number; amount: number }[];
  paid: number;
  asOf: { year: number; month: number };
}) {
  const { rule } = input;
  if (!rule.enabled || rule.percent <= 0 || rule.months < 1) return 0;

  const ordered = [...input.charges].sort((a, b) => a.year - b.year || a.month - b.month);
  let credit = Math.max(input.paid, 0);
  let oldDebt = 0;
  let unpaidMonths = 0;
  for (const charge of ordered) {
    if (!monthBefore(charge.year, charge.month, input.asOf)) continue;
    if (charge.amount < 0) {
      oldDebt += charge.amount;
      continue;
    }
    const applied = Math.min(charge.amount, credit);
    credit -= applied;
    const remainder = charge.amount - applied;
    if (remainder <= 0) continue;
    oldDebt += remainder;
    if (!isBeforeAzar1405(charge.year, charge.month)) unpaidMonths += 1;
  }
  oldDebt = Math.round(oldDebt);
  if (oldDebt <= 0 || unpaidMonths < rule.months) return 0;
  return Math.round((oldDebt * rule.percent) / 100);
}
