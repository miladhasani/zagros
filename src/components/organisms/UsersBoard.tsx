"use client";

import { Badge, Button, HoverTip, Icon } from "@/components/atoms";
import { AddButton, Modal } from "@/components/molecules";
import { DataTable } from "@/components/organisms/DataTable";
import { UserForm, UserRowActions, type UserFormUnit, type UserFormValue } from "@/components/organisms/UserForms";
import { faDigits } from "@/lib/format";
import { displayName, formatCardNumber } from "@/lib/user";
import { useCallback, useState } from "react";

function stackedValues(values: string[], labels: Record<string, string>, format: (value: string) => string) {
  return (
    <span className="stacked-cell">
      {labeledItems(values, labels, format).map((item) => (
        <span key={item} className="stacked-item">
          {item}
        </span>
      ))}
    </span>
  );
}

function labeledItems(values: string[], labels: Record<string, string>, format: (value: string) => string) {
  const shown = values.filter(Boolean);
  if (!shown.length) return ["—"];
  return shown.map((value) => {
    const label = labels[value]?.trim();
    const text = format(value);
    return label ? `${text} (${label})` : text;
  });
}

export function UsersBoard({
  users,
  units,
}: {
  users: UserFormValue[];
  units: UserFormUnit[];
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [createdPassword, setCreatedPassword] = useState<{ name: string; password: string } | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const deletedCount = users.filter((user) => user.deletedAt).length;
  const visibleUsers = showDeleted ? users : users.filter((user) => !user.deletedAt);
  const editing = users.find((user) => user.id === editingId);

  function close() {
    setOpen(false);
    setEditingId(null);
  }

  const resetForm = useCallback((result?: { password?: string; name?: string }) => {
    setEditingId(null);
    setFormKey((key) => key + 1);
    if (result?.password) {
      setCreatedPassword({ name: result.name ?? "", password: result.password });
    }
  }, []);

  return (
    <div className="grid gap-6">
      {createdPassword ? (
        <div className="rounded-[var(--radius-lg)] border border-accent bg-accent-soft p-4 text-accent-ink">
          <p>رمز یک‌بارمصرف برای {createdPassword.name}:</p>
          <p className="mt-1 font-mono text-xl tracking-widest" dir="ltr">
            {createdPassword.password}
          </p>
          <p className="mt-2 text-sm">این رمز فقط همین یک‌بار نمایش داده می‌شود.</p>
        </div>
      ) : null}
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
        <AddButton
          label="کاربر جدید"
          onClick={() => {
            setCreatedPassword(null);
            setEditingId(null);
            setFormKey((key) => key + 1);
            setOpen(true);
          }}
        />
        {deletedCount ? (
          <Button variant="outline" onClick={() => setShowDeleted((current) => !current)}>
            {showDeleted ? "پنهان کردن حذف‌شده‌ها" : `نمایش حذف‌شده‌ها (${faDigits(deletedCount)})`}
          </Button>
        ) : null}
        </div>
        <DataTable
        id="users"
        rows={visibleUsers}
        rowKey={(row) => row.id}
        emptyTitle="کاربری ثبت نشده"
        mobileTitle={(row) => displayName(row)}
        columns={[
          { key: "firstName", header: "نام", render: (row) => row.firstName || "—" },
          { key: "lastName", header: "نام خانوادگی", render: (row) => row.lastName },
          {
            key: "phone",
            header: "شماره موبایل",
            render: (row) => stackedValues(row.phones.length ? row.phones : [row.phone], row.phoneLabels, faDigits),
          },
          { key: "nationalId", header: "کد ملی", render: (row) => (row.nationalId ? faDigits(row.nationalId) : "—") },
          {
            key: "cardNumber",
            header: "شماره کارت",
            render: (row) => stackedValues(row.cardNumbers, row.cardLabels, formatCardNumber),
          },
          {
            key: "active",
            header: "وضعیت",
            render: (row) => (row.deletedAt ? "حذف‌شده" : row.isActive ? "فعال" : "غیرفعال"),
          },
          {
            key: "roles",
            header: "نقش",
            render: (row) => (
              <div className="flex flex-wrap gap-1">
                {row.isSuperAdmin ? <Badge variant="accent">مدیرکل</Badge> : null}
                {row.isAdmin ? <Badge>هیئت مدیره</Badge> : null}
                {row.ownerUnitIds.map((id) => (
                  <Badge key={`o-${id}`} variant="success">
                    مالک {faDigits(units.find((unit) => unit.id === id)?.number ?? "")}
                  </Badge>
                ))}
                {row.tenantUnitIds.map((id) => (
                  <Badge key={`t-${id}`} variant="success">
                    مستاجر {faDigits(units.find((unit) => unit.id === id)?.number ?? "")}
                  </Badge>
                ))}
              </div>
            ),
          },
          {
            key: "actions",
            header: "عملیات",
            render: (row) => (
              <div className="flex items-center gap-1">
                {row.deletedAt ? null : (
                  <HoverTip label="ویرایش">
                    <Button
                      variant="outline"
                      size="sm"
                      className="size-9 min-h-9 px-0"
                      aria-label="ویرایش"
                      onClick={() => {
                        setCreatedPassword(null);
                        setEditingId(row.id);
                        setOpen(true);
                      }}
                    >
                      <Icon name="pencil" className="size-4" />
                    </Button>
                  </HoverTip>
                )}
                {row.isSuperAdmin ? null : <UserRowActions userId={row.id} deletedAt={row.deletedAt} />}
              </div>
            ),
          },
        ]}
        />
      </div>
      <Modal open={open} title={editing ? "ویرایش کاربر" : "کاربر جدید"} onClose={close}>
        <UserForm
          key={`${editing?.id ?? "new"}-${formKey}`}
          user={editing}
          units={units}
          onCancel={close}
          onSaved={(result) => {
            resetForm(result);
            setOpen(false);
          }}
        />
      </Modal>
    </div>
  );
}
