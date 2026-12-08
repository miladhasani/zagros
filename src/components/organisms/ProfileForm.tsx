"use client";

import { updateProfileAction } from "@/actions/auth";
import { Button, Card, Input } from "@/components/atoms";
import { FormField, MultiValueField } from "@/components/molecules";
import { faDigits } from "@/lib/format";
import { normalizeMobileField, sanitizeMobileInput } from "@/lib/phone";
import {
  formatCardNumber,
  normalizeCardField,
  sanitizeCardNumberInput,
  sanitizeNationalIdInput,
  userPhones,
} from "@/lib/user";
import { useActionState, useEffect, useState } from "react";

export function ProfileForm({
  firstName,
  lastName,
  phone,
  phones,
  phoneLabels,
  nationalId,
  cardNumbers,
  cardLabels,
  awaiting = false,
  requestLines = [],
}: {
  firstName: string;
  lastName: string;
  phone: string;
  phones: string[];
  phoneLabels: Record<string, string>;
  nationalId: string | null;
  cardNumbers: string[];
  cardLabels: Record<string, string>;
  awaiting?: boolean;
  requestLines?: { label: string; before: string; after: string }[];
}) {
  const [state, action, pending] = useActionState(updateProfileAction, null);
  const [givenName, setGivenName] = useState(firstName);
  const [familyName, setFamilyName] = useState(lastName);
  const [nid, setNid] = useState(nationalId ?? "");

  useEffect(() => {
    setGivenName(firstName);
    setFamilyName(lastName);
    setNid(nationalId ?? "");
  }, [firstName, lastName, nationalId]);

  return (
    <Card>
      <h2 className="mb-4 text-lg font-semibold">اطلاعات شخصی</h2>
      <form action={action} className="grid gap-4 sm:grid-cols-2">
        <FormField label="نام" htmlFor="firstName">
          <Input
            id="firstName"
            name="firstName"
            value={givenName}
            onChange={(event) => setGivenName(event.target.value)}
            required
          />
        </FormField>
        <FormField label="نام خانوادگی" htmlFor="lastName">
          <Input
            id="lastName"
            name="lastName"
            value={familyName}
            onChange={(event) => setFamilyName(event.target.value)}
            required
          />
        </FormField>
        <FormField label="کد ملی" htmlFor="nationalId">
          <Input
            id="nationalId"
            name="nationalId"
            value={faDigits(nid)}
            onChange={(event) => setNid(sanitizeNationalIdInput(event.target.value))}
            dir="ltr"
            inputMode="numeric"
            maxLength={10}
            placeholder="۱۰ رقم"
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField label="شماره موبایل" htmlFor="profile-phones">
            <MultiValueField
              id="profile-phones"
              name="phone"
              defaultValue={userPhones({ phone, phones })}
              placeholder={faDigits("0912xxxxxxx")}
              addLabel="افزودن شماره"
              emptyLabel="هنوز شماره‌ای ثبت نشده"
              duplicateLabel="این شماره از قبل ثبت شده"
              invalidLabel="شماره موبایل معتبر نیست"
              dir="ltr"
              inputMode="numeric"
              maxLength={11}
              formatInput={(value) => faDigits(sanitizeMobileInput(value))}
              formatValue={(value) => faDigits(value)}
              normalize={normalizeMobileField}
              noteName="phoneLabel"
              notes={phoneLabels}
              notePlaceholder="صاحب شماره"
            />
          </FormField>
        </div>
        <div className="sm:col-span-2">
          <FormField label="شماره کارت" htmlFor="profile-cards">
            <MultiValueField
              id="profile-cards"
              name="cardNumber"
              defaultValue={cardNumbers}
              placeholder="۱۶ رقم"
              addLabel="افزودن کارت"
              emptyLabel="هنوز کارتی ثبت نشده"
              duplicateLabel="این کارت از قبل ثبت شده"
              invalidLabel="شماره کارت معتبر نیست"
              dir="ltr"
              inputMode="numeric"
              maxLength={16}
              formatInput={(value) => faDigits(sanitizeCardNumberInput(value))}
              formatValue={formatCardNumber}
              normalize={normalizeCardField}
              noteName="cardLabel"
              notes={cardLabels}
              notePlaceholder="صاحب کارت"
            />
          </FormField>
        </div>
        {state && "error" in state && state.error ? (
          <p className="text-sm text-danger sm:col-span-2">{state.error}</p>
        ) : null}
        {state && "cleared" in state && state.cleared ? (
          <p className="text-sm text-success sm:col-span-2">درخواست در انتظار لغو شد و اطلاعات فعلی باقی ماند.</p>
        ) : null}
        {state && "ok" in state && state.ok && !("pending" in state && state.pending) && !("cleared" in state && state.cleared) ? (
          <p className="text-sm text-success sm:col-span-2">اطلاعات پروفایل ذخیره شد.</p>
        ) : null}
        {awaiting || (state && "pending" in state && state.pending) ? (
          <div className="grid gap-2 rounded-[var(--radius-md)] border border-warning bg-warning-soft p-3 text-sm text-ink sm:col-span-2">
            <p>تغییرات برای تأیید مدیرکل فرستاده شد. تا زمان تأیید، اطلاعات فعلی باقی می‌ماند.</p>
            {requestLines.length ? (
              <ul className="grid gap-1">
                {requestLines.map((line) => (
                  <li key={line.label}>
                    <span className="font-medium">{line.label}: </span>
                    از {line.before} به {line.after}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        <div className="sm:col-span-2">
          <Button type="submit" disabled={pending}>
            {pending ? "در حال ذخیره..." : "ذخیره تغییرات"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
