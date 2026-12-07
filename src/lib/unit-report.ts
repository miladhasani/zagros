export type MonthPoint = { year: number; month: number };

export type LedgerRow = {
  key: string;
  label: string;
  charged: number | null;
  paid: number | null;
  balance: number;
  tone: "open" | "close" | "line";
};

export function monthIndex(point: MonthPoint) {
  return point.year * 12 + point.month;
}

export function pointFromIndex(index: number): MonthPoint {
  const month = ((index - 1) % 12) + 1;
  const year = Math.floor((index - month) / 12);
  return { year, month };
}

export function monthSpan(start: MonthPoint, end: MonthPoint) {
  return monthIndex(end) - monthIndex(start);
}

export function orderedRange(start: MonthPoint, end: MonthPoint) {
  if (monthIndex(start) <= monthIndex(end)) return { start, end };
  return { start: end, end: start };
}

function before(point: MonthPoint, start: MonthPoint) {
  return monthIndex(point) < monthIndex(start);
}

function inside(point: MonthPoint, start: MonthPoint, end: MonthPoint) {
  const index = monthIndex(point);
  return index >= monthIndex(start) && index <= monthIndex(end);
}

function roundMoney(value: number) {
  return Math.round(value);
}

export function buildFundLedger(input: {
  start: MonthPoint;
  end: MonthPoint;
  charges: { year: number; month: number; amount: number; label: string }[];
  payments: { year: number; month: number; amount: number; label: string; order: number }[];
}) {
  const { start, end } = input;
  const opening = roundMoney(
    input.payments.filter((row) => before(row, start)).reduce((sum, row) => sum + row.amount, 0) -
      input.charges.filter((row) => before(row, start)).reduce((sum, row) => sum + row.amount, 0),
  );

  const events = [
    ...input.charges.filter((row) => inside(row, start, end)).map((row, index) => ({
      kind: "charge" as const,
      year: row.year,
      month: row.month,
      amount: row.amount,
      label: row.label,
      order: index,
    })),
    ...input.payments.filter((row) => inside(row, start, end)).map((row) => ({
      kind: "payment" as const,
      year: row.year,
      month: row.month,
      amount: row.amount,
      label: row.label,
      order: row.order,
    })),
  ].sort(
    (a, b) =>
      monthIndex(a) - monthIndex(b) ||
      (a.kind === "charge" ? 0 : 1) - (b.kind === "charge" ? 0 : 1) ||
      a.order - b.order,
  );

  let balance = opening;
  const rows: LedgerRow[] = [
    {
      key: "open",
      label: "مانده ابتدای بازه",
      charged: null,
      paid: null,
      balance: opening,
      tone: "open",
    },
  ];

  events.forEach((event, index) => {
    balance =
      event.kind === "charge"
        ? roundMoney(balance - event.amount)
        : roundMoney(balance + event.amount);
    rows.push({
      key: `${event.kind}-${index}`,
      label: event.label,
      charged: event.kind === "charge" ? event.amount : null,
      paid: event.kind === "payment" ? event.amount : null,
      balance,
      tone: "line",
    });
  });

  rows.push({
    key: "close",
    label: "مانده پایان بازه",
    charged: null,
    paid: null,
    balance,
    tone: "close",
  });

  return { opening, closing: balance, rows };
}
