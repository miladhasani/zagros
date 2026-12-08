import {
  AmenityType,
  ChargeKind,
  ExpenseKind,
  FundType,
  PeriodStatus,
} from "@prisma/client";
import { moneyNumber } from "@/lib/format";
import { currentJalali } from "@/lib/jalali";
import { lateFineAmount, lateFineLabel, readLateFine } from "@/lib/late-fine";
import { prisma } from "@/lib/prisma";

function roundMoney(value: number) {
  return Math.round(value);
}

export function generalChargeShares(input: {
  constantTotal: number;
  variableTotal: number;
  unitCount: number;
  totalPeople: number;
  residentCount: number;
}) {
  const unitCount = Math.max(input.unitCount, 1);
  const constantShare = roundMoney(input.constantTotal / unitCount);
  const perPersonRate = input.totalPeople > 0 ? input.variableTotal / input.totalPeople : 0;
  const variableShare = roundMoney(perPersonRate * input.residentCount);
  return { constantShare, perPersonRate, variableShare, total: constantShare + variableShare };
}

export async function ensureChargeCatalog() {
  const items = await prisma.chargeItem.findMany({ select: { kind: true } });
  if (!items.some((item) => item.kind === ChargeKind.GENERAL)) {
    await prisma.chargeItem.create({
      data: {
        name: "شارژ عمومی",
        kind: ChargeKind.GENERAL,
        fund: FundType.OPERATING,
        method: "EQUAL",
        amount: 0,
        appliesTo: "ALL",
        sortOrder: 1,
      },
    });
  }
  if (!items.some((item) => item.kind === ChargeKind.RESERVE)) {
    await prisma.chargeItem.create({
      data: {
        name: "صندوق ذخیره مالکین",
        kind: ChargeKind.RESERVE,
        fund: FundType.RESERVE,
        method: "EQUAL",
        amount: 0,
        appliesTo: "OWNERS",
        sortOrder: 1,
      },
    });
  }
}

export async function generatePeriodCharges(periodId: string) {
  const period = await prisma.billingPeriod.findUnique({ where: { id: periodId } });
  if (!period) throw new Error("دوره یافت نشد");
  if (period.status !== PeriodStatus.DRAFT) throw new Error("فقط دوره پیش‌نویس قابل تولید است");

  await ensureChargeCatalog();
  const units = await prisma.unit.findMany({ orderBy: { number: "asc" } });
  await prisma.unitCharge.deleteMany({ where: { periodId } });
  const lateFines = await lateFinesForPeriod(period);

  if (period.fund === FundType.RESERVE) {
    const [reserve, storages, reserveLevies] = await Promise.all([
      prisma.chargeItem.findFirst({
        where: { kind: ChargeKind.RESERVE, isActive: true },
      }),
      prisma.buildingAmenity.findMany({
        where: { type: AmenityType.STORAGE, unitId: { not: null } },
      }),
      prisma.occasionalLevy.findMany({
        where: { periodId, catalogItem: { kind: ChargeKind.OCCASIONAL } },
        include: { catalogItem: true },
      }),
    ]);
    const amount = reserve ? roundMoney(moneyNumber(reserve.amount)) : 0;
    for (const unit of units) {
      const lines: { chargeItemId?: string; label: string; amount: number }[] = [];
      if (reserve) {
        lines.push({ chargeItemId: reserve.id, label: reserve.name, amount });
      }
      for (const amenity of storages.filter((row) => row.unitId === unit.id)) {
        lines.push({
          label: `اجاره انباری مشاع — ${amenity.name}`,
          amount: roundMoney(moneyNumber(amenity.monthlyFee)),
        });
      }
      for (const levy of reserveLevies.filter((row) => row.unitId === unit.id)) {
        lines.push({
          chargeItemId: levy.catalogItemId,
          label: oneTimeExpenseLabel(levy.catalogItem.name, levy.note),
          amount: roundMoney(moneyNumber(levy.amount)),
        });
      }
      const reserveFine = lateFines.get(unit.id);
      if (reserveFine) lines.push(reserveFine);
      const total = lines.reduce((sum, line) => sum + line.amount, 0);
      await prisma.unitCharge.create({
        data: {
          unitId: unit.id,
          periodId,
          total,
          lines: lines.length ? { create: lines } : undefined,
        },
      });
    }
    return;
  }

  const [general, amenities, levies] = await Promise.all([
    prisma.chargeItem.findFirst({
      where: { kind: ChargeKind.GENERAL, isActive: true },
      include: { expenses: { orderBy: { sortOrder: "asc" } } },
    }),
    prisma.buildingAmenity.findMany(),
    prisma.occasionalLevy.findMany({
      where: { periodId },
      include: { catalogItem: true },
    }),
  ]);

  const constantTotal =
    general?.expenses
      .filter((row) => row.kind === ExpenseKind.CONSTANT)
      .reduce((sum, row) => sum + moneyNumber(row.amount), 0) ?? 0;
  const variableTotal =
    general?.expenses
      .filter((row) => row.kind === ExpenseKind.VARIABLE)
      .reduce((sum, row) => sum + moneyNumber(row.amount), 0) ?? 0;
  const totalPeople = units.reduce((sum, unit) => sum + unit.residentCount, 0);

  for (const unit of units) {
    const shares = generalChargeShares({
      constantTotal,
      variableTotal,
      unitCount: units.length,
      totalPeople,
      residentCount: unit.residentCount,
    });
    const lines: {
      chargeItemId?: string;
      label: string;
      amount: number;
    }[] = [];

    if (general) {
      lines.push({
        chargeItemId: general.id,
        label: "شارژ عمومی — هزینه‌های ثابت",
        amount: shares.constantShare,
      });
      lines.push({
        chargeItemId: general.id,
        label: "شارژ عمومی — هزینه‌های متغیر",
        amount: shares.variableShare,
      });
    }

    for (const amenity of amenities.filter(
      (row) => row.unitId === unit.id && row.type !== AmenityType.STORAGE,
    )) {
      lines.push({
        label: `${AMENITY_TYPE_LABEL[amenity.type]} اضافه — ${amenity.name}`,
        amount: roundMoney(moneyNumber(amenity.monthlyFee)),
      });
    }

    for (const levy of levies.filter((row) => row.unitId === unit.id)) {
      const base =
        levy.catalogItem.kind === ChargeKind.FINE
          ? `جریمه — ${levy.catalogItem.name}`
          : oneTimeExpenseLabel(levy.catalogItem.name, null);
      lines.push({
        chargeItemId: levy.catalogItemId,
        label: levy.note ? `${base} — ${levy.note}` : base,
        amount: roundMoney(moneyNumber(levy.amount)),
      });
    }

    const operatingFine = lateFines.get(unit.id);
    if (operatingFine) lines.push(operatingFine);

    const total = lines.reduce((sum, line) => sum + line.amount, 0);
    await prisma.unitCharge.create({
      data: {
        unitId: unit.id,
        periodId,
        total,
        lines: { create: lines },
      },
    });
  }
}

async function lateFinesForPeriod(period: {
  fund: FundType;
  jalaliYear: number;
  jalaliMonth: number;
}) {
  const fines = new Map<string, { label: string; amount: number }>();
  const building = await prisma.building.findFirst({ select: { settings: true } });
  const rule =
    period.fund === FundType.RESERVE
      ? readLateFine(building?.settings).reserve
      : readLateFine(building?.settings).operating;
  if (!rule.enabled) return fines;

  const [charges, payments] = await Promise.all([
    prisma.unitCharge.findMany({
      where: {
        period: {
          fund: period.fund,
          status: { in: [PeriodStatus.ISSUED, PeriodStatus.CLOSED] },
          OR: [
            { jalaliYear: { lt: period.jalaliYear } },
            { jalaliYear: period.jalaliYear, jalaliMonth: { lt: period.jalaliMonth } },
          ],
        },
      },
      select: {
        unitId: true,
        total: true,
        period: { select: { jalaliYear: true, jalaliMonth: true } },
      },
    }),
    prisma.payment.findMany({
      where: { fund: period.fund },
      select: { unitId: true, amount: true },
    }),
  ]);

  const byUnit = new Map<string, { charges: { year: number; month: number; amount: number }[]; paid: number }>();
  for (const charge of charges) {
    const row = byUnit.get(charge.unitId) ?? { charges: [], paid: 0 };
    row.charges.push({
      year: charge.period.jalaliYear,
      month: charge.period.jalaliMonth,
      amount: moneyNumber(charge.total),
    });
    byUnit.set(charge.unitId, row);
  }
  for (const payment of payments) {
    const row = byUnit.get(payment.unitId) ?? { charges: [], paid: 0 };
    row.paid += moneyNumber(payment.amount);
    byUnit.set(payment.unitId, row);
  }

  const asOf = { year: period.jalaliYear, month: period.jalaliMonth };
  const label = lateFineLabel(rule.percent);
  for (const [unitId, row] of byUnit) {
    const amount = lateFineAmount({ rule, charges: row.charges, paid: row.paid, asOf });
    if (amount > 0) fines.set(unitId, { label, amount });
  }
  return fines;
}

export function oneTimeExpenseLabel(name: string, note: string | null) {
  return note ? `${name} — ${note}` : name;
}

/** Adds a one-time expense onto one unit for this period only. Draft periods are rebuilt; issued periods gain a single line. */
export async function applyOneTimeExpenseToPeriod(input: {
  periodId: string;
  unitId: string;
  chargeItemId: string;
  label: string;
  amount: number;
}) {
  const period = await prisma.billingPeriod.findUnique({ where: { id: input.periodId } });
  if (!period) throw new Error("دوره یافت نشد");
  if (period.status === PeriodStatus.CLOSED) throw new Error("ماه بسته شده است");
  if (period.status === PeriodStatus.DRAFT) {
    await generatePeriodCharges(input.periodId);
    return;
  }

  const amount = roundMoney(input.amount);
  const charge = await prisma.unitCharge.findUnique({
    where: { unitId_periodId: { unitId: input.unitId, periodId: input.periodId } },
    include: { lines: true },
  });
  if (!charge) {
    await prisma.unitCharge.create({
      data: {
        unitId: input.unitId,
        periodId: input.periodId,
        total: amount,
        lines: {
          create: [{ chargeItemId: input.chargeItemId, label: input.label, amount }],
        },
      },
    });
    return;
  }
  await prisma.unitChargeLine.create({
    data: {
      unitChargeId: charge.id,
      chargeItemId: input.chargeItemId,
      label: input.label,
      amount,
    },
  });
  const total = roundMoney(
    charge.lines.reduce((sum, line) => sum + moneyNumber(line.amount), 0) + amount,
  );
  await prisma.unitCharge.update({ where: { id: charge.id }, data: { total } });
}

/** Drops a one-time expense from the period it was posted to. The levy row must already be gone. */
export async function removeOneTimeExpenseFromPeriod(input: {
  periodId: string;
  unitId: string;
  chargeItemId: string;
}) {
  const period = await prisma.billingPeriod.findUnique({ where: { id: input.periodId } });
  if (!period || period.status === PeriodStatus.CLOSED) return;
  if (period.status === PeriodStatus.DRAFT) {
    await generatePeriodCharges(input.periodId);
    return;
  }
  const charge = await prisma.unitCharge.findUnique({
    where: { unitId_periodId: { unitId: input.unitId, periodId: input.periodId } },
    include: { lines: true },
  });
  if (!charge) return;
  const kept = charge.lines.filter((line) => line.chargeItemId !== input.chargeItemId);
  if (kept.length === charge.lines.length) return;
  await prisma.unitChargeLine.deleteMany({
    where: { unitChargeId: charge.id, chargeItemId: input.chargeItemId },
  });
  const total = roundMoney(kept.reduce((sum, line) => sum + moneyNumber(line.amount), 0));
  await prisma.unitCharge.update({ where: { id: charge.id }, data: { total } });
}

export function monthHasEnded(
  year: number,
  month: number,
  asOf: { year: number; month: number },
) {
  return year < asOf.year || (year === asOf.year && month < asOf.month);
}

/** Unpaid charge from months that have already ended. `paid` retires the oldest month first.
 *  Payments dated in the current month are not part of this balance; pass only earlier payments. */
export function unpaidBeforeCurrentMonth(
  charges: { year: number; month: number; amount: number }[],
  paid: number,
  asOf: { year: number; month: number } = currentJalali(),
) {
  const ordered = [...charges].sort((a, b) => a.year - b.year || a.month - b.month);
  let credit = Math.max(paid, 0);
  let past = 0;
  for (const charge of ordered) {
    const ended = monthHasEnded(charge.year, charge.month, asOf);
    if (charge.amount < 0) {
      if (ended) past += charge.amount;
      continue;
    }
    const applied = Math.min(charge.amount, credit);
    credit -= applied;
    if (ended) past += charge.amount - applied;
  }
  return roundMoney(past);
}

export async function unitBalance(unitId: string, fund: FundType) {
  const charges = await prisma.unitCharge.findMany({
    where: {
      unitId,
      period: { fund, status: { in: [PeriodStatus.ISSUED, PeriodStatus.CLOSED] } },
    },
  });
  const payments = await prisma.payment.findMany({
    where: { unitId, fund },
  });
  const charged = charges.reduce((sum, row) => sum + moneyNumber(row.total), 0);
  const paid = payments.reduce((sum, row) => sum + moneyNumber(row.amount), 0);
  return { charged, paid, remaining: roundMoney(paid - charged) };
}

export const FUND_LABEL: Record<FundType, string> = {
  OPERATING: "شارژ",
  RESERVE: "صندوق ذخیره",
};

export const PERIOD_STATUS_LABEL: Record<PeriodStatus, string> = {
  DRAFT: "پیش‌نویس",
  ISSUED: "صادر شده",
  CLOSED: "بسته",
};

export const AMENITY_TYPE_LABEL: Record<AmenityType, string> = {
  STORAGE: "انباری",
  PARKING: "پارکینگ",
  OTHER: "سایر",
};

export const CHARGE_KIND_LABEL: Record<ChargeKind, string> = {
  GENERAL: "شارژ عمومی",
  RESERVE: "صندوق مالکین",
  OCCASIONAL: "هزینه یک‌باره",
  FINE: "جریمه",
};

export type ExpenseInput = { label: string; amount: number };
