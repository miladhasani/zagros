"use server";

import { revalidatePath } from "next/cache";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/session";
import {
  isTelegramToken,
  newWebhookSecret,
  normalizePublicUrl,
  readTelegramBot,
  telegramCall,
  type TelegramBotSettings,
} from "@/lib/telegram";

export async function saveTelegramBotAction(_: unknown, formData: FormData) {
  const actor = await requireSuperAdmin();
  const building = await prisma.building.findFirst();
  if (!building) return { error: "ساختمان یافت نشد" };

  const current = readTelegramBot(building.settings);
  const enabled = formData.get("enabled") === "on";
  const publicUrl = normalizePublicUrl(String(formData.get("publicUrl") ?? ""));
  const typedToken = String(formData.get("token") ?? "").trim();
  const token = typedToken || current.token;

  if (typedToken && !isTelegramToken(typedToken)) return { error: "توکن ربات معتبر نیست" };
  if (enabled && !token) return { error: "برای فعال کردن ربات، توکن را وارد کنید" };
  if (enabled && !publicUrl) return { error: "آدرس عمومی سامانه را وارد کنید" };
  if (publicUrl && !/^https:\/\/.+/i.test(publicUrl)) return { error: "آدرس عمومی باید با https شروع شود" };

  let username = current.username;
  if (typedToken) {
    const me = await telegramCall<{ username?: string }>(typedToken, "getMe");
    if (!me.ok) return { error: me.description };
    username = me.result.username ?? "";
  }

  const next: TelegramBotSettings = {
    enabled,
    token,
    username,
    webhookSecret: current.webhookSecret || newWebhookSecret(),
    publicUrl,
  };

  let webhookNote = "";
  if (token && enabled) {
    const hook = await telegramCall(token, "setWebhook", {
      url: `${publicUrl}/api/telegram/webhook`,
      secret_token: next.webhookSecret,
      allowed_updates: ["message"],
    });
    if (!hook.ok) webhookNote = hook.description;
  } else if (token && !enabled) {
    const removed = await telegramCall(token, "deleteWebhook");
    if (!removed.ok) webhookNote = removed.description;
  }

  const settings = {
    ...settingsObject(building.settings),
    telegram: next,
  };
  await prisma.building.update({
    where: { id: building.id },
    data: { settings },
  });
  await writeAudit({
    actorId: actor.id,
    action: "update",
    entity: "TelegramBot",
    entityId: building.id,
    after: { enabled, username, publicUrl, tokenSet: Boolean(token) },
  });
  revalidatePath("/panel/settings/telegram");
  if (webhookNote) return { error: `تنظیمات ذخیره شد، اما اتصال وب‌هوک انجام نشد: ${webhookNote}` };
  return { ok: true };
}

function settingsObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return { ...(value as Record<string, unknown>) };
}
