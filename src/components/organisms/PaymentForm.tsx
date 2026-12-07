"use client";

import { recordPaymentAction, updatePaymentAction } from "@/actions/payments";
import { Button, DatePicker, Input, MoneyInput, Select, Textarea } from "@/components/atoms";
import { FormField } from "@/components/molecules";
import { useDialogDone } from "@/components/molecules/Modal";
import { faDigits } from "@/lib/format";
import type { FundType, PaymentMethod } from "@prisma/client";
import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

export type PaymentDraft = {
  id: string;
  unitId: string;
  amount: number;
  paidAt: string;
  method: PaymentMethod;
  note: string | null;
  receiptPath: string | null;
};

export function PaymentForm({
  units,
  defaultFund = "OPERATING",
  periodId,
  lockFund = false,
  payment,
  onDone,
}: {
  units: { id: string; number: string }[];
  defaultFund?: FundType;
  periodId?: string | null;
  lockFund?: boolean;
  payment?: PaymentDraft;
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState(
    payment ? updatePaymentAction : recordPaymentAction,
    null,
  );
  const done = useDialogDone(onDone);
  const router = useRouter();
  const finished = useRef<unknown>(null);

  useEffect(() => {
    if (!state || !("ok" in state) || !state.ok || finished.current === state) return;
    finished.current = state;
    router.refresh();
    done?.();
  }, [state, router, done]);

  return (
      <form action={action} className="grid gap-4 sm:grid-cols-2">
        {payment ? <input type="hidden" name="paymentId" value={payment.id} /> : null}
        {periodId ? <input type="hidden" name="periodId" value={periodId} /> : null}
        {lockFund ? <input type="hidden" name="fund" value={defaultFund} /> : null}
        <FormField label="واحد">
          <Select name="unitId" required defaultValue={payment?.unitId ?? ""}>
            <option value="">انتخاب کنید</option>
            {units.map((unit) => (
              <option key={unit.id} value={unit.id}>
                واحد {faDigits(unit.number)}
              </option>
            ))}
          </Select>
        </FormField>
        {lockFund ? null : (
          <FormField label="صندوق">
            <Select name="fund" defaultValue={defaultFund}>
              <option value="OPERATING">شارژ</option>
              <option value="RESERVE">صندوق ذخیره</option>
            </Select>
          </FormField>
        )}
        <FormField label="مبلغ">
          <MoneyInput name="amount" required defaultValue={payment?.amount} />
        </FormField>
        <FormField label="روش">
            <Select name="method" defaultValue={payment?.method ?? "BANK_TRANSFER"}>
            <option value="BANK_TRANSFER">کارت به کارت / واریز</option>
            <option value="CASH">نقد</option>
            <option value="OTHER">سایر</option>
          </Select>
        </FormField>
        <FormField label="تاریخ واریز">
          <DatePicker name="paidAt" defaultValue={payment?.paidAt} defaultToday={!payment} />
        </FormField>
        <FormField label="رسید" hint={payment?.receiptPath ? "رسید فعلی می‌ماند، مگر فایل تازه‌ای انتخاب کنید." : undefined}>
          <Input name="receipt" type="file" />
        </FormField>
        <FormField label="توضیح">
          <Textarea name="note" defaultValue={payment?.note ?? ""} />
        </FormField>
        {state && "error" in state && state.error ? (
          <p className="text-sm text-danger sm:col-span-2">{state.error}</p>
        ) : null}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" disabled={pending}>
            {pending ? "در حال ثبت..." : payment ? "ذخیره تغییرات" : "ثبت واریزی"}
          </Button>
          {done ? (
            <Button type="button" variant="outline" onClick={done}>
              انصراف
            </Button>
          ) : null}
        </div>
      </form>
  );
}
