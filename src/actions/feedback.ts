"use server";

import { revalidatePath } from "next/cache";
import { ResidentFeedbackStatus } from "@prisma/client";
import { writeAudit } from "@/lib/audit";
import { getAccess } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireUser } from "@/lib/session";

const SUBJECT_MAX = 120;
const BODY_MAX = 2000;

export async function submitFeedbackAction(_: unknown, formData: FormData) {
  const user = await requireUser();
  const access = getAccess(user);
  if (access.isStaff) return { error: "این بخش برای پیام ساکنان است" };
  if (!access.roles.has("OWNER") && !access.roles.has("TENANT")) {
    return { error: "فقط مالک یا مستاجر می‌تواند پیام بفرستد" };
  }

  const subject = String(formData.get("subject") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  if (!subject) return { error: "موضوع را وارد کنید" };
  if (subject.length > SUBJECT_MAX) return { error: "موضوع حداکثر ۱۲۰ حرف است" };
  if (!body) return { error: "متن پیام را وارد کنید" };
  if (body.length > BODY_MAX) return { error: "متن پیام حداکثر ۲۰۰۰ حرف است" };

  const created = await prisma.residentFeedback.create({
    data: { authorId: user.id, subject, body },
  });
  await writeAudit({
    actorId: user.id,
    action: "submit_feedback",
    entity: "ResidentFeedback",
    entityId: created.id,
    after: { subject },
  });
  revalidatePath("/panel", "layout");
  revalidatePath("/panel/feedback");
  return { ok: true };
}

export async function replyFeedbackAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const reply = String(formData.get("reply") ?? "").trim();
  if (!reply) return { error: "پاسخ را وارد کنید" };
  if (reply.length > BODY_MAX) return { error: "پاسخ حداکثر ۲۰۰۰ حرف است" };

  const existing = await prisma.residentFeedback.findUnique({ where: { id } });
  if (!existing) return { error: "پیام یافت نشد" };

  await prisma.residentFeedback.update({
    where: { id },
    data: {
      reply,
      status: ResidentFeedbackStatus.ANSWERED,
      repliedAt: new Date(),
      reviewerId: actor.id,
    },
  });
  await writeAudit({
    actorId: actor.id,
    action: "reply_feedback",
    entity: "ResidentFeedback",
    entityId: id,
    before: { status: existing.status, reply: existing.reply },
    after: { status: ResidentFeedbackStatus.ANSWERED, reply },
  });
  revalidatePath("/panel", "layout");
  revalidatePath("/panel/feedback");
  return { ok: true };
}
