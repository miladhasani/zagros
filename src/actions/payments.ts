"use server";

import { FundType, PaymentMethod } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { writeAudit } from "@/lib/audit";
import { saveUpload } from "@/lib/files";
import { parseMoneyInput } from "@/lib/format";
import { parseJalaliDate } from "@/lib/jalali";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";

function revalidatePaymentPaths() {
  revalidatePath("/panel/billing");
  revalidatePath("/panel/billing/reserve");
  revalidatePath("/panel/debts");
  revalidatePath("/panel/charges");
  revalidatePath("/panel/reserve");
  revalidatePath("/panel/unit/charge");
  revalidatePath("/panel/unit/reserve");
}

function paymentFields(formData: FormData) {
  const unitId = String(formData.get("unitId") ?? "");
  const fund = String(formData.get("fund") ?? "OPERATING") as FundType;
  const amount = parseMoneyInput(String(formData.get("amount") ?? "0"));
  const note = String(formData.get("note") ?? "").trim();
  const method = String(formData.get("method") ?? "BANK_TRANSFER") as PaymentMethod;
  const periodId = String(formData.get("periodId") ?? "") || null;
  const paidAt = parseJalaliDate(String(formData.get("paidAt") ?? "")) ?? new Date();
  if (!unitId || !amount || amount <= 0) return { error: "واحد و مبلغ را درست وارد کنید" as const };
  return { unitId, fund, amount, note: note || null, method, periodId, paidAt };
}

async function receiptFrom(formData: FormData) {
  const file = formData.get("receipt");
  if (!(file instanceof File) || file.size <= 0) return null;
  const saved = await saveUpload(file, "receipts");
  return saved.rel;
}

export async function recordPaymentAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const fields = paymentFields(formData);
  if ("error" in fields) return fields;

  const payment = await prisma.payment.create({
    data: {
      unitId: fields.unitId,
      fund: fields.fund,
      amount: fields.amount,
      method: fields.method,
      note: fields.note,
      periodId: fields.periodId,
      receiptPath: await receiptFrom(formData),
      recordedById: actor.id,
      paidAt: fields.paidAt,
      createdAt: new Date(),
    },
  });

  await writeAudit({
    actorId: actor.id,
    action: "create",
    entity: "Payment",
    entityId: payment.id,
    after: { unitId: fields.unitId, amount: fields.amount, fund: fields.fund },
  });
  revalidatePaymentPaths();
  return { ok: true };
}

export async function updatePaymentAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const id = String(formData.get("paymentId") ?? "");
  const current = id ? await prisma.payment.findUnique({ where: { id } }) : null;
  if (!current) return { error: "واریزی پیدا نشد" };
  const fields = paymentFields(formData);
  if ("error" in fields) return fields;
  const receiptPath = (await receiptFrom(formData)) ?? current.receiptPath;

  const payment = await prisma.payment.update({
    where: { id },
    data: {
      unitId: fields.unitId,
      fund: fields.fund,
      amount: fields.amount,
      method: fields.method,
      note: fields.note,
      periodId: fields.periodId,
      receiptPath,
      paidAt: fields.paidAt,
    },
  });

  await writeAudit({
    actorId: actor.id,
    action: "update",
    entity: "Payment",
    entityId: payment.id,
    before: { unitId: current.unitId, amount: Number(current.amount), fund: current.fund },
    after: { unitId: fields.unitId, amount: fields.amount, fund: fields.fund },
  });
  revalidatePaymentPaths();
  return { ok: true };
}

export async function deletePaymentAction(id: string) {
  const actor = await requireAdmin();
  const current = await prisma.payment.findUnique({ where: { id } });
  if (!current) return;
  await prisma.payment.delete({ where: { id } });
  await writeAudit({
    actorId: actor.id,
    action: "delete",
    entity: "Payment",
    entityId: id,
    before: { unitId: current.unitId, amount: Number(current.amount), fund: current.fund },
  });
  revalidatePaymentPaths();
}
