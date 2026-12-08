"use client";

import { replyFeedbackAction, submitFeedbackAction } from "@/actions/feedback";
import { Badge, Button, Card, Input, Textarea } from "@/components/atoms";
import { EmptyState, FormField } from "@/components/molecules";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export type FeedbackItem = {
  id: string;
  subject: string;
  body: string;
  status: "OPEN" | "ANSWERED";
  reply: string;
  createdAt: string;
  repliedAt: string;
  authorName: string;
  units: string;
  reviewerName: string;
};

export function FeedbackBoard({ items, canReview }: { items: FeedbackItem[]; canReview: boolean }) {
  return (
    <div className="grid gap-6">
      {canReview ? null : <ComposeForm />}
      {items.length ? (
        <div className="grid gap-4">
          {items.map((item) => (
            <FeedbackCard key={item.id} item={item} canReview={canReview} />
          ))}
        </div>
      ) : canReview ? (
        <EmptyState title="پیامی برای بررسی نیست" description="وقتی ساکنی نظر یا انتقاد بفرستد، اینجا دیده می‌شود." />
      ) : (
        <EmptyState title="هنوز پیامی نفرستاده‌اید" description="پس از ارسال، وضعیت بررسی و پاسخ هیئت مدیره اینجا می‌ماند." />
      )}
    </div>
  );
}

function ComposeForm() {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [state, action, pending] = useActionState(submitFeedbackAction, null);

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      setSubject("");
      setBody("");
      router.refresh();
    }
  }, [state, router]);

  return (
    <Card>
      <form action={action} className="grid gap-4">
        <FormField label="موضوع">
          <Input name="subject" value={subject} maxLength={120} onChange={(event) => setSubject(event.target.value)} />
        </FormField>
        <FormField label="متن پیام">
          <Textarea name="body" value={body} maxLength={2000} onChange={(event) => setBody(event.target.value)} />
        </FormField>
        {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
        {state && "ok" in state && state.ok ? <p className="text-sm text-success">پیام برای بررسی هیئت مدیره فرستاده شد.</p> : null}
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? "در حال ارسال..." : "ارسال"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function FeedbackCard({ item, canReview }: { item: FeedbackItem; canReview: boolean }) {
  return (
    <article className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <h2 className="text-base font-semibold text-ink">{item.subject}</h2>
          {canReview ? (
            <p className="text-sm text-ink-muted">
              {item.authorName}
              {item.units ? ` · ${item.units}` : ""}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={item.status === "OPEN" ? "warning" : "success"}>
            {item.status === "OPEN" ? "در انتظار بررسی" : "پاسخ داده شد"}
          </Badge>
          <p className="text-sm text-ink-muted">{item.createdAt}</p>
        </div>
      </div>
      <p className="mt-4 whitespace-pre-wrap text-sm text-ink">{item.body}</p>
      {item.reply ? (
        <div className="mt-4 rounded-[var(--radius-md)] bg-surface-muted px-4 py-3">
          <p className="text-xs text-ink-muted">
            پاسخ {item.reviewerName || "هیئت مدیره"}
            {item.repliedAt ? ` · ${item.repliedAt}` : ""}
          </p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-ink">{item.reply}</p>
        </div>
      ) : null}
      {canReview ? <ReplyForm id={item.id} initial={item.reply} answered={item.status === "ANSWERED"} /> : null}
    </article>
  );
}

function ReplyForm({ id, initial, answered }: { id: string; initial: string; answered: boolean }) {
  const router = useRouter();
  const [reply, setReply] = useState(initial);
  const [state, action, pending] = useActionState(replyFeedbackAction, null);

  useEffect(() => {
    if (state && "ok" in state && state.ok) router.refresh();
  }, [state, router]);

  return (
    <form action={action} className="mt-4 grid gap-3">
      <input type="hidden" name="id" value={id} />
      <FormField label={answered ? "به‌روزرسانی پاسخ" : "پاسخ هیئت مدیره"}>
        <Textarea name="reply" value={reply} maxLength={2000} onChange={(event) => setReply(event.target.value)} />
      </FormField>
      {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ثبت..." : answered ? "به‌روزرسانی پاسخ" : "ثبت پاسخ"}
        </Button>
      </div>
    </form>
  );
}
