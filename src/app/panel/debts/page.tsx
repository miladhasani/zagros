import { PageHeader } from "@/components/molecules";
import { UnitsStatusBoard, type UnitStatusRow } from "@/components/organisms/UnitsStatusBoard";
import { canSeeReserve, scopedUnitIds } from "@/lib/access";
import { AMENITY_TYPE_LABEL, monthHasEnded, unpaidBeforeCurrentMonth } from "@/lib/billing";
import { moneyNumber } from "@/lib/format";
import { isCurrentRole } from "@/lib/occupancy";
import { currentJalali, jalaliParts } from "@/lib/jalali";
import { prisma } from "@/lib/prisma";
import { userWithAccess } from "@/lib/session";
import { PeriodStatus } from "@prisma/client";

export default async function DebtsPage() {
  const { access, building } = await userWithAccess();
  const currency = building?.currency ?? "تومان";
  const ids = scopedUnitIds(access);
  const showReserve = canSeeReserve(access);

  const units = await prisma.unit.findMany({
    where: ids ? { id: { in: ids } } : undefined,
    orderBy: { number: "asc" },
    include: {
      occupants: { include: { user: true } },
      amenities: true,
      charges: {
        where: { period: { status: { in: [PeriodStatus.ISSUED, PeriodStatus.CLOSED] } } },
        include: { period: true },
      },
      payments: true,
    },
  });

  const asOf = currentJalali();
  const rows: UnitStatusRow[] = units.map((unit) => {
    const operatingCharges = unit.charges.filter((row) => row.period.fund === "OPERATING");
    const reserveCharges = unit.charges.filter((row) => row.period.fund === "RESERVE");
    const chargeOps = operatingCharges
      .filter((row) => !monthHasEnded(row.period.jalaliYear, row.period.jalaliMonth, asOf))
      .reduce((sum, row) => sum + moneyNumber(row.total), 0);
    const chargeRes = reserveCharges
      .filter((row) => !monthHasEnded(row.period.jalaliYear, row.period.jalaliMonth, asOf))
      .reduce((sum, row) => sum + moneyNumber(row.total), 0);
    const payOps = unit.payments
      .filter((row) => row.fund === "OPERATING")
      .reduce((sum, row) => sum + moneyNumber(row.amount), 0);
    const payRes = unit.payments
      .filter((row) => row.fund === "RESERVE")
      .reduce((sum, row) => sum + moneyNumber(row.amount), 0);
    const remainingOps =
      payOps - operatingCharges.reduce((sum, row) => sum + moneyNumber(row.total), 0);
    const remainingRes =
      payRes - reserveCharges.reduce((sum, row) => sum + moneyNumber(row.total), 0);
    const pastPay = (fund: "OPERATING" | "RESERVE") =>
      unit.payments
        .filter((row) => row.fund === fund)
        .filter((row) => {
          const paid = jalaliParts(row.paidAt);
          return monthHasEnded(paid.year, paid.month, asOf);
        })
        .reduce((sum, row) => sum + moneyNumber(row.amount), 0);
    const pastOperating = unpaidBeforeCurrentMonth(
      unit.charges
        .filter((row) => row.period.fund === "OPERATING")
        .map((row) => ({
          year: row.period.jalaliYear,
          month: row.period.jalaliMonth,
          amount: moneyNumber(row.total),
        })),
      pastPay("OPERATING"),
      asOf,
    );
    const pastReserve = showReserve
      ? unpaidBeforeCurrentMonth(
          unit.charges
            .filter((row) => row.period.fund === "RESERVE")
            .map((row) => ({
              year: row.period.jalaliYear,
              month: row.period.jalaliMonth,
              amount: moneyNumber(row.total),
            })),
          pastPay("RESERVE"),
          asOf,
        )
      : 0;
    const pastDueOps = -pastOperating;
    const pastDueRes = -pastReserve;
    const lastPaidOps = latestPayment(unit.payments.filter((row) => row.fund === "OPERATING"));
    const lastPaidRes = latestPayment(unit.payments.filter((row) => row.fund === "RESERVE"));

    return {
      id: unit.id,
      number: unit.number,
      floor: unit.floor,
      area: unit.areaM2 != null ? String(unit.areaM2) : null,
      residents: unit.residentCount,
      ownerFirst: namePart(unit.occupants.filter((row) => row.role === "OWNER" && isCurrentRole(row)), "firstName"),
      ownerLast: namePart(unit.occupants.filter((row) => row.role === "OWNER" && isCurrentRole(row)), "lastName"),
      tenantFirst: namePart(unit.occupants.filter((row) => row.role === "TENANT" && isCurrentRole(row)), "firstName"),
      tenantLast: namePart(unit.occupants.filter((row) => row.role === "TENANT" && isCurrentRole(row)), "lastName"),
      tenantCount: unit.occupants.filter((row) => row.role === "TENANT" && isCurrentRole(row)).length,
      parking: unit.parkingCount,
      storage: unit.storageCount,
      amenities: unit.amenities
        .map((row) => `${AMENITY_TYPE_LABEL[row.type]} ${row.name}`.trim())
        .join("، "),
      phones: unit.phoneLines.join("، "),
      notes: unit.notes,
      chargeOps,
      payOps,
      remainingOps,
      chargeRes,
      payRes,
      remainingRes,
      pastDueOps,
      pastDueRes,
      lastPaidOps,
      lastPaidRes,
      electricity: unit.electricityBillId,
      gas: unit.gasBillId,
      water: unit.waterBillId,
      propertyId: unit.propertyId,
      postalCode: unit.postalCode,
    };
  });

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title="وضعیت واحدها"
          description="بدهی پیشین شارژ و بدهی پیشین صندوق جدا می‌مانند. شارژ را ساکن واحد می‌پردازد و صندوق ذخیره را فقط مالک. اگر مالک خودش ساکن باشد هر دو را می‌پردازد."
        />
      </div>
      <UnitsStatusBoard
        rows={rows}
        currency={currency}
        buildingName={building?.name ?? "ساختمان"}
        printedAt={new Date().toISOString()}
        canSeeReserve={showReserve}
      />
    </>
  );
}

function namePart(
  occupants: { user: { firstName: string; lastName: string } }[],
  part: "firstName" | "lastName",
) {
  return occupants
    .map((row) => row.user[part].trim())
    .filter(Boolean)
    .join("، ");
}

function latestPayment(payments: { paidAt: Date }[]) {
  const latest = payments.reduce<Date | null>((current, payment) => {
    if (!current || payment.paidAt > current) return payment.paidAt;
    return current;
  }, null);
  return latest ? latest.toISOString() : null;
}
