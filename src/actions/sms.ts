"use server";

import { revalidatePath } from "next/cache";
import { FundType } from "@prisma/client";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireSuperAdmin } from "@/lib/session";
import { toLatinDigits } from "@/lib/phone";
import {
  buildReminders,
  DEFAULT_CHARGE_TEMPLATE,
  DEFAULT_RESERVE_TEMPLATE,
  readSmsSettings,
  sendPeerSms,
  smsBalance,
  type SmsSettings,
} from "@/lib/sms";

export async function saveSmsSettingsAction(_: unknown, formData: FormData) {
  const actor = await requireSuperAdmin();
  const building = await prisma.building.findFirst();
  if (!building) return { error: "ساختمان یافت نشد" };

  const current = readSmsSettings(building.settings);
  const typedKey = String(formData.get("apiKey") ?? "").trim();
  const apiKey = typedKey || current.apiKey;
  const lineNumber = toLatinDigits(String(formData.get("lineNumber") ?? "")).replace(/\D/g, "");
  const enabled = formData.get("enabled") === "on";
  const chargeTemplate = String(formData.get("chargeTemplate") ?? "").trim() || DEFAULT_CHARGE_TEMPLATE;
  const reserveTemplate = String(formData.get("reserveTemplate") ?? "").trim() || DEFAULT_RESERVE_TEMPLATE;

  if (enabled && !apiKey) return { error: "برای فعال کردن پیامک، کلید دسترسی را وارد کنید" };
  if (enabled && !lineNumber) return { error: "شماره خط فرستنده را وارد کنید" };
  if (typedKey) {
    const balance = await smsBalance(typedKey);
    if (!balance.ok) return { error: balance.description };
  }

  const next: SmsSettings = { apiKey, lineNumber, enabled, chargeTemplate, reserveTemplate };
  await prisma.building.update({
    where: { id: building.id },
    data: { settings: { ...settingsObject(building.settings), sms: next } },
  });
  await writeAudit({
    actorId: actor.id,
    action: "update",
    entity: "SmsSettings",
    entityId: building.id,
    after: { enabled, lineNumber, keySet: Boolean(apiKey) },
  });
  revalidatePath("/panel/settings/sms");
  return { ok: true };
}

export async function sendReminderSmsAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const building = await prisma.building.findFirst();
  if (!building) return { error: "ساختمان یافت نشد" };
  const settings = readSmsSettings(building.settings);
  if (!settings.enabled || !settings.apiKey || !settings.lineNumber) {
    return { error: "اتصال پیامک هنوز توسط مدیرکل کامل نشده است" };
  }

  const fund = String(formData.get("fund") ?? "");
  const funds =
    fund === "OPERATING" ? [FundType.OPERATING] : fund === "RESERVE" ? [FundType.RESERVE] : fund === "BOTH" ? [FundType.OPERATING, FundType.RESERVE] : [];
  if (!funds.length) return { error: "نوع بدهی را انتخاب کنید" };

  const chargeTemplate = String(formData.get("chargeTemplate") ?? "").trim() || settings.chargeTemplate || DEFAULT_CHARGE_TEMPLATE;
  const reserveTemplate = String(formData.get("reserveTemplate") ?? "").trim() || settings.reserveTemplate || DEFAULT_RESERVE_TEMPLATE;
  const reminders = await buildReminders(funds, { charge: chargeTemplate, reserve: reserveTemplate });
  const ready = reminders.filter((row) => row.deliverable);
  const skipped = reminders.length - ready.length;
  if (!ready.length) return { error: skipped ? "گیرنده‌ای با شماره موبایل معتبر پیدا نشد" : "بدهی قابل یادآوری پیدا نشد" };

  const result = await sendPeerSms(
    settings.apiKey,
    settings.lineNumber,
    ready.map((row) => ({ text: row.text, recipients: [row.phone] })),
  );
  await writeAudit({
    actorId: actor.id,
    action: "send_sms",
    entity: "SmsReminder",
    entityId: building.id,
    after: { fund, requested: ready.length, sent: result.ok ? result.sent : result.sent, skipped },
  });
  revalidatePath("/panel/settings/sms");
  if (!result.ok) {
    return { error: result.sent ? `${result.sent} پیام فرستاده شد و سپس خطا رخ داد: ${result.description}` : result.description };
  }
  return { ok: true, sent: result.sent, skipped };
}

function settingsObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return { ...(value as Record<string, unknown>) };
}
