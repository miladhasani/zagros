"use client";

import { saveTelegramBotAction } from "@/actions/telegram";
import { Button, Card, Input } from "@/components/atoms";
import { FormField } from "@/components/molecules";
import { faDigits } from "@/lib/format";
import { useActionState } from "react";

export function TelegramBotForm({
  hasToken,
  username,
  enabled,
  publicUrl,
  webhookUrl,
  pendingUpdates,
  webhookError,
}: {
  hasToken: boolean;
  username: string;
  enabled: boolean;
  publicUrl: string;
  webhookUrl: string;
  pendingUpdates: number | null;
  webhookError: string;
}) {
  const [state, action, pending] = useActionState(saveTelegramBotAction, null);

  return (
    <form action={action} className="grid max-w-2xl gap-6">
      <Card>
        <div className="grid gap-4">
          <FormField
            label="توکن ربات"
            hint={hasToken ? "توکن ذخیره شده است. برای جایگزینی، توکن جدید را بنویسید." : "توکن را از BotFather بگیرید."}
          >
            <Input name="token" type="password" autoComplete="off" dir="ltr" placeholder={hasToken ? "••••••••" : ""} />
          </FormField>
          <FormField label="آدرس عمومی سامانه" hint="تلگرام فقط به آدرس https وصل می‌شود. مثال: https://zagros.example.com">
            <Input name="publicUrl" defaultValue={publicUrl} dir="ltr" placeholder="https://" />
          </FormField>
          <label className="flex min-h-[var(--touch)] items-center gap-3 text-sm">
            <input name="enabled" type="checkbox" value="on" defaultChecked={enabled} className="size-4 accent-accent" />
            ربات فعال باشد و پیام‌ها را جواب بدهد
          </label>
        </div>
      </Card>
      <Card>
        <div className="grid gap-2 text-sm">
          <h2 className="font-semibold text-ink">وضعیت</h2>
          <p>ربات: {username ? `@${username}` : "هنوز وصل نشده"}</p>
          <p className="break-all">وب‌هوک: {webhookUrl ? faDigits(webhookUrl) : "ثبت نشده"}</p>
          {pendingUpdates != null ? <p>پیام در انتظار: {faDigits(pendingUpdates)}</p> : null}
          {webhookError ? <p className="text-danger">{webhookError}</p> : null}
        </div>
      </Card>
      {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      {state && "ok" in state && state.ok ? <p className="text-sm text-success">ذخیره شد.</p> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ذخیره..." : "ذخیره ربات"}
        </Button>
      </div>
    </form>
  );
}
