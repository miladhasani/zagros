"use client";

import { resetUserPasswordAction, restoreUserAction, softDeleteUserAction, toggleUserAction, upsertUserAction } from "@/actions/users";
import { Button, HoverTip, Icon, IconAction, Input } from "@/components/atoms";
import { FormField, MultiValueField, PickList } from "@/components/molecules";
import { faDigits } from "@/lib/format";
import { normalizeMobileField, sanitizeMobileInput } from "@/lib/phone";
import { formatCardNumber, normalizeCardField, sanitizeCardNumberInput, sanitizeNationalIdInput, userPhones } from "@/lib/user";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export type UserFormUnit = { id: string; number: string };

export type UserFormValue = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  phones: string[];
  phoneLabels: Record<string, string>;
  nationalId: string | null;
  cardNumbers: string[];
  cardLabels: Record<string, string>;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isActive: boolean;
  deletedAt: string | null;
  ownerUnitIds: string[];
  tenantUnitIds: string[];
};

export function UserForm({
  user,
  units,
  onCancel,
  onSaved,
  onDone,
}: {
  user?: UserFormValue;
  units: UserFormUnit[];
  onCancel?: () => void;
  onSaved?: (result: { password?: string; name?: string }) => void;
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState(upsertUserAction, null);
  const router = useRouter();
  const [nationalId, setNationalId] = useState(user?.nationalId ?? "");
  const savedFor = useRef<unknown>(null);

  useEffect(() => {
    if (!state || savedFor.current === state) return;
    const created = "password" in state && state.password;
    const updated = "ok" in state && state.ok;
    if (!created && !updated) return;
    savedFor.current = state;
    onSaved?.({
      password: created ? state.password : undefined,
      name: "name" in state ? state.name : undefined,
    });
    onDone?.();
    router.refresh();
  }, [state, router, onSaved, onDone]);

  return (
      <form action={action} className="grid gap-4 sm:grid-cols-2">
        {user ? <input type="hidden" name="id" value={user.id} /> : null}
        <FormField label="نام">
          <Input name="firstName" defaultValue={user?.firstName} />
        </FormField>
        <FormField label="نام خانوادگی">
          <Input name="lastName" defaultValue={user?.lastName} required />
        </FormField>
        <FormField label="کد ملی">
          <Input
            name="nationalId"
            dir="ltr"
            inputMode="numeric"
            maxLength={10}
            placeholder="۱۰ رقم"
            value={faDigits(nationalId)}
            onChange={(event) => setNationalId(sanitizeNationalIdInput(event.target.value))}
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField label="شماره موبایل" htmlFor="user-phones">
            <MultiValueField
              id="user-phones"
              name="phone"
              defaultValue={user ? userPhones(user) : []}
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
              notes={user?.phoneLabels}
              notePlaceholder="صاحب شماره"
            />
          </FormField>
        </div>
        <div className="sm:col-span-2">
          <FormField label="شماره کارت" htmlFor="user-cards">
            <MultiValueField
              id="user-cards"
              name="cardNumber"
              defaultValue={user?.cardNumbers ?? []}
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
              notes={user?.cardLabels}
              notePlaceholder="صاحب کارت"
            />
          </FormField>
        </div>
        {units.length ? (
          <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium text-ink">مالک واحدها</legend>
              <PickList
                name="ownerUnit"
                options={units.map((unit) => ({ id: unit.id, label: `واحد ${faDigits(unit.number)}` }))}
                selected={user?.ownerUnitIds ?? []}
                placeholder="افزودن واحد"
                emptyLabel="شماره واحد را بنویسید"
              />
            </fieldset>
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium text-ink">مستاجر واحدها</legend>
              <PickList
                name="tenantUnit"
                options={units.map((unit) => ({ id: unit.id, label: `واحد ${faDigits(unit.number)}` }))}
                selected={user?.tenantUnitIds ?? []}
                placeholder="افزودن واحد"
                emptyLabel="شماره واحد را بنویسید"
              />
            </fieldset>
          </div>
        ) : (
          <p className="text-xs text-ink-faint sm:col-span-2">ابتدا از بخش واحدها، واحد بسازید.</p>
        )}
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            name="isAdmin"
            defaultChecked={user?.isAdmin}
            disabled={user?.isSuperAdmin}
            className="size-4 accent-accent"
          />
          عضو هیئت مدیره
        </label>
        {user?.isSuperAdmin ? <input type="hidden" name="isAdmin" value="on" /> : null}
        {state && "error" in state && state.error ? (
          <p className="text-sm text-danger sm:col-span-2">{state.error}</p>
        ) : null}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" disabled={pending}>
            {pending ? "در حال ذخیره..." : user ? "ذخیره کاربر" : "ایجاد کاربر"}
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

export function UserRowActions({
  userId,
  deletedAt,
  onEdit,
}: {
  userId: string;
  deletedAt?: string | null;
  onEdit?: () => void;
}) {
  const [password, setPassword] = useState<string | null>(null);

  const router = useRouter();

  if (deletedAt) {
    return (
      <IconAction
        label="بازیابی"
        icon="restore"
        variant="secondary"
        onClick={() => {
          void restoreUserAction(userId).then(() => router.refresh());
        }}
      />
    );
  }

  return (
    <div className="flex items-center gap-1">
      {onEdit ? (
        <HoverTip label="ویرایش">
          <Button variant="outline" size="sm" className="size-9 min-h-9 px-0" aria-label="ویرایش" onClick={onEdit}>
            <Icon name="pencil" className="size-4" />
          </Button>
        </HoverTip>
      ) : null}
      <HoverTip label="فعال/غیرفعال">
        <Button
          variant="outline"
          size="sm"
          className="size-9 min-h-9 px-0"
          aria-label="فعال/غیرفعال"
          onClick={async () => {
            await toggleUserAction(userId);
          }}
        >
          <Icon name="power" className="size-4" />
        </Button>
      </HoverTip>
      <HoverTip label="رمز جدید">
        <Button
          variant="secondary"
          size="sm"
          className="size-9 min-h-9 px-0"
          aria-label="رمز جدید"
          onClick={async () => {
            const result = await resetUserPasswordAction(userId);
            if (result && "password" in result && result.password) setPassword(result.password);
          }}
        >
          <Icon name="key" className="size-4" />
        </Button>
      </HoverTip>
      <IconAction
        label="حذف"
        icon="trash"
        variant="danger"
        onClick={() => {
          if (
            !confirm(
              "این شخص از واحدهای فعلی برداشته می‌شود و دیگر در فهرست‌ها دیده نمی‌شود. سوابق قبلی می‌ماند. ادامه می‌دهید؟",
            )
          ) {
            return;
          }
          void softDeleteUserAction(userId).then((result) => {
            if (result && "error" in result && result.error) {
              alert(result.error);
              return;
            }
            router.refresh();
          });
        }}
      />
      {password ? (
        <span className="font-mono text-xs text-accent-ink" dir="ltr">
          {password}
        </span>
      ) : null}
    </div>
  );
}
