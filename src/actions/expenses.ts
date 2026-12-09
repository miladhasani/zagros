"use server";

import { revalidatePath } from "next/cache";
import { writeAudit } from "@/lib/audit";
import { expenseBasePath, isCargoElevatorName, jalaliParts, parseFund } from "@/lib/expenses";
import { saveUpload } from "@/lib/files";
import { parseMoneyInput } from "@/lib/format";
import { parseJalaliDate } from "@/lib/jalali";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireUser } from "@/lib/session";
import { FundType, PeriodStatus } from "@prisma/client";

function monthIndex(year: number, month: number) {
  return year * 12 + month;
}

function inMonthRange(
  year: number,
  month: number,
  from: { year: number; month: number },
  to: { year: number; month: number },
) {
  const index = monthIndex(year, month);
  return index >= monthIndex(from.year, from.month) && index <= monthIndex(to.year, to.month);
}

export async function loadExpenseLog(input: {
  fund: string;
  fromYear: number;
  fromMonth: number;
  toYear: number;
  toMonth: number;
}) {
  await requireAdmin();
  const fund = parseFund(input.fund);
  if (!fund) return { error: "صندوق نامعتبر است" };
  const from = { year: input.fromYear, month: input.fromMonth };
  const to = { year: input.toYear, month: input.toMonth };
  if (
    !Number.isInteger(from.year) ||
    !Number.isInteger(to.year) ||
    from.month < 1 ||
    from.month > 12 ||
    to.month < 1 ||
    to.month > 12
  ) {
    return { error: "بازه گزارش نامعتبر است" };
  }
  const range = monthIndex(from.year, from.month) <= monthIndex(to.year, to.month) ? { from, to } : { from: to, to: from };

  const [expenses, payments, levies, loan] = await Promise.all([
    prisma.buildingExpense.findMany({
      where: { fund },
      include: { category: true },
      orderBy: { paidAt: "asc" },
    }),
    prisma.payment.findMany({
      where: { fund },
      select: { amount: true, paidAt: true },
    }),
    fund === FundType.OPERATING
      ? prisma.occasionalLevy.findMany({
          include: {
            catalogItem: { select: { name: true } },
            period: { select: { jalaliYear: true, jalaliMonth: true, fund: true } },
          },
        })
      : Promise.resolve([]),
    netLoan(fund, range.from, range.to),
  ]);

  const rows = expenses
    .filter((row) => inMonthRange(row.jalaliYear, row.jalaliMonth, range.from, range.to))
    .sort((a, b) => Number(b.amount) - Number(a.amount) || a.paidAt.getTime() - b.paidAt.getTime());
  const deposited = payments.reduce((sum, row) => {
    const paid = jalaliParts(row.paidAt);
    return inMonthRange(paid.jalaliYear, paid.jalaliMonth, range.from, range.to) ? sum + Number(row.amount) : sum;
  }, 0);
  const cargo =
    fund === FundType.OPERATING
      ? levies.reduce((sum, row) => {
          if (row.period.fund !== FundType.OPERATING || !isCargoElevatorName(row.catalogItem.name)) return sum;
          return inMonthRange(row.period.jalaliYear, row.period.jalaliMonth, range.from, range.to)
            ? sum + Number(row.amount)
            : sum;
        }, 0)
      : null;

  return {
    ok: true as const,
    fromYear: range.from.year,
    fromMonth: range.from.month,
    toYear: range.to.year,
    toMonth: range.to.month,
    deposited,
    cargo,
    loan,
    expenses: rows.map((row) => ({
      id: row.id,
      categoryName: row.category.name,
      description: row.description,
      amount: Number(row.amount),
      paidAt: row.paidAt.toISOString(),
      transactionNumber: row.transactionNumber,
    })),
  };
}

export async function loadAnnualExpenseReport(input: {
  fund: string;
  fromYear: number;
  fromMonth: number;
  toYear: number;
  toMonth: number;
}) {
  await requireUser();
  const fund = parseFund(input.fund);
  if (!fund) return { error: "صندوق نامعتبر است" };
  const from = { year: input.fromYear, month: input.fromMonth };
  const to = { year: input.toYear, month: input.toMonth };
  if (
    !Number.isInteger(from.year) ||
    !Number.isInteger(to.year) ||
    from.month < 1 ||
    from.month > 12 ||
    to.month < 1 ||
    to.month > 12
  ) {
    return { error: "بازه گزارش نامعتبر است" };
  }
  const range = monthIndex(from.year, from.month) <= monthIndex(to.year, to.month) ? { from, to } : { from: to, to: from };

  const [categories, expenses, payments, periods, loan] = await Promise.all([
    prisma.expenseCategory.findMany({ where: { fund } }),
    prisma.buildingExpense.findMany({
      where: { fund },
      select: { categoryId: true, amount: true, jalaliYear: true, jalaliMonth: true },
    }),
    prisma.payment.findMany({
      where: { fund },
      select: { amount: true, paidAt: true },
    }),
    prisma.billingPeriod.findMany({
      where: { fund, status: { in: [PeriodStatus.ISSUED, PeriodStatus.CLOSED] } },
      select: {
        jalaliYear: true,
        jalaliMonth: true,
        charges: { select: { lines: { select: { label: true, amount: true } } } },
      },
    }),
    netLoan(fund, range.from, range.to),
  ]);

  const totals = new Map<string, number>();
  for (const row of expenses) {
    if (!inMonthRange(row.jalaliYear, row.jalaliMonth, range.from, range.to)) continue;
    totals.set(row.categoryId, (totals.get(row.categoryId) ?? 0) + Number(row.amount));
  }

  const deposited = payments.reduce((sum, row) => {
    const paid = jalaliParts(row.paidAt);
    return inMonthRange(paid.jalaliYear, paid.jalaliMonth, range.from, range.to) ? sum + Number(row.amount) : sum;
  }, 0);

  let fines = 0;
  let storage = 0;
  for (const period of periods) {
    if (!inMonthRange(period.jalaliYear, period.jalaliMonth, range.from, range.to)) continue;
    for (const charge of period.charges) {
      for (const line of charge.lines) {
        const amount = Number(line.amount);
        if (line.label.startsWith("جریمه")) fines += amount;
        else if (fund === FundType.RESERVE && line.label.startsWith("اجاره انباری")) storage += amount;
      }
    }
  }

  const rows = categories
    .map((category) => ({
      id: category.id,
      name: category.name,
      description: category.description,
      amount: totals.get(category.id) ?? 0,
    }))
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, "fa"));

  return {
    ok: true as const,
    fromYear: range.from.year,
    fromMonth: range.from.month,
    toYear: range.to.year,
    toMonth: range.to.month,
    deposited,
    fines,
    storage: fund === FundType.RESERVE ? storage : null,
    loan,
    rows,
  };
}

async function netLoan(
  fund: FundType,
  from: { year: number; month: number },
  to: { year: number; month: number },
) {
  const transfers = await prisma.fundTransfer.findMany({
    where: { OR: [{ fromFund: fund }, { toFund: fund }] },
    select: { fromFund: true, toFund: true, amount: true, jalaliYear: true, jalaliMonth: true },
  });
  return transfers.reduce((sum, row) => {
    if (!inMonthRange(row.jalaliYear, row.jalaliMonth, from, to)) return sum;
    const amount = Number(row.amount);
    if (row.toFund === fund) return sum + amount;
    if (row.fromFund === fund) return sum - amount;
    return sum;
  }, 0);
}

function readCategoryDescription(formData: FormData) {
  const description = String(formData.get("description") ?? "").trim();
  if (description.length > 500) return { error: "شرح نوع هزینه حداکثر ۵۰۰ حرف است" };
  return { description };
}

function revalidateExpensePaths() {
  revalidatePath("/panel/charges");
  revalidatePath("/panel/reserve");
  revalidatePath("/panel/settings/lists");
}

export async function createExpenseAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const fund = parseFund(formData.get("fund"));
  const categoryId = String(formData.get("categoryId") ?? "");
  const description = String(formData.get("description") ?? "").trim();
  const amount = parseMoneyInput(String(formData.get("amount") ?? "0"));
  const paidAt = parseJalaliDate(String(formData.get("paidAt") ?? ""));
  const transactionNumber = String(formData.get("transactionNumber") ?? "").trim() || null;
  if (!fund) return { error: "صندوق نامعتبر است" };
  if (!description) return { error: "شرح هزینه را وارد کنید" };
  if (!amount || amount <= 0) return { error: "مبلغ معتبر نیست" };
  if (!paidAt) return { error: "تاریخ پرداخت را انتخاب کنید" };

  const category = await prisma.expenseCategory.findUnique({ where: { id: categoryId } });
  if (!category || !category.isActive || category.fund !== fund) {
    return { error: "نوع هزینه را انتخاب کنید" };
  }

  const file = formData.get("invoice");
  let filePath: string | null = null;
  let fileName: string | null = null;
  if (file instanceof File && file.size > 0) {
    const saved = await saveUpload(file, "expenses");
    filePath = saved.rel;
    fileName = saved.fileName;
  }

  const parts = jalaliParts(paidAt);
  const item = await prisma.buildingExpense.create({
    data: {
      fund,
      categoryId: category.id,
      description,
      amount,
      paidAt,
      transactionNumber,
      jalaliYear: parts.jalaliYear,
      jalaliMonth: parts.jalaliMonth,
      filePath,
      fileName,
      recordedById: actor.id,
    },
  });
  await writeAudit({
    actorId: actor.id,
    action: "create",
    entity: "BuildingExpense",
    entityId: item.id,
    after: { fund, description, amount, ...parts },
  });
  revalidateExpensePaths();
  return { ok: true, year: parts.jalaliYear, month: parts.jalaliMonth, href: expenseBasePath(fund) };
}

export async function updateExpenseAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const id = String(formData.get("expenseId") ?? "");
  const current = id ? await prisma.buildingExpense.findUnique({ where: { id } }) : null;
  if (!current) return { error: "هزینه پیدا نشد" };

  const categoryId = String(formData.get("categoryId") ?? "");
  const description = String(formData.get("description") ?? "").trim();
  const amount = parseMoneyInput(String(formData.get("amount") ?? "0"));
  const paidAt = parseJalaliDate(String(formData.get("paidAt") ?? ""));
  const transactionNumber = String(formData.get("transactionNumber") ?? "").trim() || null;
  if (!description) return { error: "شرح هزینه را وارد کنید" };
  if (!amount || amount <= 0) return { error: "مبلغ معتبر نیست" };
  if (!paidAt) return { error: "تاریخ پرداخت را انتخاب کنید" };

  const category = await prisma.expenseCategory.findUnique({ where: { id: categoryId } });
  if (!category || category.fund !== current.fund) return { error: "نوع هزینه را انتخاب کنید" };
  if (!category.isActive && category.id !== current.categoryId) {
    return { error: "نوع هزینه را انتخاب کنید" };
  }

  const file = formData.get("invoice");
  let filePath = current.filePath;
  let fileName = current.fileName;
  if (file instanceof File && file.size > 0) {
    const saved = await saveUpload(file, "expenses");
    filePath = saved.rel;
    fileName = saved.fileName;
  }

  const parts = jalaliParts(paidAt);
  const item = await prisma.buildingExpense.update({
    where: { id },
    data: {
      categoryId: category.id,
      description,
      amount,
      paidAt,
      transactionNumber,
      jalaliYear: parts.jalaliYear,
      jalaliMonth: parts.jalaliMonth,
      filePath,
      fileName,
    },
  });
  await writeAudit({
    actorId: actor.id,
    action: "update",
    entity: "BuildingExpense",
    entityId: item.id,
    before: {
      categoryId: current.categoryId,
      description: current.description,
      amount: Number(current.amount),
      paidAt: current.paidAt,
    },
    after: { categoryId: category.id, description, amount, ...parts },
  });
  revalidateExpensePaths();
  return { ok: true, year: parts.jalaliYear, month: parts.jalaliMonth, href: expenseBasePath(current.fund) };
}

export async function deleteExpenseAction(id: string) {
  const actor = await requireAdmin();
  await prisma.buildingExpense.delete({ where: { id } });
  await writeAudit({ actorId: actor.id, action: "delete", entity: "BuildingExpense", entityId: id });
  revalidateExpensePaths();
}

export async function createExpenseCategoryAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const fund = parseFund(formData.get("fund"));
  const name = String(formData.get("name") ?? "").trim();
  if (!fund) return { error: "فهرست نامعتبر است" };
  if (!name) return { error: "نام نوع هزینه را وارد کنید" };
  const described = readCategoryDescription(formData);
  if ("error" in described) return described;
  const exists = await prisma.expenseCategory.findFirst({ where: { fund, name } });
  if (exists) {
    if (!exists.isActive) {
      await prisma.expenseCategory.update({
        where: { id: exists.id },
        data: { isActive: true, description: described.description || exists.description },
      });
      await writeAudit({
        actorId: actor.id,
        action: "update",
        entity: "ExpenseCategory",
        entityId: exists.id,
        after: { name, fund, isActive: true },
      });
      revalidateExpensePaths();
      return { ok: true };
    }
    return { error: "این نوع هزینه از قبل وجود دارد" };
  }
  const last = await prisma.expenseCategory.aggregate({
    where: { fund },
    _max: { sortOrder: true },
  });
  const created = await prisma.expenseCategory.create({
    data: { name, description: described.description, fund, sortOrder: (last._max.sortOrder ?? 0) + 1 },
  });
  await writeAudit({
    actorId: actor.id,
    action: "create",
    entity: "ExpenseCategory",
    entityId: created.id,
    after: { name, fund },
  });
  revalidateExpensePaths();
  return { ok: true };
}

export async function renameExpenseCategoryAction(formData: FormData) {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!id || !name) return { error: "نام نوع هزینه را وارد کنید" };
  const described = readCategoryDescription(formData);
  if ("error" in described) return described;
  const current = await prisma.expenseCategory.findUnique({ where: { id } });
  if (!current) return { error: "نوع هزینه یافت نشد" };
  const clash = await prisma.expenseCategory.findFirst({
    where: { fund: current.fund, name, NOT: { id } },
  });
  if (clash) return { error: "نوع دیگری با این نام در همین فهرست وجود دارد" };
  if (current.name !== name || current.description !== described.description) {
    await prisma.expenseCategory.update({
      where: { id },
      data: { name, description: described.description },
    });
    await writeAudit({
      actorId: actor.id,
      action: "update",
      entity: "ExpenseCategory",
      entityId: id,
      before: { name: current.name, description: current.description },
      after: { name, description: described.description },
    });
  }
  revalidateExpensePaths();
  return { ok: true };
}

export async function deleteExpenseCategoryAction(id: string) {
  const actor = await requireAdmin();
  const current = await prisma.expenseCategory.findUnique({
    where: { id },
    include: { _count: { select: { expenses: true } } },
  });
  if (!current) return { error: "نوع هزینه یافت نشد" };
  if (current._count.expenses > 0) {
    await prisma.expenseCategory.update({ where: { id }, data: { isActive: false } });
    await writeAudit({
      actorId: actor.id,
      action: "update",
      entity: "ExpenseCategory",
      entityId: id,
      after: { isActive: false },
    });
  } else {
    await prisma.expenseCategory.delete({ where: { id } });
    await writeAudit({ actorId: actor.id, action: "delete", entity: "ExpenseCategory", entityId: id });
  }
  revalidateExpensePaths();
}

export async function restoreExpenseCategoryAction(id: string) {
  const actor = await requireAdmin();
  await prisma.expenseCategory.update({ where: { id }, data: { isActive: true } });
  await writeAudit({
    actorId: actor.id,
    action: "update",
    entity: "ExpenseCategory",
    entityId: id,
    after: { isActive: true },
  });
  revalidateExpensePaths();
}

export async function createFundTransferAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const direction = String(formData.get("direction") ?? "");
  const fromFund = direction === "to-reserve" ? FundType.OPERATING : direction === "to-operating" ? FundType.RESERVE : null;
  if (!fromFund) return { error: "جهت وام را انتخاب کنید" };
  const toFund = fromFund === FundType.OPERATING ? FundType.RESERVE : FundType.OPERATING;
  const amount = parseMoneyInput(String(formData.get("amount") ?? "0"));
  const paidAt = parseJalaliDate(String(formData.get("paidAt") ?? ""));
  const note = String(formData.get("note") ?? "").trim();
  const transactionNumber = String(formData.get("transactionNumber") ?? "").trim() || null;
  if (!amount || amount <= 0) return { error: "مبلغ معتبر نیست" };
  if (!paidAt) return { error: "تاریخ را انتخاب کنید" };
  if (note.length > 500) return { error: "توضیح حداکثر ۵۰۰ حرف است" };
  const parts = jalaliParts(paidAt);
  const item = await prisma.fundTransfer.create({
    data: {
      fromFund,
      toFund,
      amount,
      paidAt,
      note,
      transactionNumber,
      jalaliYear: parts.jalaliYear,
      jalaliMonth: parts.jalaliMonth,
      recordedById: actor.id,
    },
  });
  await writeAudit({
    actorId: actor.id,
    action: "create",
    entity: "FundTransfer",
    entityId: item.id,
    after: { fromFund, toFund, amount, note, ...parts },
  });
  revalidateExpensePaths();
  return { ok: true as const };
}

export async function deleteFundTransferAction(id: string) {
  const actor = await requireAdmin();
  const current = await prisma.fundTransfer.findUnique({ where: { id } });
  if (!current) return { error: "وام پیدا نشد" };
  await prisma.fundTransfer.delete({ where: { id } });
  await writeAudit({
    actorId: actor.id,
    action: "delete",
    entity: "FundTransfer",
    entityId: id,
    before: {
      fromFund: current.fromFund,
      toFund: current.toFund,
      amount: Number(current.amount),
      paidAt: current.paidAt,
    },
  });
  revalidateExpensePaths();
  return { ok: true as const };
}
