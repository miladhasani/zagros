"use client";

import { updateBuildingAction } from "@/actions/billing";
import { Button, Card, Input } from "@/components/atoms";
import { FormField } from "@/components/molecules";
import {
  expireParts,
  formatCvvInput,
  formatCodeInput,
  formatDigitInput,
  formatIbanInput,
  type CommonBills,
  type PaymentAccount,
} from "@/lib/building-accounts";
import { faDigits } from "@/lib/format";
import { sanitizeLandlineInput } from "@/lib/phone";
import { formatCardNumber, sanitizeCardNumberInput } from "@/lib/user";
import { useActionState, useState } from "react";

export function BuildingForm({
  name,
  address,
  currency,
  operating,
  reserve,
  bills,
}: {
  name: string;
  address?: string | null;
  currency: string;
  operating: PaymentAccount;
  reserve: PaymentAccount;
  bills: CommonBills;
}) {
  const [state, action, pending] = useActionState(updateBuildingAction, null);
  return (
    <form action={action} className="grid gap-6">
      <Card>
        <div className="grid gap-4">
          <FormField label="نام ساختمان">
            <Input name="name" defaultValue={faDigits(name)} required />
          </FormField>
          <FormField label="آدرس">
            <Input name="address" defaultValue={address ? faDigits(address) : ""} />
          </FormField>
          <FormField label="واحد پول">
            <Input name="currency" defaultValue={currency} />
          </FormField>
        </div>
      </Card>
      <Card>
        <div className="grid gap-5">
          <div className="grid gap-1">
            <h2 className="text-base font-semibold text-ink">حساب‌های بانکی</h2>
            <p className="text-sm text-ink-muted">شماره کارت و شبا برای واریز شارژ و صندوق ذخیره. پر کردن این موردها اختیاری است.</p>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <AccountFields title="واریز شارژ" prefix="operating" account={operating} />
            <AccountFields title="واریز صندوق ذخیره" prefix="reserve" account={reserve} />
          </div>
        </div>
      </Card>
      <BillSections bills={bills} />
      {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      {state && "ok" in state && state.ok ? <p className="text-sm text-success">ذخیره شد.</p> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ذخیره..." : "ذخیره تنظیمات"}
        </Button>
      </div>
    </form>
  );
}

function BillSections({ bills }: { bills: CommonBills }) {
  const [telephone, setTelephone] = useState(() => faDigits(bills.telephone));

  return (
    <>
      <Card>
        <div className="grid gap-4">
          <h2 className="text-base font-semibold text-ink">برق مشاعات</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <CodeField name="electricityBill" label="شناسه قبض برق مشاعات" value={bills.electricity.billId} digits />
            <CodeField name="electricityFile" label="شماره پرونده" value={bills.electricity.fileNumber} />
            <CodeField name="electricitySubscription" label="شماره اشتراک" value={bills.electricity.subscription} />
            <CodeField name="electricityMeterBody" label="شماره بدنه کنتور" value={bills.electricity.meterBody} />
          </div>
        </div>
      </Card>
      <Card>
        <div className="grid gap-4">
          <h2 className="text-base font-semibold text-ink">آب مشاعات</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <CodeField name="waterBill" label="شناسه قبض آب مشاعات" value={bills.water.billId} digits />
            <CodeField name="waterMeterSerial" label="شماره سریال کنتور" value={bills.water.meterSerial} />
            <CodeField name="waterFile" label="شماره پرونده" value={bills.water.fileNumber} />
          </div>
        </div>
      </Card>
      <Card>
        <div className="grid gap-4">
          <h2 className="text-base font-semibold text-ink">گاز مشاعات</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <CodeField name="gasBill" label="شناسه قبض گاز مشاعات" value={bills.gas.billId} digits />
            <CodeField name="gasMeterSerial" label="شماره سریال کنتور" value={bills.gas.meterSerial} />
            <CodeField name="gasSubscription" label="شماره اشتراک" value={bills.gas.subscription} />
          </div>
        </div>
      </Card>
      <Card>
        <div className="grid gap-4">
          <h2 className="text-base font-semibold text-ink">تلفن مشاعات</h2>
          <FormField label="شماره تلفن مشاعات" hint="شماره ۸ رقمی، بدون کد شهر">
            <Input
              name="commonPhone"
              value={telephone}
              onChange={(event) => setTelephone(faDigits(sanitizeLandlineInput(event.target.value)))}
              inputMode="numeric"
              dir="ltr"
              autoComplete="off"
              maxLength={11}
              placeholder={faDigits("22334455")}
            />
          </FormField>
        </div>
      </Card>
    </>
  );
}

function CodeField({
  name,
  label,
  value,
  digits,
}: {
  name: string;
  label: string;
  value: string;
  digits?: boolean;
}) {
  const [current, setCurrent] = useState(() => faDigits(value));
  return (
    <FormField label={label}>
      <Input
        name={name}
        value={current}
        onChange={(event) =>
          setCurrent(digits ? formatDigitInput(event.target.value, 20) : formatCodeInput(event.target.value))
        }
        inputMode={digits ? "numeric" : "text"}
        dir="ltr"
        autoComplete="off"
      />
    </FormField>
  );
}

function AccountFields({
  title,
  prefix,
  account,
}: {
  title: string;
  prefix: string;
  account: PaymentAccount;
}) {
  const parts = expireParts(account.expire);
  const [cardNumber, setCardNumber] = useState(() => formatCardNumber(account.cardNumber));
  const [cvv2, setCvv2] = useState(() => formatCvvInput(account.cvv2));
  const [expireMonth, setExpireMonth] = useState(parts.month);
  const [expireYear, setExpireYear] = useState(parts.year);
  const [iban, setIban] = useState(() => formatIbanInput(account.iban));

  return (
    <fieldset className="grid gap-3">
      <legend className="text-sm font-semibold text-ink">{title}</legend>
      <FormField label="شماره کارت">
        <Input
          name={`${prefix}Card`}
          value={cardNumber}
          onChange={(event) => setCardNumber(faDigits(sanitizeCardNumberInput(event.target.value)))}
          inputMode="numeric"
          autoComplete="off"
          dir="ltr"
          placeholder="۱۶ رقم"
          maxLength={16}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="CVV2">
          <Input
            name={`${prefix}Cvv2`}
            value={cvv2}
            onChange={(event) => setCvv2(formatCvvInput(event.target.value))}
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            placeholder="۳ یا ۴ رقم"
            maxLength={4}
          />
        </FormField>
        <FormField label="ماه انقضا">
          <Input
            name={`${prefix}Month`}
            value={expireMonth}
            onChange={(event) => setExpireMonth(formatDigitInput(event.target.value, 2))}
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            placeholder="۱۲"
            maxLength={2}
          />
        </FormField>
        <FormField label="سال انقضا">
          <Input
            name={`${prefix}Year`}
            value={expireYear}
            onChange={(event) => setExpireYear(formatDigitInput(event.target.value, 2))}
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            placeholder="۰۸"
            maxLength={2}
          />
        </FormField>
      </div>
      <FormField label="شماره شبا">
        <Input
          name={`${prefix}Iban`}
          value={iban}
          onChange={(event) => setIban(formatIbanInput(event.target.value))}
          autoComplete="off"
          dir="ltr"
          placeholder="IR"
          maxLength={31}
        />
      </FormField>
    </fieldset>
  );
}
