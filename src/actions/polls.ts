"use server";

import { revalidatePath } from "next/cache";
import { PollStatus } from "@prisma/client";
import { writeAudit } from "@/lib/audit";
import { getAccess } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireUser } from "@/lib/session";

const QUESTION_MAX = 200;
const DESCRIPTION_MAX = 2000;
const OPTION_MAX = 120;
const OPTION_LIMIT = 12;

export async function createPollAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const question = String(formData.get("question") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const options = formData
    .getAll("option")
    .map((value) => String(value).trim())
    .filter(Boolean);

  if (!question) return { error: "موضوع نظرسنجی را وارد کنید" };
  if (question.length > QUESTION_MAX) return { error: "موضوع حداکثر ۲۰۰ حرف است" };
  if (description.length > DESCRIPTION_MAX) return { error: "توضیح حداکثر ۲۰۰۰ حرف است" };
  if (options.length < 2) return { error: "حداقل دو گزینه لازم است" };
  if (options.length > OPTION_LIMIT) return { error: "حداکثر ۱۲ گزینه می‌توان تعریف کرد" };
  if (options.some((label) => label.length > OPTION_MAX)) return { error: "هر گزینه حداکثر ۱۲۰ حرف است" };
  if (new Set(options).size !== options.length) return { error: "گزینه‌ها نباید تکراری باشند" };

  const created = await prisma.poll.create({
    data: {
      question,
      description,
      createdById: actor.id,
      options: { create: options.map((label, sortOrder) => ({ label, sortOrder })) },
    },
  });
  await writeAudit({
    actorId: actor.id,
    action: "create_poll",
    entity: "Poll",
    entityId: created.id,
    after: { question, options },
  });
  revalidatePath("/panel/polls");
  return { ok: true };
}

export async function votePollAction(_: unknown, formData: FormData) {
  const user = await requireUser();
  const access = getAccess(user);
  if (!access.roles.has("OWNER") && !access.roles.has("TENANT")) {
    return { error: "فقط مالک یا مستاجر می‌تواند رأی بدهد" };
  }

  const pollId = String(formData.get("pollId") ?? "");
  const optionId = String(formData.get("optionId") ?? "");
  if (!optionId) return { error: "یک گزینه را انتخاب کنید" };

  const poll = await prisma.poll.findUnique({
    where: { id: pollId },
    include: { options: { select: { id: true } } },
  });
  if (!poll) return { error: "نظرسنجی یافت نشد" };
  if (poll.status !== PollStatus.OPEN) return { error: "این نظرسنجی بسته است" };
  if (!poll.options.some((option) => option.id === optionId)) return { error: "گزینه معتبر نیست" };

  await prisma.pollVote.upsert({
    where: { pollId_voterId: { pollId, voterId: user.id } },
    create: { pollId, optionId, voterId: user.id },
    update: { optionId },
  });
  await writeAudit({
    actorId: user.id,
    action: "vote_poll",
    entity: "Poll",
    entityId: pollId,
    after: { optionId },
  });
  revalidatePath("/panel/polls");
  return { ok: true };
}

export async function closePollAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const id = String(formData.get("pollId") ?? "");
  const poll = await prisma.poll.findUnique({ where: { id } });
  if (!poll) return { error: "نظرسنجی یافت نشد" };
  if (poll.status === PollStatus.CLOSED) return { error: "این نظرسنجی بسته شده است" };

  await prisma.poll.update({
    where: { id },
    data: { status: PollStatus.CLOSED, closedAt: new Date() },
  });
  await writeAudit({
    actorId: actor.id,
    action: "close_poll",
    entity: "Poll",
    entityId: id,
    before: { status: poll.status },
    after: { status: PollStatus.CLOSED },
  });
  revalidatePath("/panel/polls");
  return { ok: true };
}
