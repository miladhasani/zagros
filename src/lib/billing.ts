import {
  AmenityType,
  ChargeKind,
  ExpenseKind,
  FundType,
  PeriodStatus,
} from "@prisma/client";
import { moneyNumber } from "@/lib/format";
import { currentJalali } from "@/lib/jalali";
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

  if (period.fund === FundType.RESERVE) {
    const [reserve, storages] = await Promise.all([
      prisma.chargeItem.findFirst({
        where: { kind: ChargeKind.RESERVE, isActive: true },
      }),
      prisma.buildingAmenity.findMany({
        where: { type: AmenityType.STORAGE, unitId: { not: null } },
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
          : levy.catalogItem.name;
      lines.push({
        chargeItemId: levy.catalogItemId,
        label: levy.note ? `${base} — ${levy.note}` : base,
        amount: roundMoney(moneyNumber(levy.amount)),
      });
    }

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
  OCCASIONAL: "شارژ موردی",
  FINE: "جریمه",
};

export type ExpenseInput = { label: string; amount: number };
