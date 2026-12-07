"use client";

import { importUnitsAction } from "@/actions/units";
import { Button, Card, Input } from "@/components/atoms";
import { FormField } from "@/components/molecules";
import { faDigits } from "@/lib/format";
import { unitsToCsv, type UnitCsvRecord } from "@/lib/units-csv";
import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function resultText(created: number, updated: number, usersCreated: number, failed: number) {
  const parts: string[] = [];
  if (created) parts.push(`${faDigits(created)} واحد جدید ساخته شد`);
  if (updated) parts.push(`${faDigits(updated)} واحد به‌روز شد`);
  if (usersCreated) parts.push(`${faDigits(usersCreated)} کاربر جدید ساخته شد`);
  const summary = parts.join(" و ");
  if (!failed) return `${summary}.`;
  return `${summary}. ${faDigits(failed)} ردیف رد شد.`;
}

export function UnitsTransfer({ units }: { units: UnitCsvRecord[] }) {
  const [state, action, pending] = useActionState(importUnitsAction, null);
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!state || !("ok" in state) || !state.ok) return;
    if (!state.errors?.length && fileRef.current) fileRef.current.value = "";
    router.refresh();
  }, [state, router]);

  const rowErrors = state && "errors" in state ? (state.errors ?? []) : [];

  return (
    <Card>
      <h2 className="text-lg font-semibold">ورود و خروج فهرست</h2>
      <p className="mt-1 text-sm text-ink-muted">
        خروجی CSV را در اکسل ویرایش کنید و دوباره وارد کنید. واحدها با شماره واحد به‌روز می‌شوند و واحد
        جدید ساخته می‌شود. واحدهای خارج از فایل حذف نمی‌شوند، و عوض کردن شماره واحد، واحد قبلی را نگه
        می‌دارد.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => downloadCsv("units.csv", unitsToCsv(units))}>
          خروجی CSV
        </Button>
        <Button variant="ghost" onClick={() => downloadCsv("units-template.csv", unitsToCsv([]))}>
          الگوی خالی
        </Button>
      </div>
      <form action={action} className="mt-4">
        <FormField
          label="فایل CSV"
          htmlFor="units-csv"
          hint="رمزگذاری UTF-8. چند شماره را با | جدا کنید. اگر مالک یا مستاجر کاربر نباشد، حسابش ساخته می‌شود. نام و کد ملی را می‌توانید در ستون‌های جدا، هم‌ردیف همان شماره‌ها، بنویسید."
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              ref={fileRef}
              id="units-csv"
              name="file"
              type="file"
              accept=".csv,text/csv"
              required
              className="min-w-0 sm:flex-1"
            />
            <Button type="submit" disabled={pending} className="shrink-0">
              {pending ? "در حال ورود..." : "ورود واحدها"}
            </Button>
          </div>
        </FormField>
      </form>
      {state && "error" in state && state.error ? (
        <p className="mt-3 text-sm text-danger">{state.error}</p>
      ) : null}
      {state && "ok" in state && state.ok ? (
        <p className="mt-3 text-sm text-success">
          {resultText(state.created, state.updated, state.createdUsers.length, rowErrors.length)}
        </p>
      ) : null}
      {state && "ok" in state && state.ok && state.createdUsers.length ? (
        <div className="mt-3 rounded-[var(--radius-lg)] border border-accent bg-accent-soft p-4 text-accent-ink">
          <p>رمز یک‌بارمصرف کاربران تازه‌ساخته. فقط همین یک‌بار نمایش داده می‌شود.</p>
          <ul className="mt-2 grid max-h-60 gap-1 overflow-auto text-sm">
            {state.createdUsers.map((user) => (
              <li key={user.phone} className="flex flex-wrap items-baseline gap-x-3">
                <span>{user.name}</span>
                <span className="font-mono" dir="ltr">
                  {faDigits(user.phone)}
                </span>
                <span className="font-mono tracking-widest" dir="ltr">
                  {user.password}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {rowErrors.length ? (
        <ul className="mt-2 grid max-h-40 gap-1 overflow-auto text-sm text-danger">
          {rowErrors.map((item, index) => (
            <li key={`${index}-${item}`}>{item}</li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
