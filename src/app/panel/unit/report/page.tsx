import { PageHeader } from "@/components/molecules";
import { PrintStamp, UnitReportBar } from "@/components/organisms/UnitReport";
import { canSeeReserve } from "@/lib/access";
import { isCurrentRole } from "@/lib/occupancy";
import { userWithAccess } from "@/lib/session";
import { faDigits, faDate, faMoney, moneyNumber } from "@/lib/format";
import { currentJalali, isBeforeAzar1405, periodLabel } from "@/lib/jalali";
import { prisma } from "@/lib/prisma";
import { toLatinDigits } from "@/lib/phone";
import { displayName } from "@/lib/user";
import {
  buildFundLedger,
  monthIndex,
  monthSpan,
  orderedRange,
  pointFromIndex,
  type LedgerRow,
  type MonthPoint,
} from "@/lib/unit-report";
import { FundType, PeriodStatus } from "@prisma/client";
import { format } from "date-fns-jalali";

const MAX_MONTHS = 48;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function digits(raw: string | undefined) {
  return toLatinDigits(String(raw ?? "")).replace(/\D/g, "");
}

function readYear(raw: string | undefined, fallback: number) {
  const year = Number(digits(raw));
  if (!Number.isInteger(year) || year < 1300 || year > 1500) return fallback;
  return year;
}

function readMonth(raw: string | undefined, fallback: number) {
  const month = Number(digits(raw));
  if (!Number.isInteger(month) || month < 1 || month > 12) return fallback;
  return month;
}

function jalaliMonthOf(date: Date): MonthPoint {
  return { year: Number(format(date, "yyyy")), month: Number(format(date, "M")) };
}

function plainLabel(label: string) {
  return label.replace(/\s*—\s*/g, " - ").replace(/\s+/g, " ").trim();
}

function chargeEntries(
  fund: FundType,
  row: {
    total: { toString(): string } | number | string;
    period: { jalaliYear: number; jalaliMonth: number; notes: string | null };
    lines: { id: string; label: string; amount: { toString(): string } | number | string }[];
  },
) {
  const year = row.period.jalaliYear;
  const month = row.period.jalaliMonth;
  const title = periodLabel(year, month);
  const notes = row.period.notes?.trim();
  if (notes) {
    return [{ year, month, amount: moneyNumber(row.total), label: `${title} - ${plainLabel(notes)}` }];
  }

  const lines = [...row.lines].sort((a, b) => a.id.localeCompare(b.id));
  if (fund === FundType.OPERATING) {
    const general = lines.filter((line) => line.label.startsWith("شارژ عمومی"));
    const rest = lines.filter((line) => !line.label.startsWith("شارژ عمومی"));
    const entries: { year: number; month: number; amount: number; label: string }[] = [];
    const generalAmount = general.reduce((sum, line) => sum + moneyNumber(line.amount), 0);
    if (general.length) {
      if (generalAmount !== 0) entries.push({ year, month, amount: generalAmount, label: `شارژ ${title}` });
    } else if (!rest.length) {
      entries.push({ year, month, amount: moneyNumber(row.total), label: `شارژ ${title}` });
    }
    for (const line of rest) {
      const amount = moneyNumber(line.amount);
      if (amount === 0) continue;
      entries.push({ year, month, amount, label: `${title} - ${plainLabel(line.label)}` });
    }
    if (!entries.length) entries.push({ year, month, amount: moneyNumber(row.total), label: `شارژ ${title}` });
    return entries;
  }

  const parts = lines
    .filter((line) => moneyNumber(line.amount) !== 0)
    .sort((a, b) => Number(a.label.startsWith("اجاره")) - Number(b.label.startsWith("اجاره")) || a.id.localeCompare(b.id));
  if (!parts.length) {
    return [{ year, month, amount: moneyNumber(row.total), label: title }];
  }
  return parts.map((line) => ({
    year,
    month,
    amount: moneyNumber(line.amount),
    label: `${title} - ${plainLabel(line.label)}`,
  }));
}

function amountText(value: number | null) {
  if (value == null) return "—";
  return faMoney(value, "").trim();
}

function balanceClass(value: number) {
  if (value < 0) return "text-danger";
  if (value > 0) return "text-success";
  return "text-ink-muted";
}

function people(names: string[]) {
  return names.length ? faDigits(names.join("، ")) : "—";
}

function FundTable({ title, rows }: { title: string; rows: LedgerRow[] }) {
  const charged = rows.reduce((sum, row) => sum + (row.charged ?? 0), 0);
  const paid = rows.reduce((sum, row) => sum + (row.paid ?? 0), 0);

  return (
    <section className="unit-report-fund">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2>{title}</h2>
        <p className="text-xs text-ink-muted">
          در این بازه: صورتحساب {faMoney(charged)} · واریزی {faMoney(paid)}
        </p>
      </div>
      <table>
        <thead>
          <tr>
            <th>شرح</th>
            <th>صورتحساب</th>
            <th>واریزی</th>
            <th>مانده</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className={row.tone === "line" ? undefined : `unit-report-${row.tone}`}>
              <td>{faDigits(row.label)}</td>
              <td className="tabular-nums">{row.tone === "close" ? "" : amountText(row.charged)}</td>
              <td className="tabular-nums">{row.tone === "close" ? "" : amountText(row.paid)}</td>
              <td className={`tabular-nums font-semibold ${balanceClass(row.balance)}`}>
                {amountText(row.balance)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default async function UnitReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { access, building } = await userWithAccess();
  const query = await searchParams;
  const now = currentJalali();
  const buildingName = building?.name ?? "ساختمان";

  const units = await prisma.unit.findMany({
    where: access.isStaff ? undefined : { id: { in: access.unitIds } },
    orderBy: { number: "asc" },
    select: { id: true, number: true },
  });

  const selected = units.find((unit) => unit.id === first(query.unit)) ?? units[0];

  if (!selected) {
    return (
      <>
        <PageHeader
          title="گزارش واحد"
          description="صورتحساب و واریزی یک واحد در بازه انتخاب‌شده."
        />
        <p className="text-sm text-ink-muted">واحدی برای این حساب ثبت نشده است.</p>
      </>
    );
  }

  const [unit, charges, payments] = await Promise.all([
    prisma.unit.findUnique({
      where: { id: selected.id },
      include: {
        occupants: {
          where: { validTo: null },
          include: { user: { select: { firstName: true, lastName: true, deletedAt: true } } },
        },
      },
    }),
    prisma.unitCharge.findMany({
      where: {
        unitId: selected.id,
        period: { status: { in: [PeriodStatus.ISSUED, PeriodStatus.CLOSED] } },
      },
      include: { period: true, lines: true },
    }),
    prisma.payment.findMany({
      where: { unitId: selected.id },
      orderBy: { paidAt: "asc" },
    }),
  ]);

  const points: MonthPoint[] = [
    ...charges
      .filter((row) => !isBeforeAzar1405(row.period.jalaliYear, row.period.jalaliMonth))
      .map((row) => ({ year: row.period.jalaliYear, month: row.period.jalaliMonth })),
    ...payments
      .filter((row) => {
        const paid = jalaliMonthOf(row.paidAt);
        return !isBeforeAzar1405(paid.year, paid.month);
      })
      .map((row) => jalaliMonthOf(row.paidAt)),
  ];
  const earliest = points.reduce<MonthPoint | null>((min, point) => {
    if (!min || monthIndex(point) < monthIndex(min)) return point;
    return min;
  }, null);
  const hasRange = ["fromYear", "fromMonth", "toYear", "toMonth"].some((key) => first(query[key]));
  const requested = orderedRange(
    {
      year: readYear(first(query.fromYear), earliest?.year ?? now.year),
      month: readMonth(first(query.fromMonth), earliest?.month ?? 1),
    },
    {
      year: readYear(first(query.toYear), now.year),
      month: readMonth(first(query.toMonth), now.month),
    },
  );
  const currentMonth = { year: now.year, month: now.month };
  let range = hasRange
    ? requested
    : access.isStaff
      ? orderedRange(earliest ?? currentMonth, currentMonth)
      : { start: currentMonth, end: currentMonth };
  let tooLong = false;
  if (monthSpan(range.start, range.end) > MAX_MONTHS) {
    if (hasRange) tooLong = true;
    else range = { start: pointFromIndex(monthIndex(range.end) - MAX_MONTHS), end: range.end };
  }
  const showReserve = canSeeReserve(access);

  const owners = (unit?.occupants ?? [])
    .filter((row) => row.role === "OWNER" && isCurrentRole(row))
    .map((row) => displayName(row.user));
  const tenants = (unit?.occupants ?? [])
    .filter((row) => row.role === "TENANT" && isCurrentRole(row))
    .map((row) => displayName(row.user));

  function ledger(fund: FundType) {
    return buildFundLedger({
      start: range.start,
      end: range.end,
      charges: charges
        .filter((row) => row.period.fund === fund)
        .flatMap((row) => {
          if (isBeforeAzar1405(row.period.jalaliYear, row.period.jalaliMonth)) {
            const before = pointFromIndex(monthIndex(range.start) - 1);
            return [{ year: before.year, month: before.month, amount: moneyNumber(row.total), label: "" }];
          }
          return chargeEntries(fund, row);
        }),
      payments: payments
        .filter((row) => row.fund === fund)
        .map((row) => {
          const point = jalaliMonthOf(row.paidAt);
          return {
            ...point,
            amount: moneyNumber(row.amount),
            order: row.paidAt.getTime(),
            label: `واریز ${faDate(row.paidAt)}`,
          };
        }),
    });
  }

  const funds = [
    { title: "شارژ", rows: ledger(FundType.OPERATING).rows },
    ...(showReserve ? [{ title: "صندوق ذخیره", rows: ledger(FundType.RESERVE).rows }] : []),
  ];

  return (
    <>
      <div className="unit-report-controls">
        <PageHeader
          title="گزارش واحد"
          description="صورتحساب و واریزی یک واحد در بازه انتخاب‌شده. مانده منفی بدهی است و مانده مثبت بستانکاری."
        />
        <UnitReportBar
          units={units}
          unitId={selected.id}
          unitLocked={!access.isStaff}
          fromYear={range.start.year}
          fromMonth={range.start.month}
          toYear={range.end.year}
          toMonth={range.end.month}
        />
      </div>

      <article className="unit-report-sheet">
        <header>
          <h1>
            {faDigits(buildingName)} — گزارش واحد {faDigits(selected.number)}
          </h1>
          <p>
            از {periodLabel(range.start.year, range.start.month)} تا{" "}
            {periodLabel(range.end.year, range.end.month)}
          </p>
          <p>
            مالک: {people(owners)} · مستاجر: {people(tenants)}
          </p>
          <p className="unit-report-meta">
            زمان تهیه <PrintStamp /> · مبالغ به تومان
          </p>
        </header>
        {tooLong ? (
          <p className="unit-report-note">بازه را کوتاه‌تر کنید. بیشترین طول گزارش چهار سال است.</p>
        ) : (
          funds.map((fund) => <FundTable key={fund.title} title={fund.title} rows={fund.rows} />)
        )}
      </article>
    </>
  );
}
