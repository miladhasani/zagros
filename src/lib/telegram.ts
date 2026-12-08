import { randomBytes } from "crypto";
import { FundType, PeriodStatus } from "@prisma/client";
import { readPaymentAccounts } from "@/lib/building-accounts";
import { faDigits, faMoney, moneyNumber } from "@/lib/format";
import { currentJalali, jalaliParts, periodLabel } from "@/lib/jalali";
import { prisma } from "@/lib/prisma";
import { toLatinDigits } from "@/lib/phone";
import { formatCardNumber } from "@/lib/user";

export type TelegramBotSettings = {
  enabled: boolean;
  token: string;
  username: string;
  webhookSecret: string;
  publicUrl: string;
};

const HELP = [
  "دستورها:",
  "/charge شماره واحد",
  "بدهی شارژ تا پایان ماه جاری و شماره کارت واریز",
  "",
  "/reserve شماره واحد",
  "بدهی صندوق ذخیره تا پایان ماه جاری و شماره کارت واریز",
].join("\n");

export function readTelegramBot(settings: unknown): TelegramBotSettings {
  const row = record(record(settings).telegram);
  return {
    enabled: row.enabled === true,
    token: text(row.token),
    username: text(row.username),
    webhookSecret: text(row.webhookSecret),
    publicUrl: text(row.publicUrl),
  };
}

export function newWebhookSecret() {
  return randomBytes(24).toString("hex");
}

export function parseBotCommand(raw: string) {
  const match = raw.trim().match(/^\/([A-Za-z_]+)(?:@[A-Za-z0-9_]+)?(?:\s+([\s\S]+))?$/);
  if (!match) return null;
  return { command: match[1].toLowerCase(), arg: (match[2] ?? "").trim() };
}

export function isTelegramToken(token: string) {
  return /^\d+:[A-Za-z0-9_-]{20,}$/.test(token);
}

export function normalizePublicUrl(raw: string) {
  return raw.trim().replace(/\/+$/, "");
}

type TelegramOk<T> = { ok: true; result: T };
type TelegramFail = { ok: false; description: string };

export async function telegramCall<T>(token: string, method: string, body?: Record<string, unknown>): Promise<TelegramOk<T> | TelegramFail> {
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    const data = (await response.json()) as { ok?: boolean; result?: T; description?: string };
    if (!data.ok) return { ok: false, description: data.description || "تلگرام درخواست را نپذیرفت" };
    return { ok: true, result: data.result as T };
  } catch {
    return { ok: false, description: "ارتباط با تلگرام برقرار نشد" };
  }
}

export async function answerCommand(raw: string) {
  const parsed = parseBotCommand(raw);
  if (!parsed) return null;
  if (parsed.command === "start" || parsed.command === "help") return HELP;
  if (parsed.command === "charge") return fundReply(FundType.OPERATING, parsed.arg);
  if (parsed.command === "reserve") return fundReply(FundType.RESERVE, parsed.arg);
  return HELP;
}

async function fundReply(fund: FundType, arg: string) {
  const example = fund === FundType.OPERATING ? "/charge ۱۰۱" : "/reserve ۱۰۱";
  const key = unitKey(arg);
  if (!key) return `شماره واحد را بنویسید.\nمثال: ${example}`;

  const units = await prisma.unit.findMany({ select: { id: true, number: true } });
  const matches = units.filter((unit) => unitKey(unit.number) === key);
  const exact = matches.find((unit) => toLatinDigits(unit.number).replace(/\D/g, "") === toLatinDigits(arg).match(/\d+/)?.[0]);
  const unit = exact ?? matches[0];
  if (!unit) return `واحدی با شماره ${faDigits(key)} پیدا نشد.`;

  const now = currentJalali();
  const building = await prisma.building.findFirst();
  const currency = building?.currency || "تومان";
  const accounts = readPaymentAccounts(building?.settings);
  const card = fund === FundType.OPERATING ? accounts.operating.cardNumber : accounts.reserve.cardNumber;
  const fundName = fund === FundType.OPERATING ? "شارژ" : "صندوق ذخیره";

  const [charges, payments] = await Promise.all([
    prisma.unitCharge.findMany({
      where: {
        unitId: unit.id,
        period: {
          fund,
          status: { in: [PeriodStatus.ISSUED, PeriodStatus.CLOSED] },
          OR: [
            { jalaliYear: { lt: now.year } },
            { jalaliYear: now.year, jalaliMonth: { lte: now.month } },
          ],
        },
      },
      select: { total: true },
    }),
    prisma.payment.findMany({
      where: { unitId: unit.id, fund },
      select: { amount: true, paidAt: true },
    }),
  ]);

  const charged = charges.reduce((sum, row) => sum + moneyNumber(row.total), 0);
  const paid = payments.reduce((sum, row) => {
    const paidAt = jalaliParts(row.paidAt);
    if (paidAt.year > now.year || (paidAt.year === now.year && paidAt.month > now.month)) return sum;
    return sum + moneyNumber(row.amount);
  }, 0);
  const remaining = Math.round(paid - charged);
  const debt = remaining < 0 ? -remaining : 0;
  const credit = remaining > 0 ? remaining : 0;
  const through = periodLabel(now.year, now.month);
  const lines = [
    `واحد ${faDigits(unit.number)}`,
    `بدهی ${fundName} تا پایان ${through}: ${faMoney(debt, currency)}`,
  ];
  if (credit > 0) lines.push(`مانده بستانکار: ${faMoney(credit, currency)}`);
  lines.push(
    card
      ? `شماره کارت واریز ${fundName}: ${formatCardNumber(card)}`
      : `شماره کارت واریز ${fundName} در تنظیمات ساختمان ثبت نشده است.`,
  );
  return lines.join("\n");
}

function unitKey(raw: string) {
  const digits = toLatinDigits(raw).match(/\d+/)?.[0] ?? "";
  if (!digits) return "";
  return digits.replace(/^0+/, "") || "0";
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}
