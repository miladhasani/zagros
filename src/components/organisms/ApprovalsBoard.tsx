"use client";

import { approvePendingChangeAction, rejectPendingChangeAction } from "@/actions/approvals";
import { Button } from "@/components/atoms";
import { EmptyState } from "@/components/molecules";
import { useState } from "react";
import { useRouter } from "next/navigation";

export type ApprovalLine = {
  label: string;
  before: string;
  after: string;
};

export type ApprovalRequest = {
  id: string;
  name: string;
  submittedAt: string;
  lines: ApprovalLine[];
};

export function ApprovalsBoard({ requests }: { requests: ApprovalRequest[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!requests.length) {
    return <EmptyState title="تغییر در انتظاری نیست" description="وقتی کسی پروفایلش را ویرایش کند، درخواست اینجا دیده می‌شود." />;
  }

  async function decide(id: string, approve: boolean) {
    if (!approve && !confirm("این تغییر کنار گذاشته شود؟")) return;
    setBusyId(id);
    setError(null);
    const result = approve ? await approvePendingChangeAction(id) : await rejectPendingChangeAction(id);
    setBusyId(null);
    if (result && "error" in result && result.error) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className="grid gap-4">
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {requests.map((request) => (
        <article key={request.id} className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">{request.name}</h2>
            <p className="text-sm text-ink-muted">{request.submittedAt}</p>
          </div>
          {request.lines.length ? (
            <ul className="mt-4 grid gap-2 text-sm">
              {request.lines.map((line) => (
                <li key={line.label}>
                  <span className="font-medium text-ink">{line.label}: </span>
                  <span className="text-ink-muted">از {line.before} به {line.after}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-ink-muted">این درخواست با اطلاعات فعلی یکی است.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" disabled={busyId === request.id} onClick={() => void decide(request.id, true)}>
              {busyId === request.id ? "در حال ثبت..." : "تأیید"}
            </Button>
            <Button type="button" variant="outline" disabled={busyId === request.id} onClick={() => void decide(request.id, false)}>
              رد
            </Button>
          </div>
        </article>
      ))}
    </div>
  );
}
