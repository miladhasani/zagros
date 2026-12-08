"use server";

import { unlink } from "fs/promises";
import { revalidatePath } from "next/cache";
import { isValidIranianIban, normalizeIban } from "@/lib/building-accounts";
import { writeAudit } from "@/lib/audit";
import { resolveUpload, saveUpload } from "@/lib/files";
import { parseJalaliDate } from "@/lib/jalali";
import { normalizeIranianMobile, normalizeLandline, toLatinDigits } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import {
  isValidCardNumber,
  isValidNationalId,
  sanitizeCardNumberInput,
  sanitizeNationalIdInput,
} from "@/lib/user";

function revalidatePersonnel() {
  revalidatePath("/panel/settings/personnel");
  revalidatePath("/panel/settings/lists");
}

async function removeStoredFile(rel: string) {
  try {
    await unlink(resolveUpload(rel));
  } catch {
    // The database row is the source of truth if the file is already gone.
  }
}

function readPhone(raw: string, label: string) {
  const text = raw.trim();
  if (!text) return { value: "" };
  const mobile = normalizeIranianMobile(text);
  if (mobile) return { value: mobile };
  const landline = normalizeLandline(text);
  if (landline) return { value: landline };
  return { value: "", error: `${label} معتبر نیست` };
}

function readFields(formData: FormData) {
  const firstName = String(formData.get("firstName") ?? "").trim().slice(0, 80);
  const lastName = String(formData.get("lastName") ?? "").trim().slice(0, 80);
  const address = String(formData.get("address") ?? "").trim().slice(0, 1000);
  const insuranceNumber = toLatinDigits(String(formData.get("insuranceNumber") ?? ""))
    .replace(/\D/g, "")
    .slice(0, 20);
  const nationalId = sanitizeNationalIdInput(String(formData.get("nationalId") ?? ""));
  if (nationalId && !isValidNationalId(nationalId)) return { error: "کد ملی معتبر نیست" };

  const birthdayRaw = String(formData.get("birthday") ?? "").trim();
  const birthday = birthdayRaw ? parseJalaliDate(birthdayRaw) : null;
  if (birthdayRaw && !birthday) return { error: "تاریخ تولد معتبر نیست" };

  const phone1 = readPhone(String(formData.get("phone1") ?? ""), "تلفن ۱");
  if (phone1.error) return { error: phone1.error };
  const phone2 = readPhone(String(formData.get("phone2") ?? ""), "تلفن ۲");
  if (phone2.error) return { error: phone2.error };

  const cardNumber = sanitizeCardNumberInput(String(formData.get("cardNumber") ?? ""));
  if (cardNumber && !isValidCardNumber(cardNumber)) return { error: "شماره کارت باید ۱۶ رقم معتبر باشد" };
  const iban = normalizeIban(String(formData.get("iban") ?? ""));
  if (iban && !isValidIranianIban(iban)) return { error: "شماره شبا معتبر نیست" };

  return {
    data: {
      firstName,
      lastName,
      birthday,
      nationalId,
      insuranceNumber,
      phone1: phone1.value,
      phone2: phone2.value,
      address,
      cardNumber,
      iban,
    },
  };
}

function pendingDocuments(formData: FormData) {
  const files = formData.getAll("document");
  const kinds = formData.getAll("documentKind").map((value) => String(value).trim());
  const pending: { file: File; kindId: string }[] = [];
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    const kindId = kinds[index] ?? "";
    const hasFile = file instanceof File && file.size > 0;
    if (!hasFile && !kindId) continue;
    if (!hasFile || !(file instanceof File)) return { error: "برای نوع مدرک، فایل را هم انتخاب کنید" };
    pending.push({ file, kindId });
  }
  return { pending };
}

async function assertKinds(ids: string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return null;
  const found = await prisma.documentKind.findMany({ where: { id: { in: unique } }, select: { id: true } });
  if (found.length !== unique.length) return "نوع مدرک معتبر نیست";
  return null;
}

export async function savePersonnelAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const parsed = readFields(formData);
  if ("error" in parsed && parsed.error) return { error: parsed.error };
  if (!("data" in parsed) || !parsed.data) return { error: "اطلاعات همکار نامعتبر است" };

  const uploaded = pendingDocuments(formData);
  if ("error" in uploaded && uploaded.error) return { error: uploaded.error };
  const pending = uploaded.pending ?? [];

  const id = String(formData.get("id") ?? "").trim();
  const keepIds = formData.getAll("keepDocument").map((value) => String(value));
  const existingKinds = formData.getAll("existingKind").map((value) => String(value).trim());
  const kindByDocument = new Map<string, string>();
  keepIds.forEach((documentId, index) => kindByDocument.set(documentId, existingKinds[index] ?? ""));

  const current = id
    ? await prisma.personnel.findUnique({
        where: { id },
        include: { documents: true },
      })
    : null;
  if (id && !current) return { error: "همکار یافت نشد" };

  const kindError = await assertKinds([...pending.map((item) => item.kindId), ...kindByDocument.values()]);
  if (kindError) return { error: kindError };

  const savedFiles: { rel: string; fileName: string; kindId: string }[] = [];
  for (const item of pending) {
    const saved = await saveUpload(item.file, "personnel");
    savedFiles.push({ rel: saved.rel, fileName: saved.fileName, kindId: item.kindId });
  }

  const documentData = savedFiles.map((file) => ({
    filePath: file.rel,
    fileName: file.fileName,
    kindId: file.kindId || null,
  }));

  if (!current) {
    const created = await prisma.personnel.create({
      data: { ...parsed.data, documents: { create: documentData } },
      include: { documents: { select: { fileName: true, kindId: true } } },
    });
    await writeAudit({
      actorId: actor.id,
      action: "create",
      entity: "Personnel",
      entityId: created.id,
      after: { ...parsed.data, birthday: parsed.data.birthday?.toISOString() ?? null, documents: created.documents },
    });
    revalidatePersonnel();
    return { ok: true };
  }

  const keep = new Set(keepIds);
  const removed = current.documents.filter((document) => !keep.has(document.id));
  const kept = current.documents.filter((document) => keep.has(document.id));

  await prisma.$transaction(async (tx) => {
    await tx.personnel.update({ where: { id }, data: parsed.data });
    if (removed.length) {
      await tx.personnelDocument.deleteMany({ where: { id: { in: removed.map((document) => document.id) } } });
    }
    for (const document of kept) {
      const kindId = kindByDocument.get(document.id) ?? "";
      if ((document.kindId ?? "") !== kindId) {
        await tx.personnelDocument.update({
          where: { id: document.id },
          data: { kindId: kindId || null },
        });
      }
    }
    if (documentData.length) {
      await tx.personnelDocument.createMany({
        data: documentData.map((document) => ({ ...document, personnelId: id })),
      });
    }
  });

  await Promise.all(removed.map((document) => removeStoredFile(document.filePath)));
  await writeAudit({
    actorId: actor.id,
    action: "update",
    entity: "Personnel",
    entityId: id,
    before: {
      firstName: current.firstName,
      lastName: current.lastName,
      documents: current.documents.map((document) => document.fileName),
    },
    after: {
      ...parsed.data,
      birthday: parsed.data.birthday?.toISOString() ?? null,
      documents: [...kept.map((document) => document.fileName), ...savedFiles.map((file) => file.fileName)],
    },
  });
  revalidatePersonnel();
  return { ok: true };
}

export async function deletePersonnelAction(id: string) {
  const actor = await requireAdmin();
  const current = await prisma.personnel.findUnique({
    where: { id },
    include: { documents: true },
  });
  if (!current) return { error: "همکار یافت نشد" };
  await prisma.personnel.delete({ where: { id } });
  await Promise.all(current.documents.map((document) => removeStoredFile(document.filePath)));
  await writeAudit({
    actorId: actor.id,
    action: "delete",
    entity: "Personnel",
    entityId: id,
    before: { firstName: current.firstName, lastName: current.lastName },
  });
  revalidatePersonnel();
  return { ok: true };
}

export async function createDocumentKindAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "نام نوع مدرک را وارد کنید" };
  const exists = await prisma.documentKind.findUnique({ where: { name } });
  if (exists) {
    if (!exists.isActive) {
      await prisma.documentKind.update({ where: { id: exists.id }, data: { isActive: true } });
      await writeAudit({
        actorId: actor.id,
        action: "update",
        entity: "DocumentKind",
        entityId: exists.id,
        after: { name, isActive: true },
      });
      revalidatePersonnel();
      return { ok: true };
    }
    return { error: "این نوع مدرک از قبل وجود دارد" };
  }
  const last = await prisma.documentKind.aggregate({ _max: { sortOrder: true } });
  const created = await prisma.documentKind.create({
    data: { name, sortOrder: (last._max.sortOrder ?? 0) + 1 },
  });
  await writeAudit({
    actorId: actor.id,
    action: "create",
    entity: "DocumentKind",
    entityId: created.id,
    after: { name },
  });
  revalidatePersonnel();
  return { ok: true };
}

export async function renameDocumentKindAction(formData: FormData) {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!id || !name) return { error: "نام نوع مدرک را وارد کنید" };
  const current = await prisma.documentKind.findUnique({ where: { id } });
  if (!current) return { error: "نوع مدرک یافت نشد" };
  const clash = await prisma.documentKind.findFirst({ where: { name, NOT: { id } } });
  if (clash) return { error: "نوع دیگری با این نام وجود دارد" };
  if (current.name !== name) {
    await prisma.documentKind.update({ where: { id }, data: { name } });
    await writeAudit({
      actorId: actor.id,
      action: "update",
      entity: "DocumentKind",
      entityId: id,
      before: { name: current.name },
      after: { name },
    });
  }
  revalidatePersonnel();
  return { ok: true };
}

export async function deleteDocumentKindAction(id: string) {
  const actor = await requireAdmin();
  const current = await prisma.documentKind.findUnique({
    where: { id },
    include: { _count: { select: { documents: true } } },
  });
  if (!current) return { error: "نوع مدرک یافت نشد" };
  if (current._count.documents > 0) {
    await prisma.documentKind.update({ where: { id }, data: { isActive: false } });
    await writeAudit({
      actorId: actor.id,
      action: "update",
      entity: "DocumentKind",
      entityId: id,
      after: { isActive: false },
    });
  } else {
    await prisma.documentKind.delete({ where: { id } });
    await writeAudit({ actorId: actor.id, action: "delete", entity: "DocumentKind", entityId: id });
  }
  revalidatePersonnel();
  return { ok: true };
}

export async function restoreDocumentKindAction(id: string) {
  const actor = await requireAdmin();
  await prisma.documentKind.update({ where: { id }, data: { isActive: true } });
  await writeAudit({
    actorId: actor.id,
    action: "update",
    entity: "DocumentKind",
    entityId: id,
    after: { isActive: true },
  });
  revalidatePersonnel();
  return { ok: true };
}
