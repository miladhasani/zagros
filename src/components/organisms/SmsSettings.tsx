"use client";

import { saveSmsSettingsAction, sendReminderSmsAction } from "@/actions/sms";
import { Badge, Button, Card, Icon, Input, Select, Textarea } from "@/components/atoms";
import { FormField, Modal } from "@/components/molecules";
import { faDigits, faMoney } from "@/lib/format";
import type { SmsReminder } from "@/lib/sms";
import { useActionState, useEffect, useMemo, useState, type FormEvent } from "react";

export function SmsSettingsDialog({
  hasKey,
  lineNumber,
  enabled,
  chargeTemplate,
  reserveTemplate,
  balance,
  balanceError,
}: {
  hasKey: boolean;
  lineNumber: string;
  enabled: boolean;
  chargeTemplate: string;
  reserveTemplate: string;
  balance: string;
  balanceError: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <Button onClick={() => setOpen(true)}>
        <Icon name="settings" className="size-4" />
        تنظیمات اتصال
      </Button>
      <Modal open={open} title="تنظیمات اتصال" size="md" onClose={() => setOpen(false)}>
        <SmsConnectionForm
          hasKey={hasKey}
          lineNumber={lineNumber}
          enabled={enabled}
          chargeTemplate={chargeTemplate}
          reserveTemplate={reserveTemplate}
          balance={balance}
          balanceError={balanceError}
          onDone={() => setOpen(false)}
        />
      </Modal>
    </div>
  );
}

function SmsConnectionForm({
  hasKey,
  lineNumber,
  enabled,
  chargeTemplate,
  reserveTemplate,
  balance,
  balanceError,
  onDone,
}: {
  hasKey: boolean;
  lineNumber: string;
  enabled: boolean;
  chargeTemplate: string;
  reserveTemplate: string;
  balance: string;
  balanceError: string;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(saveSmsSettingsAction, null);

  useEffect(() => {
    if (state && "ok" in state && state.ok) onDone();
  }, [state, onDone]);

  return (
    <form action={action} className="grid gap-4">
      <FormField label="کلید دسترسی" hint={hasKey ? "کلید ذخیره شده است. برای جایگزینی، کلید جدید را بنویسید." : "از پنل ایران‌پیامک، بخش خدمات و وب‌سرویس."}>
        <Input name="apiKey" type="password" autoComplete="off" dir="ltr" placeholder={hasKey ? "••••••••" : ""} />
      </FormField>
      <FormField label="شماره خط فرستنده" hint="همان خطی که در پنل پیامک برای ارسال دارید.">
        <Input name="lineNumber" defaultValue={lineNumber} dir="ltr" inputMode="numeric" />
      </FormField>
      <label className="flex min-h-[var(--touch)] items-center gap-3 text-sm">
        <input name="enabled" type="checkbox" value="on" defaultChecked={enabled} className="size-4 accent-accent" />
        ارسال پیامک فعال باشد
      </label>
      <FormField label="متن یادآوری شارژ" hint="جایگذارها: {building} {name} {unit} {month} {debt} {card}">
        <Textarea name="chargeTemplate" defaultValue={chargeTemplate} rows={3} />
      </FormField>
      <FormField label="متن یادآوری صندوق" hint="همان جایگذارها برای بدهی صندوق ذخیره.">
        <Textarea name="reserveTemplate" defaultValue={reserveTemplate} rows={3} />
      </FormField>
      <p className="text-sm text-ink-muted">موجودی: {balance || "هنوز وصل نشده"}</p>
      {balanceError ? <p className="text-sm text-danger">{balanceError}</p> : null}
      {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ذخیره..." : "ذخیره پیامک"}
        </Button>
      </div>
    </form>
  );
}

export function SmsReminderForm({
  ready,
  currency,
  chargeTemplate,
  reserveTemplate,
  charge,
  reserve,
}: {
  ready: boolean;
  currency: string;
  chargeTemplate: string;
  reserveTemplate: string;
  charge: SmsReminder[];
  reserve: SmsReminder[];
}) {
  const [fund, setFund] = useState("OPERATING");
  const [state, action, pending] = useActionState(sendReminderSmsAction, null);
  const rows = useMemo(() => {
    if (fund === "RESERVE") return reserve;
    if (fund === "BOTH") return [...charge, ...reserve];
    return charge;
  }, [fund, charge, reserve]);
  const deliverable = rows.filter((row) => row.deliverable).length;

  function confirmSend(event: FormEvent<HTMLFormElement>) {
    if (!deliverable) {
      event.preventDefault();
      return;
    }
    if (!confirm(`برای ${deliverable} شماره، پیامک یادآوری فرستاده شود؟`)) event.preventDefault();
  }

  return (
    <form action={action} onSubmit={confirmSend} className="grid gap-4">
      <Card>
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">یادآوری بدهی</h2>
            <Badge variant={ready ? "success" : "warning"}>{ready ? "آماده ارسال" : "اتصال ناقص است"}</Badge>
          </div>
          <p className="text-sm text-ink-muted">
            شارژ برای مستاجر واحد فرستاده می‌شود و اگر مستاجری نباشد برای مالک. صندوق ذخیره فقط برای مالک است. مبلغ، بدهی تا پایان ماه جاری است.
          </p>
          <FormField label="بدهی">
            <Select name="fund" value={fund} onChange={(event) => setFund(event.target.value)}>
              <option value="OPERATING">شارژ</option>
              <option value="RESERVE">صندوق ذخیره</option>
              <option value="BOTH">هر دو</option>
            </Select>
          </FormField>
          {fund !== "RESERVE" ? (
            <FormField label="متن این ارسال برای شارژ">
              <Textarea name="chargeTemplate" defaultValue={chargeTemplate} rows={3} />
            </FormField>
          ) : (
            <input type="hidden" name="chargeTemplate" value={chargeTemplate} />
          )}
          {fund !== "OPERATING" ? (
            <FormField label="متن این ارسال برای صندوق">
              <Textarea name="reserveTemplate" defaultValue={reserveTemplate} rows={3} />
            </FormField>
          ) : (
            <input type="hidden" name="reserveTemplate" value={reserveTemplate} />
          )}
          <p className="text-sm text-ink">
            {faDigits(deliverable)} شماره معتبر
            {rows.length !== deliverable ? ` · ${faDigits(rows.length - deliverable)} نفر بدون موبایل معتبر` : ""}
          </p>
          {rows.length ? (
            <ul className="grid max-h-80 gap-2 overflow-y-auto text-sm">
              {rows.map((row) => (
                <li key={`${row.fund}-${row.userId}-${row.unitNumber}`} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2">
                  <span>
                    {row.name} · واحد {faDigits(row.unitNumber)} · {row.fund === "OPERATING" ? "شارژ" : "صندوق"}
                  </span>
                  <span className="tabular-nums text-ink-muted">
                    {row.deliverable ? faDigits(row.phone) : "موبایل نامعتبر"} · {faMoney(row.debt, currency)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">برای این انتخاب، بدهی قابل یادآوری نیست.</p>
          )}
        </div>
      </Card>
      {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      {state && "ok" in state && state.ok ? (
        <p className="text-sm text-success">
          {faDigits(state.sent)} پیامک فرستاده شد
          {state.skipped ? ` · ${faDigits(state.skipped)} نفر به‌خاطر شماره نامعتبر جا ماندند` : ""}.
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={pending || !ready || !deliverable}>
          {pending ? "در حال ارسال..." : "ارسال یادآوری"}
        </Button>
      </div>
    </form>
  );
}
