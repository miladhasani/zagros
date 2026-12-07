import { PeriodActions } from "@/components/organisms/PeriodActions";
import { PeriodPayments, type PeriodPaymentRow } from "@/components/organisms/PeriodPayments";
import { StatusBadge } from "@/components/organisms/DataTable";
import { PageHeader } from "@/components/molecules";
import { scopedUnitIds } from "@/lib/access";
import { moneyNumber } from "@/lib/format";
import { isBeforeAzar1405, periodLabel } from "@/lib/jalali";
import { prisma } from "@/lib/prisma";
import { userWithAccess } from "@/lib/session";
import type { FundType } from "@prisma/client";

export async function StatementScreen({
  fund,
  title,
  description,
}: {
  fund: FundType;
  title: string;
  description: string;
}) {
  const { access, building } = await userWithAccess();
  const currency = building?.currency ?? "تومان";
  const ids = scopedUnitIds(access);
  const periods = await prisma.billingPeriod.findMany({
    where: { fund },
    orderBy: [{ jalaliYear: "desc" }, { jalaliMonth: "desc" }],
    include: {
      charges: {
        where: ids ? { unitId: { in: ids } } : undefined,
        select: { total: true },
      },
    },
  });
  const listed = periods.filter(
    (period) => !isBeforeAzar1405(period.jalaliYear, period.jalaliMonth),
  );
  const latest = listed[0];
  const payments = latest
    ? await prisma.payment.findMany({
        where: {
          fund,
          periodId: latest.id,
          ...(ids ? { unitId: { in: ids } } : {}),
        },
        orderBy: { createdAt: "desc" },
        include: { unit: { select: { number: true } } },
      })
    : [];
  const paymentRows: PeriodPaymentRow[] = payments.map((payment) => ({
    id: payment.id,
    unitId: payment.unitId,
    unitNumber: payment.unit.number,
    amount: moneyNumber(payment.amount),
    paidAt: payment.paidAt.toISOString(),
    recordedAt: payment.createdAt.toISOString(),
    method: payment.method,
    note: payment.note,
    receiptPath: payment.receiptPath,
  }));
  const units = await prisma.unit.findMany({
    where: ids ? { id: { in: ids } } : undefined,
    orderBy: { number: "asc" },
    select: { id: true, number: true },
  });
  const issuedTotal = latest
    ? latest.charges.reduce((sum, charge) => sum + moneyNumber(charge.total), 0)
    : 0;
  const paidTotal = paymentRows.reduce((sum, payment) => sum + payment.amount, 0);

  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={
          access.isStaff ? (
            <PeriodActions fund={fund} periodId={latest?.id} status={latest?.status} />
          ) : undefined
        }
      />
      <div className="grid gap-4">
        {latest ? null : (
          <p className="rounded-[var(--radius-lg)] border border-dashed border-border-strong bg-surface-muted px-6 py-10 text-center text-ink-muted">
            هنوز دوره‌ای ساخته نشده است. ماه را انتخاب کنید و دوره را بسازید.
          </p>
        )}

        {access.isStaff ? (
          <PeriodPayments
            payments={paymentRows}
            units={units}
            fund={fund}
            periodId={latest?.id}
            periodLabel={latest ? periodLabel(latest.jalaliYear, latest.jalaliMonth) : null}
            currency={currency}
            issuedTotal={latest ? issuedTotal : null}
            paidTotal={latest ? paidTotal : null}
          />
        ) : null}

        {listed.length > 1 ? (
          <section>
            <h2 className="mb-3 font-semibold text-ink">دوره‌های قبلی</h2>
            <ul className="divide-y divide-border overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
              {listed.slice(1).map((period) => (
                <li key={period.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="font-medium text-ink">
                    {periodLabel(period.jalaliYear, period.jalaliMonth)}
                  </span>
                  <StatusBadge status={period.status} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
