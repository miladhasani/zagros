import { prisma } from "@/lib/prisma";
import { answerCommand, readTelegramBot, telegramCall } from "@/lib/telegram";

export async function POST(request: Request) {
  const building = await prisma.building.findFirst({ select: { settings: true } });
  const settings = readTelegramBot(building?.settings);
  if (!settings.enabled || !settings.token || !settings.webhookSecret) return Response.json({ ok: true });

  const secret = request.headers.get("x-telegram-bot-api-secret-token");
  if (secret !== settings.webhookSecret) return Response.json({ ok: true });

  const update = (await request.json().catch(() => null)) as {
    message?: { text?: string; chat?: { id?: number }; message_id?: number };
  } | null;
  const message = update?.message;
  const text = typeof message?.text === "string" ? message.text : "";
  const chatId = message?.chat?.id;
  if (!text || chatId == null) return Response.json({ ok: true });

  const reply = await answerCommand(text);
  if (reply) {
    await telegramCall(settings.token, "sendMessage", {
      chat_id: chatId,
      text: reply,
      reply_to_message_id: message?.message_id,
    });
  }
  return Response.json({ ok: true });
}
