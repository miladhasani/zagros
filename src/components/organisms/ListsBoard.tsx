"use client";

import {
  createExpenseCategoryAction,
  deleteExpenseCategoryAction,
  renameExpenseCategoryAction,
  restoreExpenseCategoryAction,
} from "@/actions/expenses";
import {
  createDocumentKindAction,
  deleteDocumentKindAction,
  renameDocumentKindAction,
  restoreDocumentKindAction,
} from "@/actions/personnel";
import { Badge, Button, IconAction, Input, Textarea } from "@/components/atoms";
import { AddButton, FormField, Modal } from "@/components/molecules";
import { DataTable } from "@/components/organisms/DataTable";
import { faDigits } from "@/lib/format";
import type { FundType } from "@prisma/client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export type ExpenseCategoryRow = {
  id: string;
  name: string;
  description: string;
  isActive: boolean;
  expenseCount: number;
};

export type DocumentKindRow = {
  id: string;
  name: string;
  isActive: boolean;
  documentCount: number;
};

export function ListsBoard({
  chargeCategories,
  reserveCategories,
  documentKinds,
}: {
  chargeCategories: ExpenseCategoryRow[];
  reserveCategories: ExpenseCategoryRow[];
  documentKinds: DocumentKindRow[];
}) {
  return (
    <div className="grid gap-8">
      <CategorySection
        fund="OPERATING"
        title="انواع هزینه شارژ"
        description="این مقادیر در صورت‌حساب هزینه‌های شارژ دیده می‌شوند. مالکان و مستأجران همان فهرست را می‌بینند. تغییر نام، هزینه‌های قبلی را به همان نوع وصل نگه می‌دارد."
        placeholder="مثلاً نظافت"
        categories={chargeCategories}
      />
      <CategorySection
        fund="RESERVE"
        title="انواع هزینه صندوق ذخیره"
        description="این مقادیر در صورت‌حساب صندوق ذخیره دیده می‌شوند. مالکان و مستأجران همان فهرست را می‌بینند. تغییر نام، هزینه‌های قبلی را به همان نوع وصل نگه می‌دارد."
        placeholder="مثلاً تعمیرات اساسی"
        categories={reserveCategories}
      />
      <DocumentKindSection kinds={documentKinds} />
    </div>
  );
}

function CategorySection({
  fund,
  title,
  description,
  placeholder,
  categories,
}: {
  fund: FundType;
  title: string;
  description: string;
  placeholder: string;
  categories: ExpenseCategoryRow[];
}) {
  const [editor, setEditor] = useState<"add" | ExpenseCategoryRow | null>(null);
  const renaming = editor && editor !== "add" ? editor : null;

  return (
    <section className="grid gap-3">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-ink-muted">{description}</p>
      </div>
      <AddButton label="افزودن" onClick={() => setEditor("add")} />
      <CategoryTable
        fund={fund}
        categories={categories}
        onRename={(row) => setEditor(row)}
      />
      <Modal
        open={editor !== null}
        size="md"
        title={renaming ? "ویرایش نوع" : "نوع جدید"}
        onClose={() => setEditor(null)}
      >
        {editor === "add" ? (
          <AddCategoryForm fund={fund} placeholder={placeholder} onDone={() => setEditor(null)} />
        ) : renaming ? (
          <RenameCategoryForm category={renaming} onDone={() => setEditor(null)} />
        ) : null}
      </Modal>
    </section>
  );
}

function AddCategoryForm({
  fund,
  placeholder,
  onDone,
}: {
  fund: FundType;
  placeholder: string;
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState(createExpenseCategoryAction, null);
  const [formKey, setFormKey] = useState(0);
  const router = useRouter();

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      setFormKey((key) => key + 1);
      router.refresh();
      onDone?.();
    }
  }, [state, router, onDone]);

  return (
    <form key={formKey} action={action} className="grid gap-4">
      <input type="hidden" name="fund" value={fund} />
      <FormField label="نوع جدید">
        <Input name="name" required placeholder={placeholder} />
      </FormField>
      <FormField label="شرح">
        <Textarea name="description" rows={3} placeholder="چه هزینه‌هایی در این نوع جمع می‌شوند" />
      </FormField>
      {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ثبت..." : "افزودن"}
        </Button>
        {onDone ? (
          <Button type="button" variant="outline" onClick={onDone}>
            انصراف
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function RenameCategoryForm({
  category,
  onDone,
}: {
  category: ExpenseCategoryRow;
  onDone: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  return (
    <form
      className="grid gap-4"
      action={async (formData) => {
        setPending(true);
        const result = await renameExpenseCategoryAction(formData);
        setPending(false);
        if (result && "error" in result && result.error) {
          setError(result.error);
          return;
        }
        setError(null);
        router.refresh();
        onDone();
      }}
    >
      <input type="hidden" name="id" value={category.id} />
      <FormField label="عنوان">
        <Input name="name" defaultValue={category.name} required />
      </FormField>
      <FormField label="شرح">
        <Textarea
          name="description"
          rows={3}
          defaultValue={category.description}
          placeholder="چه هزینه‌هایی در این نوع جمع می‌شوند"
        />
      </FormField>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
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

function CategoryTable({
  fund,
  categories,
  onRename,
}: {
  fund: FundType;
  categories: ExpenseCategoryRow[];
  onRename: (row: ExpenseCategoryRow) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  return (
    <div className="grid gap-3">
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <DataTable
        id={`expense-categories-${fund.toLowerCase()}`}
        rows={categories}
        rowKey={(row) => row.id}
        emptyTitle="هنوز نوعی تعریف نشده"
        emptyDescription="اولین نوع هزینه را با دکمه افزودن ثبت کنید."
        mobileTitle={(row) => row.name}
        columns={[
          {
            key: "name",
            header: "عنوان",
            render: (row) => row.name,
          },
          {
            key: "categoryDescription",
            header: "شرح",
            render: (row) => (row.description ? faDigits(row.description) : "—"),
          },
          {
            key: "usage",
            header: "هزینه‌های ثبت‌شده",
            render: (row) => faDigits(row.expenseCount),
          },
          {
            key: "status",
            header: "وضعیت",
            render: (row) =>
              row.isActive ? <Badge variant="success">فعال</Badge> : <Badge>خارج از فهرست</Badge>,
          },
          {
            key: "actions",
            header: "عملیات",
            render: (row) => (
              <div className="flex items-center gap-1">
                {row.isActive ? (
                  <>
                    <IconAction label="ویرایش" icon="pencil" onClick={() => onRename(row)} />
                    <IconAction
                      label="حذف"
                      icon="trash"
                      variant="danger"
                      onClick={() => {
                        const message =
                          row.expenseCount > 0
                            ? `این نوع در ${faDigits(row.expenseCount)} هزینه استفاده شده. از فهرست حذف می‌شود ولی هزینه‌های قبلی همان نوع را نگه می‌دارند.`
                            : "این نوع از فهرست حذف شود؟";
                        if (!confirm(message)) return;
                        setError(null);
                        void deleteExpenseCategoryAction(row.id).then(() => router.refresh());
                      }}
                    />
                  </>
                ) : (
                  <IconAction
                    label="بازگردانی به فهرست"
                    icon="restore"
                    variant="secondary"
                    onClick={() => {
                      void restoreExpenseCategoryAction(row.id).then(() => router.refresh());
                    }}
                  />
                )}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

function DocumentKindSection({ kinds }: { kinds: DocumentKindRow[] }) {
  const [editor, setEditor] = useState<"add" | DocumentKindRow | null>(null);
  const renaming = editor && editor !== "add" ? editor : null;

  return (
    <section className="grid gap-3">
      <div>
        <h2 className="text-lg font-semibold">انواع مدرک همکاران</h2>
        <p className="mt-1 text-sm text-ink-muted">
          این مقادیر کنار بارگذاری مدرک در فرم همکاران دیده می‌شوند. تغییر نام، مدرک‌های قبلی را به همان نوع وصل نگه می‌دارد.
        </p>
      </div>
      <AddButton label="افزودن" onClick={() => setEditor("add")} />
      <DocumentKindTable kinds={kinds} onRename={(row) => setEditor(row)} />
      <Modal
        open={editor !== null}
        size="md"
        title={renaming ? "تغییر نام" : "نوع جدید"}
        onClose={() => setEditor(null)}
      >
        {editor === "add" ? (
          <AddDocumentKindForm onDone={() => setEditor(null)} />
        ) : renaming ? (
          <RenameDocumentKindForm kind={renaming} onDone={() => setEditor(null)} />
        ) : null}
      </Modal>
    </section>
  );
}

function AddDocumentKindForm({ onDone }: { onDone: () => void }) {
  const [state, action, pending] = useActionState(createDocumentKindAction, null);
  const [formKey, setFormKey] = useState(0);
  const router = useRouter();

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      setFormKey((key) => key + 1);
      router.refresh();
      onDone();
    }
  }, [state, router, onDone]);

  return (
    <form key={formKey} action={action} className="grid gap-4">
      <FormField label="نوع جدید">
        <Input name="name" required placeholder="مثلاً کارت ملی" />
      </FormField>
      {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ثبت..." : "افزودن"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          انصراف
        </Button>
      </div>
    </form>
  );
}

function RenameDocumentKindForm({ kind, onDone }: { kind: DocumentKindRow; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  return (
    <form
      className="grid gap-4"
      action={async (formData) => {
        setPending(true);
        const result = await renameDocumentKindAction(formData);
        setPending(false);
        if (result && "error" in result && result.error) {
          setError(result.error);
          return;
        }
        setError(null);
        router.refresh();
        onDone();
      }}
    >
      <input type="hidden" name="id" value={kind.id} />
      <FormField label="عنوان">
        <Input name="name" defaultValue={kind.name} required />
      </FormField>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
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

function DocumentKindTable({
  kinds,
  onRename,
}: {
  kinds: DocumentKindRow[];
  onRename: (row: DocumentKindRow) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  return (
    <div className="grid gap-3">
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <DataTable
        id="document-kinds"
        rows={kinds}
        rowKey={(row) => row.id}
        emptyTitle="هنوز نوعی تعریف نشده"
        emptyDescription="اولین نوع مدرک را با دکمه افزودن ثبت کنید."
        mobileTitle={(row) => row.name}
        columns={[
          { key: "name", header: "عنوان", render: (row) => row.name },
          {
            key: "usage",
            header: "مدارک ثبت‌شده",
            render: (row) => faDigits(row.documentCount),
          },
          {
            key: "status",
            header: "وضعیت",
            render: (row) =>
              row.isActive ? <Badge variant="success">فعال</Badge> : <Badge>خارج از فهرست</Badge>,
          },
          {
            key: "actions",
            header: "عملیات",
            render: (row) => (
              <div className="flex items-center gap-1">
                {row.isActive ? (
                  <>
                    <IconAction label="تغییر نام" icon="pencil" onClick={() => onRename(row)} />
                    <IconAction
                      label="حذف"
                      icon="trash"
                      variant="danger"
                      onClick={() => {
                        const message =
                          row.documentCount > 0
                            ? `این نوع در ${faDigits(row.documentCount)} مدرک استفاده شده. از فهرست حذف می‌شود ولی مدرک‌های قبلی همان نوع را نگه می‌دارند.`
                            : "این نوع از فهرست حذف شود؟";
                        if (!confirm(message)) return;
                        setError(null);
                        void deleteDocumentKindAction(row.id).then(() => router.refresh());
                      }}
                    />
                  </>
                ) : (
                  <IconAction
                    label="بازگردانی به فهرست"
                    icon="restore"
                    variant="secondary"
                    onClick={() => {
                      void restoreDocumentKindAction(row.id).then(() => router.refresh());
                    }}
                  />
                )}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
