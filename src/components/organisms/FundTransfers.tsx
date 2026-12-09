"use client";

import { createFundTransferAction, deleteFundTransferAction } from "@/actions/expenses";
import { Button, DatePicker, IconAction, Input, MoneyInput, Select, Textarea } from "@/components/atoms";
import { AddButton, FormField, Modal } from "@/components/molecules";
import { faDate, faDigits, faMoney } from "@/lib/format";
import { transferDirection } from "@/lib/fund-transfer";
import type { FundType } from "@prisma/client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export type FundTransferRow = {
  id: string;
  fromFund: FundType;
  toFund: FundType;
  amount: string;
  paidAt: string;
  note: string;
  transactionNumber: string | null;
};

export function FundTransfers({
  fund,
  currency,
  transfers,
}: {
  fund: FundType;
  currency: string;
  transfers: FundTransferRow[];
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <section className="grid gap-3 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">وام بین حساب‌ها</h2>
        <AddButton label="ثبت وام" onClick={() => setOpen(true)} />
      </div>
      {transfers.length ? (
        <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface shadow-sm">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-surface-muted text-ink-muted">
              <tr>
                <th className="px-3 py-2.5 text-right font-medium">تاریخ</th>
                <th className="px-3 py-2.5 text-right font-medium">جهت</th>
                <th className="px-3 py-2.5 text-right font-medium">توضیح</th>
                <th className="px-3 py-2.5 text-left font-medium">مبلغ</th>
                <th className="px-3 py-2.5 text-right font-medium">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {transfers.map((row) => (
                <tr key={row.id} className="border-t border-border">
                  <td className="px-3 py-2 whitespace-nowrap">{faDate(row.paidAt)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{transferDirection(row.fromFund, row.toFund)}</td>
                  <td className="px-3 py-2">
                    {row.note ? faDigits(row.note) : "—"}
                    {row.transactionNumber ? (
                      <span className="mt-0.5 block text-xs text-ink-muted" dir="ltr">
                        {faDigits(row.transactionNumber)}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 text-left whitespace-nowrap tabular-nums">{faMoney(row.amount, currency)}</td>
                  <td className="px-3 py-2">
                    <IconAction
                      label="حذف"
                      icon="trash"
                      variant="danger"
                      onClick={() => {
                        if (!confirm("این وام حذف شود؟")) return;
                        void deleteFundTransferAction(row.id).then(() => router.refresh());
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-ink-muted">وامی بین حساب شارژ و صندوق ثبت نشده.</p>
      )}
      <Modal open={open} title="ثبت وام" onClose={() => setOpen(false)} size="md">
        <TransferForm fund={fund} onDone={() => setOpen(false)} />
      </Modal>
    </section>
  );
}

function TransferForm({ fund, onDone }: { fund: FundType; onDone: () => void }) {
  const [state, action, pending] = useActionState(createFundTransferAction, null);
  const router = useRouter();

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      router.refresh();
      onDone();
    }
  }, [state, router, onDone]);

  return (
    <form action={action} className="grid gap-4">
      <FormField label="جهت">
        <Select name="direction" defaultValue={fund === "RESERVE" ? "to-reserve" : "to-operating"}>
          <option value="to-reserve">از شارژ به صندوق</option>
          <option value="to-operating">از صندوق به شارژ</option>
        </Select>
      </FormField>
      <FormField label="مبلغ">
        <MoneyInput name="amount" required />
      </FormField>
      <FormField label="تاریخ">
        <DatePicker name="paidAt" defaultToday required />
      </FormField>
      <FormField label="شماره تراکنش">
        <Input name="transactionNumber" placeholder="اختیاری" />
      </FormField>
      <FormField label="توضیح">
        <Textarea name="note" rows={3} placeholder="اختیاری" />
      </FormField>
      {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ذخیره..." : "ثبت وام"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          انصراف
        </Button>
      </div>
    </form>
  );
}
