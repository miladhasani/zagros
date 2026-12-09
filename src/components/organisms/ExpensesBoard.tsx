"use client";

import {
  createExpenseAction,
  deleteExpenseAction,
  loadAnnualExpenseReport,
  loadExpenseLog,
  updateExpenseAction,
} from "@/actions/expenses";
import { Button, DatePicker, DateSpan, IconAction, Input, MoneyInput, Select, Textarea } from "@/components/atoms";
import { AddButton, FormField, Modal } from "@/components/molecules";
import { ColumnChooser, useColumnVisibility } from "@/components/organisms/ColumnChooser";
import { GridPager, rowOnPage, useGridPage } from "@/components/organisms/GridPager";
import { ColumnSearchRow, columnNodeText, filterByColumns, useColumnFilters } from "@/components/organisms/ColumnSearch";
import { expenseBasePath } from "@/lib/expenses";
import { loanSummaryLine } from "@/lib/fund-transfer";
import { FundTransfers, type FundTransferRow } from "@/components/organisms/FundTransfers";
import { cn } from "@/lib/cn";
import { faDigits, faMoney, parseMoneyInput } from "@/lib/format";
import { toLatinDigits } from "@/lib/phone";
import { JALALI_MONTHS, periodLabel, shiftJalaliMonth } from "@/lib/jalali";
import type { FundType } from "@prisma/client";
import { useActionState, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export type ExpenseRow = {
  id: string;
  categoryId: string;
  categoryName: string;
  description: string;
  amount: string;
  paidAt: string;
  transactionNumber: string | null;
  filePath: string | null;
};

export function ExpensesBoard({
  fund,
  currency,
  buildingName,
  year,
  month,
  categories,
  expenses,
  transfers,
  isStaff,
  printTitle,
  reportHint,
}: {
  fund: FundType;
  currency: string;
  buildingName: string;
  year: number;
  month: number;
  categories: { id: string; name: string }[];
  expenses: ExpenseRow[];
  transfers: FundTransferRow[];
  isStaff: boolean;
  printTitle: string;
  reportHint: string;
}) {
  const total = expenses.reduce((sum, row) => sum + parseMoneyInput(row.amount), 0);
  const basePath = expenseBasePath(fund);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ExpenseRow | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [log, setLog] = useState<ExpenseLog | null>(null);
  const [printLog, setPrintLog] = useState(false);
  const [annualOpen, setAnnualOpen] = useState(false);
  const [annual, setAnnual] = useState<AnnualExpenseReport | null>(null);
  const [printAnnual, setPrintAnnual] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.expensePrint = fund === "RESERVE" ? "reserve" : "operating";
    return () => {
      delete document.documentElement.dataset.expensePrint;
    };
  }, [fund]);

  useEffect(() => {
    if (!printLog || !log) return;
    document.documentElement.dataset.expenseLog = "1";
    const cleanup = () => {
      delete document.documentElement.dataset.expenseLog;
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setPrintLog(false);
  }, [printLog, log]);

  useEffect(() => {
    if (!printAnnual || !annual) return;
    document.documentElement.dataset.expenseLog = "1";
    const cleanup = () => {
      delete document.documentElement.dataset.expenseLog;
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setPrintAnnual(false);
  }, [printAnnual, annual]);

  return (
    <div className="grid gap-6">
      <div className="expense-screen grid gap-6">
      <MonthToolbar
        year={year}
        month={month}
        basePath={basePath}
        onPrint={isStaff ? () => setLogOpen(true) : () => window.print()}
        onAnnual={() => setAnnualOpen(true)}
      />
      <ExpenseReport
        buildingName={buildingName}
        printTitle={printTitle}
        reportHint={reportHint}
        currency={currency}
        year={year}
        month={month}
        fund={fund}
        expenses={expenses}
        total={total}
        isStaff={isStaff}
        onAdd={isStaff ? () => setAdding(true) : undefined}
        onEdit={isStaff ? (row) => setEditing(row) : undefined}
      />
      {isStaff ? <FundTransfers fund={fund} currency={currency} transfers={transfers} /> : null}
      {isStaff ? (
        <Modal open={adding} title="ثبت هزینه جدید" onClose={() => setAdding(false)}>
          <ExpenseForm
            fund={fund}
            basePath={basePath}
            categories={categories}
            onDone={() => setAdding(false)}
          />
        </Modal>
      ) : null}
      {isStaff ? (
        <Modal open={editing != null} title="ویرایش هزینه" onClose={() => setEditing(null)}>
          {editing ? (
            <ExpenseForm
              key={editing.id}
              fund={fund}
              basePath={basePath}
              categories={categories}
              expense={editing}
              onDone={() => setEditing(null)}
            />
          ) : null}
        </Modal>
      ) : null}
      </div>
      {isStaff ? (
        <Modal open={logOpen} title="صدور گزارش" onClose={() => setLogOpen(false)} size="md">
          <ExpenseLogForm
            key={`${year}-${month}`}
            fund={fund}
            year={year}
            month={month}
            onDone={(next) => {
              setAnnual(null);
              setLog(next);
              setLogOpen(false);
              setPrintLog(true);
            }}
          />
        </Modal>
      ) : null}
      <Modal open={annualOpen} title="گزارش سالانه" onClose={() => setAnnualOpen(false)} size="md">
        <AnnualExpenseForm
          key={`${year}-${month}`}
          fund={fund}
          year={year}
          month={month}
          onDone={(next) => {
            setLog(null);
            setAnnual(next);
            setAnnualOpen(false);
            setPrintAnnual(true);
          }}
        />
      </Modal>
      {log ? (
        <ExpenseLogSheet
          buildingName={buildingName}
          printTitle={printTitle}
          currency={currency}
          fund={fund}
          log={log}
        />
      ) : null}
      {annual ? (
        <AnnualExpenseSheet buildingName={buildingName} currency={currency} fund={fund} report={annual} />
      ) : null}
    </div>
  );
}

function MonthToolbar({
  year,
  month,
  basePath,
  onPrint,
  onAnnual,
}: {
  year: number;
  month: number;
  basePath: string;
  onPrint: () => void;
  onAnnual: () => void;
}) {
  const router = useRouter();
  const [nextYear, setNextYear] = useState(year);
  const [nextMonth, setNextMonth] = useState(month);

  useEffect(() => {
    setNextYear(year);
    setNextMonth(month);
  }, [year, month]);

  function go(nextY: number, nextM: number) {
    router.push(`${basePath}?year=${nextY}&month=${nextM}`);
  }

  return (
    <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
      <div className="flex flex-wrap items-end gap-2">
        <Select
          value={String(nextMonth)}
          onChange={(event) => {
            const value = Number(event.target.value);
            setNextMonth(value);
            go(nextYear, value);
          }}
          className="sm:w-40"
        >
          {JALALI_MONTHS.map((label, index) => (
            <option key={label} value={index + 1}>
              {label}
            </option>
          ))}
        </Select>
        <Input
          value={faDigits(nextYear)}
          inputMode="numeric"
          className="sm:w-28"
          onChange={(event) => {
            const latin = toLatinDigits(event.target.value).replace(/\D/g, "");
            setNextYear(Number(latin) || nextYear);
          }}
          onBlur={() => go(nextYear, nextMonth)}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={onAnnual}>
          گزارش سالانه
        </Button>
        <Button variant="secondary" onClick={onPrint}>
          چاپ / PDF
        </Button>
      </div>
    </div>
  );
}

function ExpenseForm({
  fund,
  basePath,
  categories,
  expense,
  onDone,
}: {
  fund: FundType;
  basePath: string;
  categories: { id: string; name: string }[];
  expense?: ExpenseRow;
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState(
    expense ? updateExpenseAction : createExpenseAction,
    null,
  );
  const [formKey, setFormKey] = useState(0);
  const router = useRouter();
  const options =
    expense && !categories.some((item) => item.id === expense.categoryId)
      ? [{ id: expense.categoryId, name: expense.categoryName }, ...categories]
      : categories;

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      setFormKey((key) => key + 1);
      router.push(`${state.href ?? basePath}?year=${state.year}&month=${state.month}`);
      router.refresh();
      onDone?.();
    }
  }, [state, router, basePath, onDone]);

  return (
      <form key={formKey} action={action} className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="fund" value={fund} />
        {expense ? <input type="hidden" name="expenseId" value={expense.id} /> : null}
        <FormField label="نوع هزینه" hint={expense ? undefined : "انواع را از مدیریت ← فهرست‌ها تعریف کنید."}>
          {options.length ? (
            <Select name="categoryId" required defaultValue={expense?.categoryId ?? options[0]?.id}>
              {options.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          ) : (
            <p className="text-sm text-ink-muted">ابتدا نوعی در مدیریت ← فهرست‌ها تعریف کنید.</p>
          )}
        </FormField>
        <div className="sm:col-span-2">
          <FormField label="شرح">
            <Textarea name="description" required className="min-h-24" defaultValue={expense?.description} />
          </FormField>
        </div>
        <FormField label="مبلغ">
          <MoneyInput name="amount" required defaultValue={expense?.amount} />
        </FormField>
        <FormField label="تاریخ پرداخت">
          <DatePicker name="paidAt" defaultValue={expense?.paidAt} defaultToday={!expense} required />
        </FormField>
        <FormField label="شماره تراکنش">
          <Input name="transactionNumber" placeholder="اختیاری" defaultValue={expense?.transactionNumber ?? ""} />
        </FormField>
        <FormField label="پیوست فاکتور" hint={expense?.filePath ? "فایل جدید، فاکتور فعلی را جایگزین می‌کند." : undefined}>
          <Input name="invoice" type="file" accept="image/*,.pdf,application/pdf" />
          {expense?.filePath ? (
            <a
              className="mt-2 inline-block text-sm text-accent hover:underline"
              href={`/api/files?path=${encodeURIComponent(expense.filePath)}`}
            >
              فاکتور فعلی
            </a>
          ) : null}
        </FormField>
        {state && "error" in state && state.error ? (
          <p className="text-sm text-danger sm:col-span-2">{state.error}</p>
        ) : null}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" disabled={pending || !options.length}>
            {pending ? "در حال ذخیره..." : expense ? "ذخیره تغییرات" : "ثبت هزینه"}
          </Button>
          {onDone ? (
            <Button type="button" variant="outline" onClick={onDone}>
              انصراف
            </Button>
          ) : null}
        </div>
      </form>
  );
}

function ExpenseReport({
  buildingName,
  printTitle,
  reportHint,
  currency,
  year,
  month,
  fund,
  expenses,
  total,
  isStaff,
  onAdd,
  onEdit,
}: {
  buildingName: string;
  printTitle: string;
  reportHint: string;
  currency: string;
  year: number;
  month: number;
  fund: FundType;
  expenses: ExpenseRow[];
  total: number;
  isStaff: boolean;
  onAdd?: () => void;
  onEdit?: (row: ExpenseRow) => void;
}) {
  const router = useRouter();
  const columns = [
    { key: "category", header: "نوع", locked: true },
    { key: "description", header: "شرح" },
    { key: "paidAt", header: "تاریخ پرداخت" },
    { key: "transaction", header: "شماره تراکنش" },
    { key: "amount", header: "مبلغ", numeric: true },
    { key: "file", header: "فاکتور", printHidden: true },
    ...(isStaff ? [{ key: "actions", header: "عملیات", locked: true, printHidden: true }] : []),
  ];
  const { visible, toggle, reset } = useColumnVisibility(
    `expenses-${fund.toLowerCase()}`,
    columns.map(({ key, header, locked }) => ({ key, header, locked })),
  );
  const shown = columns.filter((column) => visible.includes(column.key));
  const { queries, setQuery, active: filtering } = useColumnFilters();
  const shownRows = useMemo(
    () =>
      filterByColumns(expenses, shown, queries, (row, column) =>
        columnNodeText(expenseCell(row, column.key, currency, () => undefined, () => undefined)),
      ),
    [expenses, shown, queries, currency],
  );
  const queryKey = shown.map((column) => queries[column.key] ?? "").join("\u0001");
  const paging = useGridPage(`expenses-${fund.toLowerCase()}`, shownRows.length, queryKey);
  const footerAmount = filtering
    ? shownRows.reduce((sum, row) => sum + parseMoneyInput(row.amount), 0)
    : total;
  const footerCount = filtering ? shownRows.length : expenses.length;

  return (
    <div className="expense-report">
      <h1 className="expense-print-title">
        {faDigits(buildingName)} — {printTitle} — {periodLabel(year, month)}
      </h1>
      <div className="expense-report-head mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">هزینه‌های {periodLabel(year, month)}</h2>
          <p className="mt-1 text-sm text-ink-muted print:hidden">{reportHint}</p>
        </div>
        {expenses.length ? (
          <ColumnChooser
            columns={columns.map(({ key, header, locked }) => ({ key, header, locked }))}
            visible={visible}
            onToggle={toggle}
            onReset={reset}
          />
        ) : null}
      </div>
      {onAdd ? (
        <div className="mb-3 print:hidden">
          <AddButton label="ثبت هزینه" onClick={onAdd} />
        </div>
      ) : null}

      {expenses.length ? (
        <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface shadow-sm print:rounded-none print:border-border print:shadow-none">
          <div className="overflow-x-auto">
            <table className="content-grid border-collapse text-sm">
              <thead className="bg-surface-muted text-ink-muted">
                <tr>
                  {shown.map((column) => (
                    <th
                      key={column.key}
                      data-col={column.key}
                      className={cn(
                        "px-3 py-2.5 font-medium",
                        column.numeric ? "text-left" : "text-right",
                        column.printHidden && "print:hidden",
                      )}
                    >
                      {column.header}
                    </th>
                  ))}
                </tr>
                <ColumnSearchRow columns={shown} queries={queries} onChange={setQuery} />
              </thead>
              <tbody>
                {shownRows.length ? null : (
                  <tr>
                    <td colSpan={shown.length} className="px-3 py-8 text-center text-ink-muted">
                      موردی با این جستجو پیدا نشد.
                    </td>
                  </tr>
                )}
                {shownRows.map((row, index) => (
                  <tr key={row.id} className={cn("border-t border-border", rowOnPage(index, paging.start, paging.end))}>
                    {shown.map((column) => (
                      <td
                        key={column.key}
                        data-col={column.key}
                        className={cn(
                          "px-3 py-2",
                          column.key !== "description" && "whitespace-nowrap",
                          column.numeric && "text-left tabular-nums",
                          column.printHidden && "print:hidden",
                        )}
                        dir={column.key === "transaction" ? "ltr" : undefined}
                      >
                        {expenseCell(row, column.key, currency, () => onEdit?.(row), () => {
                          void deleteExpenseAction(row.id).then(() => router.refresh());
                        })}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border-strong bg-surface-muted font-medium">
                  {shown.map((column, index) => (
                    <td
                      key={column.key}
                      data-col={column.key}
                      className={cn(
                        "px-3 py-2.5",
                        column.numeric && "text-left tabular-nums",
                        column.printHidden && "print:hidden",
                      )}
                    >
                      {column.key === "amount"
                        ? faMoney(footerAmount, currency)
                        : index === 0
                          ? `جمع هزینه‌ها (${faDigits(footerCount)} مورد)`
                          : ""}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <GridPager {...paging} />
        </div>
      ) : (
        <p className="rounded-[var(--radius-lg)] border border-dashed border-border-strong bg-surface-muted px-6 py-12 text-center text-ink-muted">
          برای {periodLabel(year, month)} هنوز هزینه‌ای ثبت نشده است.
        </p>
      )}
    </div>
  );
}

function expenseCell(
  row: ExpenseRow,
  key: string,
  currency: string,
  onEdit: () => void,
  onDelete: () => void,
) {
  if (key === "category") return row.categoryName;
  if (key === "description") return faDigits(row.description);
  if (key === "paidAt") return <DateSpan value={row.paidAt} />;
  if (key === "transaction") return row.transactionNumber ? faDigits(row.transactionNumber) : "—";
  if (key === "amount") return faMoney(parseMoneyInput(row.amount), currency);
  if (key === "file") {
    return row.filePath ? (
      <a className="text-accent hover:underline" href={`/api/files?path=${encodeURIComponent(row.filePath)}`}>
        دانلود
      </a>
    ) : (
      "—"
    );
  }
  if (key === "actions") {
    return (
      <div className="flex items-center gap-1">
        <IconAction label="ویرایش" icon="pencil" onClick={onEdit} />
        <IconAction
          label="حذف"
          icon="trash"
          variant="danger"
          onClick={() => {
            if (!confirm("این هزینه حذف شود؟")) return;
            onDelete();
          }}
        />
      </div>
    );
  }
  return null;
}

type ExpenseLog = {
  fromYear: number;
  fromMonth: number;
  toYear: number;
  toMonth: number;
  opening: number;
  closing: number;
  deposited: number;
  cargo: number | null;
  loan: number;
  expenses: {
    id: string;
    categoryName: string;
    description: string;
    amount: number;
    paidAt: string;
    transactionNumber: string | null;
  }[];
};

function readLogYear(raw: string, fallback: number) {
  const year = Number(toLatinDigits(raw).replace(/\D/g, ""));
  return year >= 1300 && year <= 1500 ? year : fallback;
}

function ExpenseLogForm({
  fund,
  year,
  month,
  onDone,
}: {
  fund: FundType;
  year: number;
  month: number;
  onDone: (log: ExpenseLog) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const openingRaw = String(data.get("opening") ?? "").trim();
    const closingRaw = String(data.get("closing") ?? "").trim();
    if (!openingRaw || !closingRaw) {
      setError("موجودی حساب قبل و پایان بازه را وارد کنید");
      return;
    }
    const opening = parseMoneyInput(openingRaw);
    const closing = parseMoneyInput(closingRaw);
    if (opening < 0 || closing < 0) {
      setError("موجودی حساب نمی‌تواند منفی باشد");
      return;
    }
    setPending(true);
    setError(null);
    const result = await loadExpenseLog({
      fund,
      fromYear: readLogYear(String(data.get("fromYear") ?? ""), year),
      fromMonth: Number(data.get("fromMonth")),
      toYear: readLogYear(String(data.get("toYear") ?? ""), year),
      toMonth: Number(data.get("toMonth")),
    });
    setPending(false);
    if (!("ok" in result) || !result.ok) {
      setError("error" in result ? result.error : "گزارش ساخته نشد");
      return;
    }
    onDone({
      fromYear: result.fromYear,
      fromMonth: result.fromMonth,
      toYear: result.toYear,
      toMonth: result.toMonth,
      opening,
      closing,
      deposited: result.deposited,
      cargo: result.cargo,
      loan: result.loan,
      expenses: result.expenses,
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <p className="text-sm text-ink-muted">
        بازه را انتخاب کنید. موجودی حساب بانکی را برای ابتدا و پایان همین بازه وارد کنید.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="از">
          <div className="flex gap-2">
            <Select name="fromMonth" defaultValue={String(month)} className="min-w-0 flex-1">
              {JALALI_MONTHS.map((label, index) => (
                <option key={label} value={index + 1}>
                  {label}
                </option>
              ))}
            </Select>
            <Input name="fromYear" defaultValue={faDigits(year)} inputMode="numeric" className="w-24" />
          </div>
        </FormField>
        <FormField label="تا">
          <div className="flex gap-2">
            <Select name="toMonth" defaultValue={String(month)} className="min-w-0 flex-1">
              {JALALI_MONTHS.map((label, index) => (
                <option key={label} value={index + 1}>
                  {label}
                </option>
              ))}
            </Select>
            <Input name="toYear" defaultValue={faDigits(year)} inputMode="numeric" className="w-24" />
          </div>
        </FormField>
        <FormField label="موجودی حساب قبل از بازه">
          <MoneyInput name="opening" required />
        </FormField>
        <FormField label="موجودی حساب پایان بازه">
          <MoneyInput name="closing" required />
        </FormField>
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال آماده‌سازی..." : "چاپ گزارش"}
        </Button>
      </div>
    </form>
  );
}

function logSpan(range: { fromYear: number; fromMonth: number; toYear: number; toMonth: number }) {
  const start = periodLabel(range.fromYear, range.fromMonth);
  const end = periodLabel(range.toYear, range.toMonth);
  return start === end ? start : `${start} تا ${end}`;
}

function ExpenseLogSheet({
  buildingName,
  printTitle,
  currency,
  fund,
  log,
}: {
  buildingName: string;
  printTitle: string;
  currency: string;
  fund: FundType;
  log: ExpenseLog;
}) {
  const total = log.expenses.reduce((sum, row) => sum + row.amount, 0);
  const lines: { label: string; amount: number }[] = [
    { label: "موجودی حساب قبل از بازه", amount: log.opening },
    { label: "موجودی حساب پایان بازه", amount: log.closing },
    { label: "جمع واریزی‌ها", amount: log.deposited },
  ];
  if (log.cargo != null) lines.push({ label: "دریافتی آسانسور باری", amount: log.cargo });
  const loan = loanSummaryLine(fund, log.loan);
  if (loan) lines.push(loan);

  return (
    <article className="expense-report expense-log-sheet">
      <h1 className="expense-print-title">
        {faDigits(buildingName)} — {printTitle} — {logSpan(log)}
      </h1>
      <table className="content-grid border-collapse text-sm">
        <thead>
          <tr>
            <th data-col="category" className="px-3 py-2.5 text-right font-medium">نوع</th>
            <th data-col="description" className="px-3 py-2.5 text-right font-medium">شرح</th>
            <th data-col="paidAt" className="px-3 py-2.5 text-right font-medium">تاریخ پرداخت</th>
            <th data-col="transaction" className="px-3 py-2.5 text-right font-medium">شماره تراکنش</th>
            <th data-col="amount" className="px-3 py-2.5 text-left font-medium">مبلغ</th>
          </tr>
        </thead>
        <tbody>
          {log.expenses.length ? (
            log.expenses.map((row) => (
              <tr key={row.id} className="border-t border-border">
                <td data-col="category" className="px-3 py-2">{row.categoryName}</td>
                <td data-col="description" className="px-3 py-2">{faDigits(row.description)}</td>
                <td data-col="paidAt" className="px-3 py-2 whitespace-nowrap">
                  <DateSpan value={row.paidAt} />
                </td>
                <td data-col="transaction" className="px-3 py-2 whitespace-nowrap" dir="ltr">
                  {row.transactionNumber ? faDigits(row.transactionNumber) : "—"}
                </td>
                <td data-col="amount" className="px-3 py-2 text-left whitespace-nowrap tabular-nums">
                  {faMoney(row.amount, currency)}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={5} className="px-3 py-6 text-center text-ink-muted">
                در این بازه هزینه‌ای ثبت نشده است.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-border-strong font-medium">
            <td data-col="category" className="px-3 py-2.5">{`جمع هزینه‌ها (${faDigits(log.expenses.length)} مورد)`}</td>
            <td data-col="description" />
            <td data-col="paidAt" />
            <td data-col="transaction" />
            <td data-col="amount" className="px-3 py-2.5 text-left tabular-nums">{faMoney(total, currency)}</td>
          </tr>
        </tfoot>
      </table>
      <section className="expense-log-summary">
        {lines.map((line) => (
          <div key={line.label}>
            <span>{line.label}</span>
            <strong>{faMoney(line.amount, currency)}</strong>
          </div>
        ))}
      </section>
    </article>
  );
}

type AnnualExpenseReport = {
  fromYear: number;
  fromMonth: number;
  toYear: number;
  toMonth: number;
  opening: number;
  closing: number;
  deposited: number;
  fines: number;
  storage: number | null;
  loan: number;
  rows: { id: string; name: string; description: string; amount: number }[];
};

function shareOfDeposits(amount: number, deposited: number) {
  if (!(deposited > 0)) return "—";
  const percent = Math.round((amount / deposited) * 1000) / 10;
  const text = Number.isInteger(percent) ? String(percent) : percent.toFixed(1);
  return `${faDigits(text)}٪`;
}

function AnnualExpenseForm({
  fund,
  year,
  month,
  onDone,
}: {
  fund: FundType;
  year: number;
  month: number;
  onDone: (report: AnnualExpenseReport) => void;
}) {
  const start = shiftJalaliMonth(year, month, -11);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const openingRaw = String(data.get("opening") ?? "").trim();
    const closingRaw = String(data.get("closing") ?? "").trim();
    if (!openingRaw || !closingRaw) {
      setError("موجودی حساب قبل و پایان بازه را وارد کنید");
      return;
    }
    const opening = parseMoneyInput(openingRaw);
    const closing = parseMoneyInput(closingRaw);
    if (opening < 0 || closing < 0) {
      setError("موجودی حساب نمی‌تواند منفی باشد");
      return;
    }
    setPending(true);
    setError(null);
    const result = await loadAnnualExpenseReport({
      fund,
      fromYear: readLogYear(String(data.get("fromYear") ?? ""), start.year),
      fromMonth: Number(data.get("fromMonth")),
      toYear: readLogYear(String(data.get("toYear") ?? ""), year),
      toMonth: Number(data.get("toMonth")),
    });
    setPending(false);
    if (!("ok" in result) || !result.ok) {
      setError("error" in result ? result.error : "گزارش ساخته نشد");
      return;
    }
    onDone({
      fromYear: result.fromYear,
      fromMonth: result.fromMonth,
      toYear: result.toYear,
      toMonth: result.toMonth,
      opening,
      closing,
      deposited: result.deposited,
      fines: result.fines,
      storage: result.storage,
      loan: result.loan,
      rows: result.rows,
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <p className="text-sm text-ink-muted">
        جمع هر نوع هزینه در این بازه، با سهم آن از واریزی‌ها. پیش‌فرض، دوازده ماه تا ماه انتخاب‌شده است. موجودی حساب را برای ابتدا و پایان همین بازه وارد کنید.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="از">
          <div className="flex gap-2">
            <Select name="fromMonth" defaultValue={String(start.month)} className="min-w-0 flex-1">
              {JALALI_MONTHS.map((label, index) => (
                <option key={label} value={index + 1}>
                  {label}
                </option>
              ))}
            </Select>
            <Input name="fromYear" defaultValue={faDigits(start.year)} inputMode="numeric" className="w-24" />
          </div>
        </FormField>
        <FormField label="تا">
          <div className="flex gap-2">
            <Select name="toMonth" defaultValue={String(month)} className="min-w-0 flex-1">
              {JALALI_MONTHS.map((label, index) => (
                <option key={label} value={index + 1}>
                  {label}
                </option>
              ))}
            </Select>
            <Input name="toYear" defaultValue={faDigits(year)} inputMode="numeric" className="w-24" />
          </div>
        </FormField>
        <FormField label="موجودی حساب قبل از بازه">
          <MoneyInput name="opening" required />
        </FormField>
        <FormField label="موجودی حساب پایان بازه">
          <MoneyInput name="closing" required />
        </FormField>
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال آماده‌سازی..." : "چاپ گزارش سالانه"}
        </Button>
      </div>
    </form>
  );
}

function AnnualExpenseSheet({
  buildingName,
  currency,
  fund,
  report,
}: {
  buildingName: string;
  currency: string;
  fund: FundType;
  report: AnnualExpenseReport;
}) {
  const total = report.rows.reduce((sum, row) => sum + row.amount, 0);
  const title = fund === "RESERVE" ? "گزارش سالانه هزینه‌های صندوق ذخیره" : "گزارش سالانه هزینه‌های شارژ";
  const span = logSpan(report);
  const lines: { label: string; amount: number }[] = [
    { label: "جمع واریزی‌ها", amount: report.deposited },
    { label: "جریمه‌ها", amount: report.fines },
  ];
  if (report.storage != null) lines.push({ label: "اجاره انباری مشاع", amount: report.storage });
  const loan = loanSummaryLine(fund, report.loan);
  if (loan) lines.push(loan);
  lines.push(
    { label: "موجودی حساب قبل از بازه", amount: report.opening },
    { label: "موجودی حساب پایان بازه", amount: report.closing },
  );

  return (
    <article className="expense-report expense-log-sheet">
      <h1 className="expense-print-title">
        {faDigits(buildingName)} — {title} — {span}
      </h1>
      <table className="content-grid border-collapse text-sm">
        <thead>
          <tr>
            <th data-col="annualType" className="px-3 py-2.5 text-right font-medium">نوع</th>
            <th data-col="description" className="px-3 py-2.5 text-right font-medium">شرح</th>
            <th data-col="amount" className="px-3 py-2.5 text-left font-medium">جمع</th>
            <th data-col="share" className="px-3 py-2.5 text-left font-medium">سهم از واریزی</th>
          </tr>
        </thead>
        <tbody>
          {report.rows.length ? (
            report.rows.map((row) => (
              <tr key={row.id} className="border-t border-border">
                <td data-col="annualType" className="px-3 py-2">{faDigits(row.name)}</td>
                <td data-col="description" className="px-3 py-2">
                  {row.description ? faDigits(row.description) : "—"}
                </td>
                <td data-col="amount" className="px-3 py-2 text-left whitespace-nowrap tabular-nums">
                  {faMoney(row.amount, currency)}
                </td>
                <td data-col="share" className="px-3 py-2 text-left whitespace-nowrap tabular-nums">
                  {shareOfDeposits(row.amount, report.deposited)}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={4} className="px-3 py-6 text-center text-ink-muted">
                در این بازه هزینه‌ای ثبت نشده است.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-border-strong font-medium">
            <td data-col="annualType" className="px-3 py-2.5">جمع</td>
            <td data-col="description" />
            <td data-col="amount" className="px-3 py-2.5 text-left tabular-nums">{faMoney(total, currency)}</td>
            <td data-col="share" className="px-3 py-2.5 text-left tabular-nums">
              {shareOfDeposits(total, report.deposited)}
            </td>
          </tr>
        </tfoot>
      </table>
      <section className="expense-log-summary">
        {lines.map((line) => (
          <div key={line.label}>
            <span>{line.label}</span>
            <strong>{faMoney(line.amount, currency)}</strong>
          </div>
        ))}
      </section>
    </article>
  );
}
