"use client";

import { deletePaymentAction } from "@/actions/payments";
import { IconAction } from "@/components/atoms";
import { FormDialog, Modal } from "@/components/molecules";
import { DataTable } from "@/components/organisms/DataTable";
import { PaymentForm, type PaymentDraft } from "@/components/organisms/PaymentForm";
import { faDate, faDateTime, faDigits, faMoney } from "@/lib/format";
import type { FundType, PaymentMethod } from "@prisma/client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export type PeriodPaymentRow = {
  id: string;
  unitId: string;
  unitNumber: string;
  amount: number;
  paidAt: string;
  recordedAt: string;
  method: PaymentMethod;
  note: string | null;
  receiptPath: string | null;
};

const METHOD_LABEL: Record<PaymentMethod, string> = {
  BANK_TRANSFER: "کارت به کارت / واریز",
  CASH: "نقد",
  OTHER: "سایر",
};

export function PeriodPayments({
  payments,
  units,
  fund,
  periodId,
  periodLabel,
  currency,
  issuedTotal,
  paidTotal,
}: {
  payments: PeriodPaymentRow[];
  units: { id: string; number: string }[];
  fund: FundType;
  periodId?: string | null;
  periodLabel?: string | null;
  currency: string;
  issuedTotal?: number | null;
  paidTotal?: number | null;
}) {
  const [editing, setEditing] = useState<PeriodPaymentRow | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const router = useRouter();

  async function remove(id: string) {
    if (!confirm("این واریزی حذف شود؟")) return;
    setRemovingId(id);
    await deletePaymentAction(id);
    setRemovingId(null);
    router.refresh();
  }

  return (
    <section className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 shadow-sm">
      <div className="mb-4 grid gap-3">
        <div>
          <h2 className="font-semibold text-ink">
            {periodLabel ? `واریزی‌های ${periodLabel}` : "واریزی‌های این دوره"}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            زمان ثبت، لحظه ذخیره واریزی در سامانه است. تاریخ واریز را خودتان انتخاب می‌کنید.
          </p>
        </div>
        <FormDialog label="ثبت واریزی" title="ثبت واریزی">
          <PaymentForm units={units} defaultFund={fund} periodId={periodId} lockFund />
        </FormDialog>
      </div>

      <DataTable
        id={`period-payments-${fund.toLowerCase()}`}
        rows={payments}
        rowKey={(row) => row.id}
        emptyTitle="هنوز واریزی برای این دوره ثبت نشده است."
        mobileTitle={(row) => `واحد ${faDigits(row.unitNumber)}`}
        footer={
          issuedTotal == null
            ? undefined
            : {
                actions: (
                  <span className="inline-flex items-baseline gap-2 whitespace-nowrap">
                    <span className="font-normal text-ink-muted">جمع صورتحساب</span>
                    <span className="tabular-nums">{faMoney(issuedTotal, currency)}</span>
                  </span>
                ),
                amount: (
                  <span className="inline-flex items-baseline gap-2 whitespace-nowrap">
                    <span className="font-normal text-ink-muted">جمع واریزی</span>
                    <span className="tabular-nums">{faMoney(paidTotal ?? 0, currency)}</span>
                  </span>
                ),
              }
        }
        columns={[
          {
            key: "unit",
            header: "واحد",
            locked: true,
            render: (row) => faDigits(row.unitNumber),
          },
          {
            key: "paidAt",
            header: "تاریخ واریز",
            render: (row) => <span className="tabular-nums" dir="ltr">{faDate(row.paidAt)}</span>,
          },
          {
            key: "recordedAt",
            header: "زمان ثبت",
            render: (row) => <span className="tabular-nums" dir="ltr">{faDateTime(row.recordedAt)}</span>,
          },
          {
            key: "method",
            header: "روش",
            render: (row) => METHOD_LABEL[row.method],
          },
          {
            key: "amount",
            header: "مبلغ",
            numeric: true,
            render: (row) => faMoney(row.amount, currency),
          },
          {
            key: "note",
            header: "توضیح",
            render: (row) => (row.note ? faDigits(row.note) : "—"),
          },
          {
            key: "receipt",
            header: "رسید",
            render: (row) =>
              row.receiptPath ? (
                <a
                  className="text-accent hover:underline"
                  href={`/api/files?path=${encodeURIComponent(row.receiptPath)}`}
                >
                  رسید
                </a>
              ) : (
                "—"
              ),
          },
          {
            key: "actions",
            header: "عملیات",
            locked: true,
            render: (row) => (
              <div className="flex items-center gap-1">
                <IconAction label="ویرایش" icon="pencil" onClick={() => setEditing(row)} />
                <IconAction
                  label="حذف"
                  icon="trash"
                  variant="danger"
                  disabled={removingId === row.id}
                  onClick={() => void remove(row.id)}
                />
              </div>
            ),
          },
        ]}
      />

      <Modal open={editing != null} title="ویرایش واریزی" onClose={() => setEditing(null)}>
        {editing ? (
          <PaymentForm
            key={editing.id}
            payment={editing}
            units={units}
            defaultFund={fund}
            periodId={periodId}
            lockFund
            onDone={() => setEditing(null)}
          />
        ) : null}
      </Modal>
    </section>
  );
}
