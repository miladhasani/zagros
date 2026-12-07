"use client";

import {
  createAnnouncementAction,
  createPlanAction,
  createUtilityBillAction,
} from "@/actions/landing";
import { uploadDocumentAction } from "@/actions/documents";
import { Button, DatePicker, IconAction, Input, MoneyInput, Textarea } from "@/components/atoms";
import { FormField } from "@/components/molecules";
import { useDialogDone } from "@/components/molecules/Modal";
import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

function FormAlert({ state }: { state: { error?: string; ok?: boolean } | null }) {
  if (!state) return null;
  if ("error" in state && state.error) return <p className="text-sm text-danger">{state.error}</p>;
  return null;
}

function useCloseOnSuccess(state: { ok?: boolean } | null, onDone?: () => void) {
  const done = useDialogDone(onDone);
  const router = useRouter();
  const finished = useRef<unknown>(null);

  useEffect(() => {
    if (!state || !("ok" in state) || !state.ok || finished.current === state) return;
    finished.current = state;
    router.refresh();
    done?.();
  }, [state, router, done]);

  return done;
}

export function AnnouncementForm({ onDone }: { onDone?: () => void }) {
  const [state, action, pending] = useActionState(createAnnouncementAction, null);
  const done = useCloseOnSuccess(state, onDone);
  return (
    <form action={action} className="grid gap-3">
      <FormField label="عنوان">
        <Input name="title" required />
      </FormField>
      <FormField label="متن">
        <Textarea name="body" required />
      </FormField>
      <FormAlert state={state} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال انتشار..." : "انتشار خبر"}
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

export function UtilityBillForm({ onDone }: { onDone?: () => void }) {
  const [state, action, pending] = useActionState(createUtilityBillAction, null);
  const done = useCloseOnSuccess(state, onDone);
  return (
    <form action={action} className="grid gap-3">
      <FormField label="نوع (آب، برق، گاز...)">
        <Input name="type" required />
      </FormField>
      <FormField label="دوره">
        <DatePicker name="periodLabel" granularity="month" required placeholder="انتخاب ماه" />
      </FormField>
      <FormField label="مبلغ">
        <MoneyInput name="amount" />
      </FormField>
      <FormField label="فایل">
        <Input name="file" type="file" />
      </FormField>
      <FormAlert state={state} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ثبت..." : "ثبت قبض"}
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

export function FuturePlanForm({ onDone }: { onDone?: () => void }) {
  const [state, action, pending] = useActionState(createPlanAction, null);
  const done = useCloseOnSuccess(state, onDone);
  return (
    <form action={action} className="grid gap-3">
      <FormField label="عنوان">
        <Input name="title" required />
      </FormField>
      <FormField label="توضیح">
        <Textarea name="description" required />
      </FormField>
      <FormField label="زمان تقریبی">
        <DatePicker name="targetDate" />
      </FormField>
      <FormAlert state={state} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ثبت..." : "ثبت برنامه"}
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

export function DocumentForm({ onDone }: { onDone?: () => void }) {
  const [state, action, pending] = useActionState(uploadDocumentAction, null);
  const done = useCloseOnSuccess(state, onDone);
  return (
    <form action={action} className="grid gap-3">
      <FormField label="عنوان">
        <Input name="title" required />
      </FormField>
      <FormField label="توضیح">
        <Textarea name="description" />
      </FormField>
      <FormField label="فایل">
        <Input name="file" type="file" required />
      </FormField>
      <FormAlert state={state} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال بارگذاری..." : "بارگذاری"}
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

export function DeleteButton({
  action,
  label = "حذف",
}: {
  action: () => Promise<void>;
  label?: string;
}) {
  return (
    <IconAction
      label={label}
      icon="trash"
      variant="danger"
      onClick={() => {
        if (confirm("حذف شود؟")) void action();
      }}
    />
  );
}
