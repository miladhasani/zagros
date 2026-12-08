"use server";

import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { UnitRole } from "@prisma/client";
import { z } from "zod";
import { writeAudit } from "@/lib/audit";
import { syncRoles } from "@/lib/occupancy";
import { randomPassword } from "@/lib/files";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { normalizeIranianMobile } from "@/lib/phone";
import {
  collectLabeledValues,
  displayName,
  isValidNationalId,
  normalizeCardField,
  normalizeNationalId,
} from "@/lib/user";

const userSchema = z.object({
  firstName: z.string().trim(),
  lastName: z.string().trim().min(1, "نام خانوادگی را وارد کنید"),
  nationalId: z.string().optional(),
  isAdmin: z.boolean(),
});

export async function upsertUserAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const parsed = userSchema.safeParse({
    firstName: String(formData.get("firstName") ?? ""),
    lastName: String(formData.get("lastName") ?? ""),
    nationalId: String(formData.get("nationalId") ?? ""),
    isAdmin: formData.get("isAdmin") === "on",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "داده نامعتبر است" };
  }

  const phoneEntries = collectLabeledValues(formData, "phone", "phoneLabel", (raw) => normalizeIranianMobile(raw) ?? "");
  const cardEntries = collectLabeledValues(formData, "cardNumber", "cardLabel", normalizeCardField);
  const phones = phoneEntries.values;
  if (!phones.length) return { error: "حداقل یک شماره موبایل لازم است" };
  const cardNumbers = cardEntries.values;

  const nationalId = normalizeNationalId(parsed.data.nationalId ?? "");
  if (nationalId && !isValidNationalId(nationalId)) {
    return { error: "کد ملی معتبر نیست" };
  }

  const existingPhone = await prisma.user.findFirst({
    where: {
      OR: [{ phone: { in: phones } }, { phones: { hasSome: phones } }],
      ...(id ? { NOT: { id } } : {}),
    },
    select: { id: true, deletedAt: true },
  });
  if (existingPhone?.deletedAt) {
    return { error: "این شماره برای کاربری است که حذف شده. از فهرست حذف‌شده‌ها بازیابی‌اش کنید." };
  }
  if (existingPhone) return { error: "این شماره قبلاً ثبت شده است" };

  if (nationalId) {
    const existingNationalId = await prisma.user.findFirst({
      where: { nationalId, ...(id ? { NOT: { id } } : {}) },
      select: { id: true, deletedAt: true },
    });
    if (existingNationalId?.deletedAt) {
      return { error: "این کد ملی برای کاربری است که حذف شده. از فهرست حذف‌شده‌ها بازیابی‌اش کنید." };
    }
    if (existingNationalId) return { error: "این کد ملی قبلاً ثبت شده است" };
  }

  const ownerUnits = [...new Set(formData.getAll("ownerUnit").map(String).filter(Boolean))];
  const tenantUnits = [...new Set(formData.getAll("tenantUnit").map(String).filter(Boolean))];
  const roleRows = (userId: string) => [
    ...ownerUnits.map((unitId) => ({ userId, unitId, role: UnitRole.OWNER })),
    ...tenantUnits.map((unitId) => ({ userId, unitId, role: UnitRole.TENANT })),
  ];

  if (id) {
    const current = await prisma.user.findUnique({ where: { id } });
    if (!current) return { error: "کاربر یافت نشد" };

    const user = await prisma.user.update({
      where: { id },
      data: {
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        phone: phones[0],
        phones,
        phoneLabels: phoneEntries.labels,
        nationalId,
        cardNumbers,
        cardLabels: cardEntries.labels,
        isAdmin: current.isSuperAdmin ? true : parsed.data.isAdmin,
      },
    });

    await syncRoles({ userId: user.id }, roleRows(user.id));

    await writeAudit({
      actorId: actor.id,
      action: "update",
      entity: "User",
      entityId: user.id,
      before: {
        firstName: current.firstName,
        lastName: current.lastName,
        phone: current.phone,
        phones: current.phones,
        phoneLabels: current.phoneLabels,
        nationalId: current.nationalId,
        cardNumbers: current.cardNumbers,
        cardLabels: current.cardLabels,
        isAdmin: current.isAdmin,
      },
      after: {
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        phones: user.phones,
        phoneLabels: user.phoneLabels,
        nationalId: user.nationalId,
        cardNumbers: user.cardNumbers,
        cardLabels: user.cardLabels,
        isAdmin: user.isAdmin,
      },
    });
    revalidatePath("/panel/settings/users");
    revalidatePath("/panel/settings/units");
    return { ok: true, name: displayName(user) };
  }

  const temp = randomPassword();
  const user = await prisma.user.create({
    data: {
      firstName: parsed.data.firstName,
      lastName: parsed.data.lastName,
      phone: phones[0],
      phones,
      phoneLabels: phoneEntries.labels,
      nationalId,
      cardNumbers,
      cardLabels: cardEntries.labels,
      isAdmin: parsed.data.isAdmin,
      mustSetPassword: true,
      passwordHash: await hash(temp, 10),
    },
  });

  await syncRoles({ userId: user.id }, roleRows(user.id));

  await writeAudit({
    actorId: actor.id,
    action: "create",
    entity: "User",
    entityId: user.id,
    after: {
      phone: user.phone,
      firstName: user.firstName,
      lastName: user.lastName,
      nationalId: user.nationalId,
    },
  });
  revalidatePath("/panel/settings/users");
  revalidatePath("/panel/settings/units");
  return { password: temp, name: displayName(user) };
}

export async function toggleUserAction(userId: string) {
  const actor = await requireAdmin();
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { error: "کاربر یافت نشد" };
  if (user.isSuperAdmin) return { error: "حساب مدیرکل قابل غیرفعال‌سازی نیست" };
  await prisma.user.update({
    where: { id: userId },
    data: { isActive: !user.isActive },
  });
  await writeAudit({
    actorId: actor.id,
    action: "toggle",
    entity: "User",
    entityId: userId,
    before: { isActive: user.isActive },
    after: { isActive: !user.isActive },
  });
  revalidatePath("/panel/settings/users");
}

export async function resetUserPasswordAction(userId: string) {
  const actor = await requireAdmin();
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { error: "کاربر یافت نشد" };
  const temp = randomPassword();
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await hash(temp, 10), mustSetPassword: true },
  });
  await writeAudit({
    actorId: actor.id,
    action: "reset_password",
    entity: "User",
    entityId: userId,
  });
  revalidatePath("/panel/settings/users");
  revalidatePath("/panel/debts");
  return { password: temp, name: displayName(user) };
}

function revalidatePeople() {
  revalidatePath("/panel/settings/users");
  revalidatePath("/panel/settings/units");
  revalidatePath("/panel/debts");
  revalidatePath("/panel/unit/info");
}

export async function softDeleteUserAction(userId: string) {
  const actor = await requireAdmin();
  if (actor.id === userId) return { error: "نمی‌توانید حساب خود را حذف کنید" };
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { error: "کاربر یافت نشد" };
  if (user.isSuperAdmin) return { error: "حساب مدیرکل قابل حذف نیست" };
  if (user.deletedAt) return { error: "این کاربر قبلاً حذف شده است" };

  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { deletedAt: now, isActive: false },
    }),
    prisma.userUnitRole.updateMany({
      where: { userId, validTo: null },
      data: { validTo: now },
    }),
  ]);
  await writeAudit({
    actorId: actor.id,
    action: "soft_delete",
    entity: "User",
    entityId: userId,
    before: { isActive: user.isActive, deletedAt: null },
    after: { isActive: false, deletedAt: now.toISOString() },
  });
  revalidatePeople();
  return { ok: true };
}

export async function restoreUserAction(userId: string) {
  const actor = await requireAdmin();
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { error: "کاربر یافت نشد" };
  if (!user.deletedAt) return { error: "این کاربر حذف نشده است" };

  await prisma.user.update({
    where: { id: userId },
    data: { deletedAt: null, isActive: true },
  });
  await writeAudit({
    actorId: actor.id,
    action: "restore",
    entity: "User",
    entityId: userId,
    after: { deletedAt: null, isActive: true },
  });
  revalidatePeople();
  return { ok: true };
}
