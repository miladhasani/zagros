"use client";

import { upsertUnitAction } from "@/actions/units";
import { Button, Input, Select, Textarea } from "@/components/atoms";
import { FormField, MultiValueField, PickList } from "@/components/molecules";
import { faDigits } from "@/lib/format";
import { displayName } from "@/lib/user";
import { normalizeLandline, sanitizeLandlineInput } from "@/lib/phone";
import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

export type UnitFormUser = { id: string; firstName: string; lastName: string; phone: string };

export type UnitFormValue = {
  id: string;
  number: string;
  floor: number | null;
  areaM2: string | null;
  parkingCount: number;
  storageCount: number;
  electricityBillId: string | null;
  gasBillId: string | null;
  waterBillId: string | null;
  phoneLines: string[];
  propertyId: string | null;
  postalCode: string | null;
  residentCount: number;
  notes: string | null;
  ownerIds: string[];
  tenantIds: string[];
  ownerPhones: string[];
  tenantPhones: string[];
};

function personOptions(users: UnitFormUser[]) {
  return users.map((user) => ({
    id: user.id,
    label: displayName(user) || faDigits(user.phone),
    hint: faDigits(user.phone),
  }));
}

export function UnitForm({
  unit,
  users,
  onCancel,
  onDone,
}: {
  unit?: UnitFormValue;
  users: UnitFormUser[];
  onCancel?: () => void;
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState(upsertUnitAction, null);
  const router = useRouter();
  const finished = useRef<unknown>(null);

  useEffect(() => {
    if (!state || !("ok" in state) || !state.ok || finished.current === state) return;
    finished.current = state;
    router.refresh();
    onDone?.();
  }, [state, router, onDone]);

  return (
      <form action={action} className="grid gap-4 sm:grid-cols-2">
        {unit ? <input type="hidden" name="id" value={unit.id} /> : null}
        <FormField label="شماره واحد">
          <Input name="number" defaultValue={unit ? faDigits(unit.number) : ""} required />
        </FormField>
        <FormField label="طبقه">
          <Input name="floor" defaultValue={unit?.floor == null ? "" : faDigits(unit.floor)} inputMode="numeric" />
        </FormField>
        <FormField label="متراژ">
          <Input name="areaM2" defaultValue={unit?.areaM2 ? faDigits(unit.areaM2) : ""} inputMode="decimal" />
        </FormField>
        <FormField label="تعداد پارکینگ">
          <Input name="parkingCount" defaultValue={faDigits(unit?.parkingCount ?? 0)} inputMode="numeric" />
        </FormField>
        <FormField label="تعداد انباری">
          <Input name="storageCount" defaultValue={faDigits(unit?.storageCount ?? 0)} inputMode="numeric" />
        </FormField>
        <FormField label="شناسه قبض برق">
          <Input name="electricityBillId" defaultValue={unit?.electricityBillId ? faDigits(unit.electricityBillId) : ""} dir="ltr" />
        </FormField>
        <FormField label="شناسه قبض گاز">
          <Input name="gasBillId" defaultValue={unit?.gasBillId ? faDigits(unit.gasBillId) : ""} dir="ltr" />
        </FormField>
        <FormField label="شناسه قبض آب">
          <Input name="waterBillId" defaultValue={unit?.waterBillId ? faDigits(unit.waterBillId) : ""} dir="ltr" />
        </FormField>
        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium text-ink">مالک</legend>
          {users.length ? (
            <PickList
              name="ownerUser"
              options={personOptions(users)}
              selected={unit?.ownerIds ?? []}
              placeholder="افزودن مالک"
              emptyLabel="نام یا موبایل را بنویسید"
            />
          ) : (
            <p className="text-xs text-ink-faint">ابتدا از بخش کاربران، حساب بسازید.</p>
          )}
        </fieldset>
        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium text-ink">مستاجر</legend>
          {users.length ? (
            <PickList
              name="tenantUser"
              options={personOptions(users)}
              selected={unit?.tenantIds ?? []}
              placeholder="افزودن مستاجر"
              emptyLabel="نام یا موبایل را بنویسید"
            />
          ) : (
            <p className="text-xs text-ink-faint">ابتدا از بخش کاربران، حساب بسازید.</p>
          )}
        </fieldset>
        <div className="sm:col-span-2">
          <FormField
            label="خطوط تلفن"
            htmlFor="unit-phone-lines"
            hint="شماره ۸ رقمی همین واحد، بدون کد شهر"
          >
            <MultiValueField
              id="unit-phone-lines"
              name="phoneLine"
              defaultValue={(unit?.phoneLines ?? []).map(normalizeLandline).filter(Boolean)}
              placeholder={faDigits("22334455")}
              addLabel="افزودن شماره"
              emptyLabel="هنوز خط تلفنی برای این واحد ثبت نشده"
              duplicateLabel="این شماره از قبل برای این واحد ثبت شده"
              invalidLabel="شماره تلفن ثابت باید ۸ رقم باشد"
              dir="ltr"
              inputMode="numeric"
              maxLength={11}
              formatInput={(value) => faDigits(sanitizeLandlineInput(value))}
              formatValue={(value) => faDigits(value)}
              normalize={normalizeLandline}
            />
          </FormField>
        </div>
        <FormField label="شماره شناسایی ملک">
          <Input name="propertyId" defaultValue={unit?.propertyId ? faDigits(unit.propertyId) : ""} dir="ltr" />
        </FormField>
        <FormField label="کد پستی ملک">
          <Input
            name="postalCode"
            defaultValue={unit?.postalCode ? faDigits(unit.postalCode) : ""}
            dir="ltr"
            inputMode="numeric"
            maxLength={10}
            placeholder="۱۰ رقم"
          />
        </FormField>
        <FormField label="تعداد نفرات ساکن" hint="۰ یعنی واحد خالی است">
          <Select name="residentCount" defaultValue={String(unit?.residentCount ?? 0)}>
            {Array.from({ length: 11 }, (_, count) => (
              <option key={count} value={count}>
                {count === 0 ? "۰ (خالی)" : faDigits(count)}
              </option>
            ))}
          </Select>
        </FormField>
        <div className="sm:col-span-2">
          <FormField label="یادداشت">
            <Textarea name="notes" defaultValue={unit?.notes ? faDigits(unit.notes) : ""} />
          </FormField>
        </div>
        {state && "error" in state && state.error ? (
          <p className="text-sm text-danger sm:col-span-2">{state.error}</p>
        ) : null}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" disabled={pending}>
            {pending ? "در حال ذخیره..." : "ذخیره واحد"}
          </Button>
          {onCancel ? (
            <Button type="button" variant="outline" onClick={onCancel}>
              انصراف
            </Button>
          ) : null}
        </div>
      </form>
  );
}
