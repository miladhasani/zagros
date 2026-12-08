"use client";

import { closePollAction, createPollAction, votePollAction } from "@/actions/polls";
import { Badge, Button, Card, Input, Textarea } from "@/components/atoms";
import { EmptyState, FormField } from "@/components/molecules";
import { faDigits } from "@/lib/format";
import { useActionState, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export type PollOptionView = {
  id: string;
  label: string;
  count: number;
  voters: string[];
};

export type PollView = {
  id: string;
  question: string;
  description: string;
  status: "OPEN" | "CLOSED";
  createdAt: string;
  options: PollOptionView[];
  total: number;
  myOptionId: string | null;
};

export function PollsBoard({
  polls,
  canManage,
  canVote,
}: {
  polls: PollView[];
  canManage: boolean;
  canVote: boolean;
}) {
  return (
    <div className="grid gap-6">
      {canManage ? <CreatePollForm /> : null}
      {polls.length ? (
        <div className="grid gap-4">
          {polls.map((poll) => (
            <PollCard key={poll.id} poll={poll} canManage={canManage} canVote={canVote} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="نظرسنجی‌ای ثبت نشده"
          description={canManage ? "موضوع و گزینه‌ها را بالا تعریف کنید." : "وقتی هیئت مدیره نظرسنجی باز کند، اینجا می‌توانید رأی بدهید."}
        />
      )}
    </div>
  );
}

function CreatePollForm() {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [description, setDescription] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [state, action, pending] = useActionState(createPollAction, null);

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      setQuestion("");
      setDescription("");
      setOptions(["", ""]);
      router.refresh();
    }
  }, [state, router]);

  return (
    <Card>
      <form action={action} className="grid gap-4">
        <h2 className="text-base font-semibold text-ink">نظرسنجی جدید</h2>
        <FormField label="موضوع">
          <Input name="question" value={question} maxLength={200} onChange={(event) => setQuestion(event.target.value)} />
        </FormField>
        <FormField label="توضیح" hint="اختیاری">
          <Textarea name="description" value={description} maxLength={2000} onChange={(event) => setDescription(event.target.value)} />
        </FormField>
        <div className="grid gap-3">
          <p className="text-sm font-medium text-ink">گزینه‌ها</p>
          {options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <Input
                name="option"
                value={option}
                maxLength={120}
                placeholder={`گزینه ${faDigits(index + 1)}`}
                onChange={(event) =>
                  setOptions((current) => current.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)))
                }
              />
              {options.length > 2 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setOptions((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                >
                  حذف
                </Button>
              ) : null}
            </div>
          ))}
          {options.length < 12 ? (
            <div>
              <Button type="button" variant="outline" size="sm" onClick={() => setOptions((current) => [...current, ""])}>
                افزودن گزینه
              </Button>
            </div>
          ) : null}
        </div>
        {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
        {state && "ok" in state && state.ok ? <p className="text-sm text-success">نظرسنجی باز شد.</p> : null}
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? "در حال ثبت..." : "ایجاد نظرسنجی"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PollCard({ poll, canManage, canVote }: { poll: PollView; canManage: boolean; canVote: boolean }) {
  const open = poll.status === "OPEN";
  const showResults = canManage || !open || Boolean(poll.myOptionId);

  return (
    <article className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <h2 className="text-base font-semibold text-ink">{poll.question}</h2>
          <p className="text-sm text-ink-muted">{poll.createdAt}</p>
        </div>
        <Badge variant={open ? "accent" : "default"}>{open ? "باز" : "بسته"}</Badge>
      </div>
      {poll.description ? <p className="mt-3 whitespace-pre-wrap text-sm text-ink">{poll.description}</p> : null}
      {showResults ? <Results poll={poll} /> : null}
      {canVote && open ? <VoteForm poll={poll} /> : null}
      {canManage && open ? <CloseForm pollId={poll.id} /> : null}
    </article>
  );
}

function Results({ poll }: { poll: PollView }) {
  return (
    <div className="mt-4 grid gap-3">
      {poll.options.map((option) => {
        const percent = poll.total ? Math.round((option.count / poll.total) * 100) : 0;
        const mine = poll.myOptionId === option.id;
        return (
          <div key={option.id} className="grid gap-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className={mine ? "font-semibold text-accent-ink" : "text-ink"}>
                {option.label}
                {mine ? " · رأی شما" : ""}
              </span>
              <span className="tabular-nums text-ink-muted">
                {faDigits(option.count)} رأی · {faDigits(percent)}٪
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-muted">
              <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
            </div>
            {option.voters.length ? <p className="text-xs text-ink-muted">{option.voters.join("، ")}</p> : null}
          </div>
        );
      })}
      <p className="text-xs text-ink-muted">جمع آرا: {faDigits(poll.total)}</p>
    </div>
  );
}

function VoteForm({ poll }: { poll: PollView }) {
  const router = useRouter();
  const [optionId, setOptionId] = useState(poll.myOptionId ?? "");
  const [state, action, pending] = useActionState(votePollAction, null);

  useEffect(() => {
    if (state && "ok" in state && state.ok) router.refresh();
  }, [state, router]);

  return (
    <form action={action} className="mt-4 grid gap-3">
      <input type="hidden" name="pollId" value={poll.id} />
      <input type="hidden" name="optionId" value={optionId} />
      <div className="grid gap-2">
        {poll.options.map((option) => (
          <label key={option.id} className="flex min-h-[var(--touch)] items-center gap-3 text-sm">
            <input
              type="radio"
              name={`choice-${poll.id}`}
              checked={optionId === option.id}
              onChange={() => setOptionId(option.id)}
              className="size-4 accent-accent"
            />
            {option.label}
          </label>
        ))}
      </div>
      {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      {state && "ok" in state && state.ok ? <p className="text-sm text-success">رأی شما ثبت شد.</p> : null}
      <div>
        <Button type="submit" disabled={pending || !optionId}>
          {pending ? "در حال ثبت..." : poll.myOptionId ? "تغییر رأی" : "ثبت رأی"}
        </Button>
      </div>
    </form>
  );
}

function CloseForm({ pollId }: { pollId: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(closePollAction, null);

  useEffect(() => {
    if (state && "ok" in state && state.ok) router.refresh();
  }, [state, router]);

  function confirmClose(event: FormEvent<HTMLFormElement>) {
    if (!confirm("این نظرسنجی بسته شود؟ پس از بستن، رأی جدید ثبت نمی‌شود.")) event.preventDefault();
  }

  return (
    <form action={action} onSubmit={confirmClose} className="mt-4">
      <input type="hidden" name="pollId" value={pollId} />
      {state && "error" in state && state.error ? <p className="mb-2 text-sm text-danger">{state.error}</p> : null}
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "در حال بستن..." : "بستن نظرسنجی"}
      </Button>
    </form>
  );
}
