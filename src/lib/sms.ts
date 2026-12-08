import { FundType, PeriodStatus } from "@prisma/client";
import { readPaymentAccounts } from "@/lib/building-accounts";
import { faDigits, faMoney, moneyNumber } from "@/lib/format";
import { currentJalali, jalaliParts, periodLabel } from "@/lib/jalali";
import { isCurrentRole } from "@/lib/occupancy";
import { normalizeIranianMobile } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { displayName, formatCardNumber } from "@/lib/user";

const BASE = "https://api.iranpayamak.com";

export type SmsSettings = {
  apiKey: string;
  lineNumber: string;
  enabled: boolean;
  chargeTemplate: string;
  reserveTemplate: string;
};

export type SmsReminder = {
  userId: string;
  name: string;
  phone: string;
  unitNumber: string;
  fund: "OPERATING" | "RESERVE";
  debt: number;
  text: string;
  deliverable: boolean;
};

export const DEFAULT_CHARGE_TEMPLATE =
  "{building}: واحد {unit}، بدهی شارژ تا پایان {month} مبلغ {debt} است. کارت واریز: {card}";

export const DEFAULT_RESERVE_TEMPLATE =
  "{building}: واحد {unit}، بدهی صندوق ذخیره تا پایان {month} مبلغ {debt} است. کارت واریز: {card}";

export function readSmsSettings(settings: unknown): SmsSettings {
  const row = record(record(settings).sms);
  return {
    apiKey: text(row.apiKey),
    lineNumber: text(row.lineNumber),
    enabled: row.enabled === true,
    chargeTemplate: text(row.chargeTemplate),
    reserveTemplate: text(row.reserveTemplate),
  };
}

export function fillTemplate(template: string, values: Record<string, string>) {
  return template.replace(/\{([a-z]+)\}/g, (_, key: string) => values[key] ?? "");
}

type SmsOk<T> = { ok: true; data: T };
type SmsFail = { ok: false; description: string };

export async function smsCall<T>(apiKey: string, path: string, init?: { method?: string; body?: unknown }): Promise<SmsOk<T> | SmsFail> {
  try {
    const response = await fetch(`${BASE}${path}`, {
      method: init?.method ?? "GET",
      headers: {
        "Api-Key": apiKey,
        Accept: "application/json",
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
      },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
    const payload = (await response.json().catch(() => null)) as unknown;
    if (!response.ok) return { ok: false, description: messageFrom(payload) || `سرویس پیامک خطا داد (${faDigits(response.status)})` };
    if (isFailureStatus(payload)) return { ok: false, description: messageFrom(payload) || "سرویس پیامک درخواست را نپذیرفت" };
    const data = payload && typeof payload === "object" && "data" in payload ? (payload as { data: T }).data : (payload as T);
    return { ok: true, data };
  } catch {
    return { ok: false, description: "ارتباط با سرویس پیامک برقرار نشد" };
  }
}

export async function smsBalance(apiKey: string) {
  const result = await smsCall<unknown>(apiKey, "/ws/v1/account/balance");
  if (!result.ok) return result;
  const amount = findAmount(result.data);
  return { ok: true as const, amount };
}

export async function sendPeerSms(apiKey: string, lineNumber: string, peers: { text: string; recipients: string[] }[]) {
  const sentIds: string[] = [];
  for (let index = 0; index < peers.length; index += 100) {
    const batch = peers.slice(index, index + 100);
    const result = await smsCall<unknown>(apiKey, "/ws/v1/sms/peer-to-peer", {
      method: "POST",
      body: {
        line_number: lineNumber,
        number_format: "persian",
        peers: batch,
        schedule: null,
      },
    });
    if (!result.ok) return { ok: false as const, description: result.description, sent: sentIds.length };
    sentIds.push(...idsFrom(result.data));
  }
  return { ok: true as const, sent: peers.length, ids: sentIds };
}

export async function buildReminders(funds: FundType[], templates: { charge: string; reserve: string }) {
  const now = currentJalali();
  const building = await prisma.building.findFirst();
  const currency = building?.currency || "تومان";
  const buildingName = building?.name || "ساختمان";
  const accounts = readPaymentAccounts(building?.settings);
  const month = periodLabel(now.year, now.month);
  const units = await prisma.unit.findMany({
    orderBy: { number: "asc" },
    include: {
      occupants: { include: { user: true } },
      charges: {
        where: {
          period: {
            status: { in: [PeriodStatus.ISSUED, PeriodStatus.CLOSED] },
            OR: [{ jalaliYear: { lt: now.year } }, { jalaliYear: now.year, jalaliMonth: { lte: now.month } }],
          },
        },
        include: { period: true },
      },
      payments: true,
    },
  });

  const reminders: SmsReminder[] = [];
  for (const unit of units) {
    for (const fund of funds) {
      const debt = debtOf(unit.charges, unit.payments, fund, now);
      if (debt <= 0) continue;
      const card = fund === FundType.OPERATING ? accounts.operating.cardNumber : accounts.reserve.cardNumber;
      const fundName = fund === FundType.OPERATING ? "شارژ" : "صندوق ذخیره";
      const template = fund === FundType.OPERATING ? templates.charge : templates.reserve;
      const payers = payersFor(unit.occupants, fund);
      for (const person of payers) {
        const phone = normalizeIranianMobile(person.user.phone);
        const name = displayName(person.user);
        reminders.push({
          userId: person.userId,
          name,
          phone: phone ?? "",
          unitNumber: unit.number,
          fund,
          debt,
          text: fillTemplate(template, {
            building: buildingName,
            unit: faDigits(unit.number),
            fund: fundName,
            month,
            debt: faMoney(debt, currency),
            card: card ? formatCardNumber(card) : "ثبت نشده",
            name,
          }).trim(),
          deliverable: Boolean(phone),
        });
      }
    }
  }
  return reminders;
}

function payersFor(
  occupants: { userId: string; role: "OWNER" | "TENANT"; validTo: Date | null; user: { firstName: string; lastName: string; phone: string; isActive: boolean; deletedAt: Date | null } }[],
  fund: FundType,
) {
  const current = occupants.filter((row) => row.user.isActive && isCurrentRole(row));
  if (fund === FundType.RESERVE) return current.filter((row) => row.role === "OWNER");
  const tenants = current.filter((row) => row.role === "TENANT");
  return tenants.length ? tenants : current.filter((row) => row.role === "OWNER");
}

function debtOf(
  charges: { total: Parameters<typeof moneyNumber>[0]; period: { fund: FundType } }[],
  payments: { amount: Parameters<typeof moneyNumber>[0]; fund: FundType; paidAt: Date }[],
  fund: FundType,
  now: { year: number; month: number },
) {
  const charged = charges.filter((row) => row.period.fund === fund).reduce((sum, row) => sum + moneyNumber(row.total), 0);
  const paid = payments
    .filter((row) => row.fund === fund)
    .reduce((sum, row) => {
      const paidAt = jalaliParts(row.paidAt);
      if (paidAt.year > now.year || (paidAt.year === now.year && paidAt.month > now.month)) return sum;
      return sum + moneyNumber(row.amount);
    }, 0);
  const remaining = Math.round(paid - charged);
  return remaining < 0 ? -remaining : 0;
}

function findAmount(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  for (const key of ["balance", "credit", "wallet", "amount", "remain"]) {
    const found = findAmount(row[key]);
    if (found != null) return found;
  }
  for (const nested of Object.values(row)) {
    if (nested && typeof nested === "object") {
      const found = findAmount(nested);
      if (found != null) return found;
    }
  }
  return null;
}

function idsFrom(value: unknown) {
  if (typeof value === "number" || typeof value === "string") return [String(value)];
  if (Array.isArray(value)) return value.flatMap(idsFrom);
  if (value && typeof value === "object" && "id" in value) return [String((value as { id: unknown }).id)];
  return [];
}

function isFailureStatus(payload: unknown) {
  if (!payload || typeof payload !== "object") return false;
  const status = String((payload as { status?: unknown }).status ?? "").toLowerCase();
  if (!status) return false;
  return status !== "success" && status !== "ok" && status !== "true";
}

function messageFrom(payload: unknown) {
  if (!payload || typeof payload !== "object") return "";
  const row = payload as Record<string, unknown>;
  for (const key of ["message", "description", "error"]) {
    if (typeof row[key] === "string" && row[key]) return row[key] as string;
  }
  return "";
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}
