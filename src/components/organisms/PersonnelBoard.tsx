"use client";

import {
  deletePersonnelAction,
  savePersonnelAction,
} from "@/actions/personnel";
import { Button, DatePicker, IconAction, Input, Select, Textarea } from "@/components/atoms";
import { AddButton, FormField, Modal } from "@/components/molecules";
import { DataTable } from "@/components/organisms/DataTable";
import { formatIbanInput } from "@/lib/building-accounts";
import { faDigits } from "@/lib/format";
import { formatCardNumber, sanitizeCardNumberInput, sanitizeNationalIdInput } from "@/lib/user";
import { sanitizeMobileInput, toLatinDigits } from "@/lib/phone";
import { useActionState, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export type PersonnelDocumentValue = {
  id: string;
  fileName: string;
  filePath: string;
  kindId: string;
  kindName: string;
};

export type PersonnelValue = {
  id: string;
  firstName: string;
  lastName: string;
  birthday: string | null;
  nationalId: string;
  insuranceNumber: string;
  phone1: string;
  phone2: string;
  address: string;
  cardNumber: string;
  iban: string;
  documents: PersonnelDocumentValue[];
};

export type DocumentKindOption = {
  id: string;
  name: string;
};

function personTitle(person: { firstName: string; lastName: string }) {
  const name = [person.firstName, person.lastName].filter(Boolean).join(" ");
  return name || "بدون نام";
}

export function PersonnelBoard({
  people,
  kinds,
}: {
  people: PersonnelValue[];
  kinds: DocumentKindOption[];
}) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const editing = people.find((person) => person.id === editingId) ?? null;

  const close = useCallback(() => {
    setOpen(false);
    setEditingId(null);
  }, []);

  return (
    <div className="grid gap-3">
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <AddButton
        label="همکار جدید"
        onClick={() => {
          setError(null);
          setEditingId(null);
          setFormKey((key) => key + 1);
          setOpen(true);
        }}
      />
      <DataTable
        id="personnel"
        rows={people}
        rowKey={(row) => row.id}
        emptyTitle="هنوز همکاری ثبت نشده"
        emptyDescription="افراد و شرکت‌هایی که ساختمان با آن‌ها کار می‌کند را با دکمه همکار جدید اضافه کنید."
        mobileTitle={(row) => personTitle(row)}
        columns={[
          { key: "firstName", header: "نام", render: (row) => row.firstName || "—" },
          { key: "lastName", header: "نام خانوادگی", render: (row) => row.lastName || "—" },
          {
            key: "phones",
            header: "تلفن",
            render: (row) => {
              const values = [row.phone1, row.phone2].filter(Boolean).map((value) => faDigits(value));
              return values.length ? values.join("، ") : "—";
            },
          },
          {
            key: "nationalId",
            header: "کد ملی",
            render: (row) => (row.nationalId ? faDigits(row.nationalId) : "—"),
          },
          {
            key: "documents",
            header: "مدارک",
            render: (row) => (row.documents.length ? faDigits(row.documents.length) : "—"),
          },
          {
            key: "actions",
            header: "عملیات",
            render: (row) => (
              <div className="flex items-center gap-1">
                <IconAction
                  label="ویرایش"
                  icon="pencil"
                  onClick={() => {
                    setError(null);
                    setEditingId(row.id);
                    setFormKey((key) => key + 1);
                    setOpen(true);
                  }}
                />
                <IconAction
                  label="حذف"
                  icon="trash"
                  variant="danger"
                  onClick={() => {
                    if (!confirm(`«${personTitle(row)}» و مدارک پیوستش حذف شود؟`)) return;
                    setError(null);
                    void deletePersonnelAction(row.id).then((result) => {
                      if (result && "error" in result && result.error) {
                        setError(result.error);
                        return;
                      }
                      router.refresh();
                    });
                  }}
                />
              </div>
            ),
          },
        ]}
      />
      <Modal open={open} title={editing ? "ویرایش همکار" : "همکار جدید"} onClose={close}>
        {open ? (
          <PersonnelForm key={`${formKey}-${editing?.id ?? "new"}`} person={editing} kinds={kinds} onDone={close} />
        ) : null}
      </Modal>
    </div>
  );
}

function PersonnelForm({
  person,
  kinds,
  onDone,
}: {
  person: PersonnelValue | null;
  kinds: DocumentKindOption[];
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(savePersonnelAction, null);
  const router = useRouter();
  const [firstName, setFirstName] = useState(person?.firstName ?? "");
  const [lastName, setLastName] = useState(person?.lastName ?? "");
  const [address, setAddress] = useState(person?.address ?? "");
  const [nationalId, setNationalId] = useState(person?.nationalId ? faDigits(person.nationalId) : "");
  const [insuranceNumber, setInsuranceNumber] = useState(
    person?.insuranceNumber ? faDigits(person.insuranceNumber) : "",
  );
  const [phone1, setPhone1] = useState(person?.phone1 ? faDigits(person.phone1) : "");
  const [phone2, setPhone2] = useState(person?.phone2 ? faDigits(person.phone2) : "");
  const [cardNumber, setCardNumber] = useState(person?.cardNumber ? formatCardNumber(person.cardNumber) : "");
  const [iban, setIban] = useState(person?.iban ? formatIbanInput(person.iban) : "");
  const [kept, setKept] = useState(person?.documents ?? []);
  const [drafts, setDrafts] = useState<{ key: string; kindId: string }[]>([]);

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      router.refresh();
      onDone();
    }
  }, [state, router, onDone]);

  return (
    <form action={action} className="grid gap-5">
      {person ? <input type="hidden" name="id" value={person.id} /> : null}
      <section className="grid gap-3">
        <h3 className="text-sm font-semibold text-ink">مشخصات هویتی</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="نام">
            <Input
              name="firstName"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              placeholder="نام یا نام شرکت"
            />
          </FormField>
          <FormField label="نام خانوادگی">
            <Input name="lastName" value={lastName} onChange={(event) => setLastName(event.target.value)} />
          </FormField>
          <FormField label="تاریخ تولد">
            <DatePicker name="birthday" defaultValue={person?.birthday} />
          </FormField>
          <FormField label="کد ملی">
            <Input
              name="nationalId"
              value={nationalId}
              onChange={(event) => setNationalId(faDigits(sanitizeNationalIdInput(event.target.value)))}
              inputMode="numeric"
              dir="ltr"
              maxLength={10}
            />
          </FormField>
          <FormField label="شماره بیمه">
            <Input
              name="insuranceNumber"
              value={insuranceNumber}
              onChange={(event) =>
                setInsuranceNumber(faDigits(toLatinDigits(event.target.value).replace(/\D/g, "").slice(0, 20)))
              }
              inputMode="numeric"
              dir="ltr"
              maxLength={20}
            />
          </FormField>
        </div>
      </section>
      <section className="grid gap-3 border-t border-border pt-4">
        <h3 className="text-sm font-semibold text-ink">اطلاعات تماس</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="تلفن ۱">
            <Input
              name="phone1"
              value={phone1}
              onChange={(event) => setPhone1(faDigits(sanitizeMobileInput(event.target.value)))}
              inputMode="tel"
              dir="ltr"
              maxLength={11}
            />
          </FormField>
          <FormField label="تلفن ۲">
            <Input
              name="phone2"
              value={phone2}
              onChange={(event) => setPhone2(faDigits(sanitizeMobileInput(event.target.value)))}
              inputMode="tel"
              dir="ltr"
              maxLength={11}
            />
          </FormField>
        </div>
        <FormField label="آدرس">
          <Textarea name="address" value={address} onChange={(event) => setAddress(event.target.value)} />
        </FormField>
      </section>
      <section className="grid gap-3 border-t border-border pt-4">
        <h3 className="text-sm font-semibold text-ink">حساب بانکی</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="شماره کارت">
            <Input
              name="cardNumber"
              value={cardNumber}
              onChange={(event) => setCardNumber(faDigits(sanitizeCardNumberInput(event.target.value)))}
              inputMode="numeric"
              autoComplete="off"
              dir="ltr"
              placeholder="۱۶ رقم"
              maxLength={16}
            />
          </FormField>
          <FormField label="شماره شبا">
            <Input
              name="iban"
              value={iban}
              onChange={(event) => setIban(formatIbanInput(event.target.value))}
              autoComplete="off"
              dir="ltr"
              placeholder="IR"
              maxLength={32}
            />
          </FormField>
        </div>
      </section>
      <section className="grid gap-3 border-t border-border pt-4">
        <div>
          <h3 className="text-sm font-semibold text-ink">مدارک</h3>
          <p className="mt-1 text-xs text-ink-faint">
            برای هر فایل یک نوع انتخاب کنید. انواع مدرک از مدیریت ← فهرست‌ها تعریف می‌شوند و انتخاب نوع اختیاری است.
          </p>
        </div>
        {kept.map((document) => (
          <div key={document.id} className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_14rem_auto]">
            <input type="hidden" name="keepDocument" value={document.id} />
            <FormField label="فایل">
              <a
                className="inline-flex min-h-[var(--touch)] items-center text-sm text-accent hover:underline"
                href={`/api/files?path=${encodeURIComponent(document.filePath)}`}
              >
                {document.fileName}
              </a>
            </FormField>
            <FormField label="نوع مدرک">
              <Select
                name="existingKind"
                value={document.kindId}
                onChange={(event) =>
                  setKept((rows) =>
                    rows.map((row) => (row.id === document.id ? { ...row, kindId: event.target.value } : row)),
                  )
                }
              >
                <option value="">بدون نوع</option>
                <KindOptions kinds={kinds} currentId={document.kindId} currentName={document.kindName} />
              </Select>
            </FormField>
            <IconAction label="حذف مدرک" icon="trash" variant="danger" onClick={() => setKept((rows) => rows.filter((row) => row.id !== document.id))} />
          </div>
        ))}
        {drafts.map((draft) => (
          <div key={draft.key} className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_14rem_auto]">
            <FormField label="فایل">
              <Input name="document" type="file" />
            </FormField>
            <FormField label="نوع مدرک">
              <Select
                name="documentKind"
                value={draft.kindId}
                onChange={(event) =>
                  setDrafts((rows) =>
                    rows.map((row) => (row.key === draft.key ? { ...row, kindId: event.target.value } : row)),
                  )
                }
              >
                <option value="">بدون نوع</option>
                {kinds.map((kind) => (
                  <option key={kind.id} value={kind.id}>
                    {kind.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <IconAction
              label="حذف"
              icon="trash"
              variant="danger"
              onClick={() => setDrafts((rows) => rows.filter((row) => row.key !== draft.key))}
            />
          </div>
        ))}
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setDrafts((rows) => [...rows, { key: `${Date.now()}-${rows.length}`, kindId: "" }])}
          >
            افزودن مدرک
          </Button>
        </div>
      </section>
      {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ذخیره..." : "ذخیره"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          انصراف
        </Button>
      </div>
    </form>
  );
}

function KindOptions({
  kinds,
  currentId,
  currentName,
}: {
  kinds: DocumentKindOption[];
  currentId: string;
  currentName: string;
}) {
  const options = [...kinds];
  if (currentId && currentName && !options.some((kind) => kind.id === currentId)) {
    options.push({ id: currentId, name: currentName });
  }
  return options.map((kind) => (
    <option key={kind.id} value={kind.id}>
      {kind.name}
    </option>
  ));
}
