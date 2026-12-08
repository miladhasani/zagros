"use client";

import {
  applyOccasionalLevyAction,
  createOneTimeExpenseAction,
  deleteAmenityAction,
  deleteOccasionalCatalogAction,
  deleteOccasionalLevyAction,
  deleteOneTimeExpenseAction,
  saveGeneralExpensesAction,
  saveLateFineAction,
  saveReserveAmountAction,
  upsertAmenityAction,
  upsertOccasionalCatalogAction,
} from "@/actions/billing";
import { Button, Card, IconAction, Input, MoneyInput, Select } from "@/components/atoms";
import { AddButton, FormField, KeyAmountField, Modal, type KeyAmountRow } from "@/components/molecules";
import { DataTable } from "@/components/organisms/DataTable";
import { AMENITY_TYPE_LABEL, generalChargeShares } from "@/lib/billing";
import { faDigits, faMoney, parseMoneyInput } from "@/lib/format";
import { type LateFineRule, type LateFineSettings } from "@/lib/late-fine";
import { toLatinDigits } from "@/lib/phone";
import { AmenityType } from "@prisma/client";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export type ChargesUnit = { id: string; number: string; residentCount: number };

export type ChargesExpense = { kind: "CONSTANT" | "VARIABLE"; label: string; amount: string };

export type ChargesLevy = {
  id: string;
  unitId: string;
  amount: string;
  note: string | null;
  catalogName: string;
  kind: "OCCASIONAL" | "FINE";
};

export type OneTimeExpense = {
  id: string;
  unitId: string;
  amount: string;
  note: string | null;
  name: string;
  fund: "OPERATING" | "RESERVE";
};

export function ChargesBoard({
  currency,
  units,
  generalExpenses,
  reserveAmount,
  oneTimeExpenses,
  currentMonthLabel,
  lateFine,
  fines,
  amenities,
  levies,
  draftPeriodLabel,
}: {
  currency: string;
  units: ChargesUnit[];
  generalExpenses: ChargesExpense[];
  reserveAmount: string;
  oneTimeExpenses: OneTimeExpense[];
  currentMonthLabel: string;
  lateFine: LateFineSettings;
  fines: { id: string; name: string; amount: string }[];
  amenities: {
    id: string;
    type: AmenityType;
    name: string;
    monthlyFee: string;
    unitId: string | null;
  }[];
  levies: ChargesLevy[];
  draftPeriodLabel: string | null;
}) {
  return (
    <div className="grid gap-6">
      <GeneralChargeCard
        currency={currency}
        units={units}
        expenses={generalExpenses}
      />
      <ReserveChargeCard defaultAmount={reserveAmount} currency={currency} />
      <OneTimeExpenseCard
        expenses={oneTimeExpenses}
        units={units}
        currency={currency}
        currentMonthLabel={currentMonthLabel}
      />
      <LevyCatalogCard
        kind="FINE"
        title="جریمه‌ها"
        description="جریمه خسارت به مشاعات فقط وقتی به واحد اضافه می‌شود که خسارتی وارد شده باشد. جریمه دیرکرد جداگانه، هنگام ساخت دوره ماه جدید، روی بدهی پرداخت‌نشده ماه‌های قبل محاسبه می‌شود."
        lateFine={lateFine}
        namePlaceholder="مثلاً خسارت آسانسور"
        addLabel="افزودن نوع جریمه"
        applyError="برای ثبت جریمه، ابتدا یک دوره پیش‌نویس بسازید."
        catalog={fines}
        units={units}
        levies={levies.filter((row) => row.kind === "FINE")}
        draftPeriodLabel={draftPeriodLabel}
        currency={currency}
      />
      <AmenitiesCard amenities={amenities} units={units} currency={currency} />
    </div>
  );
}

function GeneralChargeCard({
  currency,
  units,
  expenses,
}: {
  currency: string;
  units: ChargesUnit[];
  expenses: ChargesExpense[];
}) {
  const [state, action, pending] = useActionState(saveGeneralExpensesAction, null);
  const router = useRouter();
  const [constants, setConstants] = useState<KeyAmountRow[]>(() =>
    expenses.filter((row) => row.kind === "CONSTANT").map((row) => ({ label: row.label, amount: row.amount })),
  );
  const [variables, setVariables] = useState<KeyAmountRow[]>(() =>
    expenses.filter((row) => row.kind === "VARIABLE").map((row) => ({ label: row.label, amount: row.amount })),
  );

  useEffect(() => {
    if (state && "ok" in state && state.ok) router.refresh();
  }, [state, router]);

  const constantTotal = useMemo(
    () => constants.reduce((sum, row) => sum + parseMoneyInput(row.amount), 0),
    [constants],
  );
  const variableTotal = useMemo(
    () => variables.reduce((sum, row) => sum + parseMoneyInput(row.amount), 0),
    [variables],
  );
  const totalPeople = units.reduce((sum, unit) => sum + unit.residentCount, 0);
  const sample = generalChargeShares({
    constantTotal,
    variableTotal,
    unitCount: units.length,
    totalPeople,
    residentCount: 1,
  });

  return (
    <Card>
      <h2 className="text-lg font-semibold">شارژ عمومی</h2>
      <p className="mt-1 text-sm text-ink-muted">
        هزینه‌های ثابت بین همه واحدها تقسیم می‌شود. هزینه‌های متغیر فقط به نسبت تعداد نفرات ساکن محاسبه می‌شود.
      </p>
      <form action={action} className="mt-5 grid gap-8">
        <FormField label="هزینه‌های ثابت">
          <KeyAmountField
            labelName="constantLabel"
            amountName="constantAmount"
            defaultValue={constants}
            addLabel="افزودن هزینه"
            emptyLabel="هنوز هزینه ثابتی ثبت نشده"
            labelPlaceholder="مثلاً نگهداری آسانسور"
            amountPlaceholder="مبلغ"
            onChange={setConstants}
          />
        </FormField>
        <FormField label="هزینه‌های متغیر">
          <KeyAmountField
            labelName="variableLabel"
            amountName="variableAmount"
            defaultValue={variables}
            addLabel="افزودن هزینه"
            emptyLabel="هنوز هزینه متغیری ثبت نشده"
            labelPlaceholder="مثلاً آب مشاع"
            amountPlaceholder="مبلغ"
            onChange={setVariables}
          />
        </FormField>
        <div className="rounded-[var(--radius-md)] border border-border bg-surface-muted p-4 text-sm">
          <p className="font-medium text-ink">نحوه محاسبه</p>
          <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <PreviewStat label="جمع ثابت" value={faMoney(constantTotal, currency)} />
            <PreviewStat
              label="سهم هر واحد از ثابت"
              value={units.length ? faMoney(sample.constantShare, currency) : "—"}
            />
            <PreviewStat label="جمع متغیر" value={faMoney(variableTotal, currency)} />
            <PreviewStat
              label="نرخ هر نفر"
              value={totalPeople ? faMoney(sample.perPersonRate, currency) : "—"}
            />
          </dl>
        </div>
        {state && "error" in state && state.error ? (
          <p className="text-sm text-danger">{state.error}</p>
        ) : null}
        {state && "ok" in state && state.ok ? (
          <p className="text-sm text-success">هزینه‌های شارژ عمومی ذخیره شد.</p>
        ) : null}
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? "در حال ذخیره..." : "ذخیره شارژ عمومی"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ReserveChargeCard({
  defaultAmount,
  currency,
}: {
  defaultAmount: string;
  currency: string;
}) {
  const [state, action, pending] = useActionState(saveReserveAmountAction, null);
  const router = useRouter();
  useEffect(() => {
    if (state && "ok" in state && state.ok) router.refresh();
  }, [state, router]);

  return (
    <Card>
      <h2 className="text-lg font-semibold">شارژ صندوق مالکین</h2>
      <p className="mt-1 text-sm text-ink-muted">
        مبلغ ماهانه برای هر واحد در صورت‌حساب صندوق ذخیره مالکین ثبت می‌شود. اجاره انباری مشاع هم به صندوق همان واحد اضافه می‌شود.
      </p>
      <form action={action} className="mt-5 grid gap-4 sm:grid-cols-2">
        <FormField label="مبلغ ماهانه هر واحد">
          <MoneyInput name="amount" defaultValue={defaultAmount} />
        </FormField>
        <p className="self-end text-sm text-ink-faint">واحد پول: {currency}</p>
        {state && "error" in state && state.error ? (
          <p className="text-sm text-danger sm:col-span-2">{state.error}</p>
        ) : null}
        {state && "ok" in state && state.ok ? (
          <p className="text-sm text-success sm:col-span-2">مبلغ صندوق ذخیره ذخیره شد.</p>
        ) : null}
        <div className="sm:col-span-2">
          <Button type="submit" disabled={pending}>
            {pending ? "در حال ذخیره..." : "ذخیره مبلغ صندوق"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

const FUND_DESTINATION: Record<OneTimeExpense["fund"], string> = {
  OPERATING: "شارژ (ساکن یا مستاجر)",
  RESERVE: "صندوق ذخیره (مالک)",
};

function OneTimeExpenseCard({
  expenses,
  units,
  currency,
  currentMonthLabel,
}: {
  expenses: OneTimeExpense[];
  units: ChargesUnit[];
  currency: string;
  currentMonthLabel: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <Card>
      <h2 className="text-lg font-semibold">هزینه یک‌باره</h2>
      <p className="mt-1 text-sm text-ink-muted">
        این هزینه فقط یک بار، روی بدهی {currentMonthLabel} همان واحد می‌نشیند و به ماه‌های بعد نمی‌رود. شارژ را
        ساکن یا مستاجر می‌پردازد و صندوق ذخیره را مالک.
      </p>
      <div className="mt-5 grid gap-3">
        <AddButton label="ثبت هزینه یک‌باره" onClick={() => setOpen(true)} />
        <DataTable
          id="charge-one-time-expenses"
          rows={expenses}
          rowKey={(row) => row.id}
          emptyTitle="هزینه یک‌باره‌ای برای این ماه ثبت نشده"
          mobileTitle={(row) => faDigits(row.name)}
          columns={[
            { key: "name", header: "نام", render: (row) => faDigits(row.name) },
            {
              key: "unit",
              header: "واحد",
              render: (row) => {
                const number = units.find((unit) => unit.id === row.unitId)?.number;
                return number ? faDigits(number) : "—";
              },
            },
            { key: "fund", header: "مقصد", render: (row) => FUND_DESTINATION[row.fund] },
            { key: "note", header: "توضیح", render: (row) => (row.note ? faDigits(row.note) : "—") },
            {
              key: "amount",
              header: "مبلغ",
              numeric: true,
              render: (row) => faMoney(parseMoneyInput(row.amount), currency),
            },
            {
              key: "actions",
              header: "عملیات",
              render: (row) => (
                <IconAction
                  label="حذف"
                  icon="trash"
                  variant="danger"
                  onClick={() => {
                    void deleteOneTimeExpenseAction(row.id).then(() => router.refresh());
                  }}
                />
              ),
            },
          ]}
        />
      </div>
      <Modal open={open} size="md" title="ثبت هزینه یک‌باره" onClose={() => setOpen(false)}>
        <OneTimeExpenseForm units={units} onDone={() => setOpen(false)} />
      </Modal>
    </Card>
  );
}

function OneTimeExpenseForm({ units, onDone }: { units: ChargesUnit[]; onDone: () => void }) {
  const [state, action, pending] = useActionState(createOneTimeExpenseAction, null);
  const router = useRouter();
  const finished = useRef<unknown>(null);

  useEffect(() => {
    if (!state || !("ok" in state) || !state.ok || finished.current === state) return;
    finished.current = state;
    router.refresh();
    onDone();
  }, [state, router, onDone]);

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <FormField label="نام">
        <Input name="name" required placeholder="مثلاً آسانسور باری" />
      </FormField>
      <FormField label="مبلغ">
        <MoneyInput name="amount" defaultValue="0" />
      </FormField>
      <FormField label="واحد">
        <Select name="unitId" disabled={!units.length}>
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              واحد {faDigits(unit.number)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="مقصد">
        <Select name="fund" defaultValue="OPERATING">
          <option value="OPERATING">شارژ (ساکن یا مستاجر)</option>
          <option value="RESERVE">صندوق ذخیره (مالک)</option>
        </Select>
      </FormField>
      <div className="sm:col-span-2">
        <FormField label="توضیح">
          <Input name="note" placeholder="اختیاری" />
        </FormField>
      </div>
      {state && "error" in state && state.error ? (
        <p className="text-sm text-danger sm:col-span-2">{state.error}</p>
      ) : null}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending || !units.length}>
          {pending ? "در حال ثبت..." : "ثبت هزینه یک‌باره"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          انصراف
        </Button>
      </div>
    </form>
  );
}

function countText(value: number) {
  return value > 0 ? faDigits(value) : "";
}

function LateFineFields({
  title,
  hint,
  prefix,
  rule,
  onChange,
}: {
  title: string;
  hint: string;
  prefix: "operating" | "reserve";
  rule: LateFineRule;
  onChange: (rule: LateFineRule) => void;
}) {
  return (
    <div className="grid gap-3 rounded-[var(--radius-md)] border border-border p-4">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          name={`${prefix}Enabled`}
          type="checkbox"
          value="on"
          checked={rule.enabled}
          onChange={(event) => onChange({ ...rule, enabled: event.target.checked })}
          className="size-4 accent-accent"
        />
        {title}
      </label>
      <p className="text-xs text-ink-muted">{hint}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="ماه پرداخت‌نشده">
          <Input
            name={`${prefix}Months`}
            inputMode="numeric"
            value={countText(rule.months)}
            onChange={(event) => {
              const latin = toLatinDigits(event.target.value).replace(/\D/g, "");
              onChange({ ...rule, months: latin ? Number(latin) : 0 });
            }}
          />
        </FormField>
        <FormField label="درصد جریمه">
          <Input
            name={`${prefix}Percent`}
            inputMode="decimal"
            value={countText(rule.percent)}
            onChange={(event) => {
              const latin = toLatinDigits(event.target.value).replace(/[^\d.]/g, "");
              onChange({ ...rule, percent: latin ? Number(latin) : 0 });
            }}
          />
        </FormField>
      </div>
    </div>
  );
}

function LateFineForm({ settings, currency }: { settings: LateFineSettings; currency: string }) {
  const [state, action, pending] = useActionState(saveLateFineAction, null);
  const router = useRouter();
  const [operating, setOperating] = useState(settings.operating);
  const [reserve, setReserve] = useState(settings.reserve);

  useEffect(() => {
    setOperating(settings.operating);
    setReserve(settings.reserve);
  }, [settings]);

  useEffect(() => {
    if (state && "ok" in state && state.ok) router.refresh();
  }, [state, router]);

  return (
    <form action={action} className="mt-5 grid gap-4">
      <h3 className="font-medium">جریمه دیرکرد</h3>
      <p className="text-sm text-ink-muted">
        اگر بدهی ماه‌های قبل به تعداد ماه تعیین‌شده هنوز مانده باشد، روز ساخت دوره ماه جدید همان درصد از بدهی پیشین به
        صورت‌حساب همان ماه اضافه می‌شود. بدهی ماه جدید در این درصد حساب نمی‌شود. شارژ را ساکن یا مستاجر می‌پردازد و
        صندوق ذخیره را مالک.
      </p>
      <p className="text-xs text-ink-faint">
        مثلاً شارژ ماهانه {faMoney(2_000_000, currency)} که دو ماه پرداخت نشده: در شروع ماه سوم، ۱۰٪ از{" "}
        {faMoney(4_000_000, currency)} یعنی {faMoney(400_000, currency)} جریمه می‌شود و بدهی پایان ماه{" "}
        {faMoney(6_400_000, currency)} است.
      </p>
      <LateFineFields
        title="شارژ"
        hint="برای بدهی شارژ ماه‌های قبل."
        prefix="operating"
        rule={operating}
        onChange={setOperating}
      />
      <LateFineFields
        title="صندوق ذخیره"
        hint="برای بدهی صندوق ماه‌های قبل. جدا از شارژ محاسبه می‌شود."
        prefix="reserve"
        rule={reserve}
        onChange={setReserve}
      />
      {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      {state && "ok" in state && state.ok ? <p className="text-sm text-success">جریمه دیرکرد ذخیره شد.</p> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ذخیره..." : "ذخیره جریمه دیرکرد"}
        </Button>
      </div>
    </form>
  );
}

function LevyCatalogCard({
  kind,
  title,
  description,
  namePlaceholder,
  addLabel,
  applyError,
  catalog,
  units,
  levies,
  draftPeriodLabel,
  currency,
  lateFine,
}: {
  kind: "OCCASIONAL" | "FINE";
  title: string;
  description: string;
  namePlaceholder: string;
  addLabel: string;
  applyError: string;
  catalog: { id: string; name: string; amount: string }[];
  units: ChargesUnit[];
  levies: ChargesLevy[];
  draftPeriodLabel: string | null;
  currency: string;
  lateFine?: LateFineSettings;
}) {
  const router = useRouter();
  const [addingType, setAddingType] = useState(false);
  const [applying, setApplying] = useState(false);
  const applyLabel = kind === "FINE" ? "ثبت جریمه برای واحد" : "ثبت برای واحد";

  return (
    <Card>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-ink-muted">{description}</p>
      {lateFine ? <LateFineForm settings={lateFine} currency={currency} /> : null}
      <div className="mt-5 grid gap-3">
        <h3 className="font-medium">{kind === "FINE" ? "انواع جریمه" : "انواع شارژ"}</h3>
        <AddButton label={addLabel} onClick={() => setAddingType(true)} />
        <DataTable
          id={`charge-${kind.toLowerCase()}-catalog`}
          rows={catalog}
          rowKey={(row) => row.id}
          emptyTitle="هنوز نوعی تعریف نشده"
          mobileTitle={(row) => faDigits(row.name)}
          columns={[
            { key: "name", header: "نام", render: (row) => faDigits(row.name) },
            {
              key: "amount",
              header: "مبلغ پیش‌فرض",
              numeric: true,
              render: (row) => faMoney(parseMoneyInput(row.amount), currency),
            },
            {
              key: "actions",
              header: "عملیات",
              render: (row) => (
                <IconAction
                  label="حذف"
                  icon="trash"
                  variant="danger"
                  onClick={() => {
                    void deleteOccasionalCatalogAction(row.id).then(() => router.refresh());
                  }}
                />
              ),
            },
          ]}
        />
      </div>
      <div className="mt-6 grid gap-3">
        <h3 className="font-medium">اعمال روی واحد</h3>
        {draftPeriodLabel ? (
          <p className="text-xs text-ink-faint">ثبت روی دوره پیش‌نویس {draftPeriodLabel}</p>
        ) : (
          <p className="text-xs text-danger">{applyError}</p>
        )}
        <AddButton
          label={applyLabel}
          disabled={!draftPeriodLabel || !catalog.length}
          onClick={() => setApplying(true)}
        />
        <DataTable
          id={`charge-${kind.toLowerCase()}-levies`}
          rows={levies}
          rowKey={(row) => row.id}
          emptyTitle="موردی برای واحد ثبت نشده"
          mobileTitle={(row) => faDigits(row.catalogName)}
          columns={[
            { key: "name", header: kind === "FINE" ? "جریمه" : "شارژ", render: (row) => faDigits(row.catalogName) },
            {
              key: "unit",
              header: "واحد",
              render: (row) => {
                const number = units.find((unit) => unit.id === row.unitId)?.number;
                return number ? faDigits(number) : "—";
              },
            },
            { key: "note", header: "توضیح", render: (row) => (row.note ? faDigits(row.note) : "—") },
            {
              key: "amount",
              header: "مبلغ",
              numeric: true,
              render: (row) => faMoney(parseMoneyInput(row.amount), currency),
            },
            {
              key: "actions",
              header: "عملیات",
              render: (row) => (
                <IconAction
                  label="حذف"
                  icon="trash"
                  variant="danger"
                  onClick={() => {
                    void deleteOccasionalLevyAction(row.id).then(() => router.refresh());
                  }}
                />
              ),
            },
          ]}
        />
      </div>
      <Modal open={addingType} size="md" title={addLabel} onClose={() => setAddingType(false)}>
        <CatalogForm
          kind={kind}
          namePlaceholder={namePlaceholder}
          submitLabel={addLabel}
          onDone={() => setAddingType(false)}
        />
      </Modal>
      <Modal open={applying} title={applyLabel} onClose={() => setApplying(false)}>
        <ApplyLevyForm
          kind={kind}
          catalog={catalog}
          units={units}
          submitLabel={applyLabel}
          onDone={() => setApplying(false)}
        />
      </Modal>
    </Card>
  );
}

function CatalogForm({
  kind,
  namePlaceholder,
  submitLabel,
  onDone,
}: {
  kind: "OCCASIONAL" | "FINE";
  namePlaceholder: string;
  submitLabel: string;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(upsertOccasionalCatalogAction, null);
  const router = useRouter();
  const finished = useRef<unknown>(null);

  useEffect(() => {
    if (!state || !("ok" in state) || !state.ok || finished.current === state) return;
    finished.current = state;
    router.refresh();
    onDone();
  }, [state, router, onDone]);

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="kind" value={kind} />
      <FormField label="نام">
        <Input name="name" required placeholder={namePlaceholder} />
      </FormField>
      <FormField label="مبلغ پیش‌فرض">
        <MoneyInput name="amount" defaultValue="0" />
      </FormField>
      {state && "error" in state && state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ذخیره..." : submitLabel}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          انصراف
        </Button>
      </div>
    </form>
  );
}

function ApplyLevyForm({
  kind,
  catalog,
  units,
  submitLabel,
  onDone,
}: {
  kind: "OCCASIONAL" | "FINE";
  catalog: { id: string; name: string; amount: string }[];
  units: ChargesUnit[];
  submitLabel: string;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(applyOccasionalLevyAction, null);
  const router = useRouter();
  const [selectedCatalog, setSelectedCatalog] = useState(catalog[0]?.id ?? "");
  const selected = catalog.find((item) => item.id === selectedCatalog);
  const finished = useRef<unknown>(null);

  useEffect(() => {
    if (!state || !("ok" in state) || !state.ok || finished.current === state) return;
    finished.current = state;
    router.refresh();
    onDone();
  }, [state, router, onDone]);

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <FormField label={kind === "FINE" ? "نوع جریمه" : "نوع شارژ"}>
        <Select
          name="catalogItemId"
          value={selectedCatalog}
          onChange={(event) => setSelectedCatalog(event.target.value)}
          disabled={!catalog.length}
        >
          {catalog.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="واحد">
        <Select name="unitId" disabled={!units.length}>
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              واحد {faDigits(unit.number)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="مبلغ">
        <MoneyInput name="amount" defaultValue={selected?.amount ?? "0"} key={selectedCatalog} />
      </FormField>
      <FormField label="توضیح">
        <Input name="note" placeholder="اختیاری" />
      </FormField>
      {state && "error" in state && state.error ? (
        <p className="text-sm text-danger sm:col-span-2">{state.error}</p>
      ) : null}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending || !catalog.length}>
          {pending ? "در حال ثبت..." : submitLabel}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          انصراف
        </Button>
      </div>
    </form>
  );
}

type AmenityRow = {
  id: string;
  type: AmenityType;
  name: string;
  monthlyFee: string;
  unitId: string | null;
};

function AmenitiesCard({
  amenities,
  units,
  currency,
}: {
  amenities: AmenityRow[];
  units: ChargesUnit[];
  currency: string;
}) {
  const router = useRouter();
  const [editor, setEditor] = useState<"add" | AmenityRow | null>(null);
  const editing = editor && editor !== "add" ? editor : null;

  return (
    <Card>
      <h2 className="text-lg font-semibold">امکانات اشتراکی</h2>
      <p className="mt-1 text-sm text-ink-muted">
        انباری، پارکینگ یا فضای اضافه ساختمان را اینجا تعریف کنید و به واحد واگذار کنید. اجاره انباری مشاع درآمد صندوق ذخیره مالکین است. پارکینگ و سایر امکانات به شارژ همان واحد اضافه می‌شود.
      </p>
      <div className="mt-5 grid gap-3">
        <AddButton label="افزودن امکان" onClick={() => setEditor("add")} />
        <DataTable
          id="charge-amenities"
          rows={amenities}
          rowKey={(row) => row.id}
          emptyTitle="هنوز امکان اشتراکی تعریف نشده است"
          mobileTitle={(row) => faDigits(row.name)}
          columns={[
            { key: "type", header: "نوع", render: (row) => AMENITY_TYPE_LABEL[row.type] },
            { key: "name", header: "نام", render: (row) => faDigits(row.name) },
            {
              key: "fee",
              header: "اجاره ماهانه",
              numeric: true,
              render: (row) => faMoney(parseMoneyInput(row.monthlyFee), currency),
            },
            {
              key: "unit",
              header: "واحد",
              render: (row) => {
                if (!row.unitId) return "بدون واگذاری";
                const number = units.find((unit) => unit.id === row.unitId)?.number;
                return number ? faDigits(number) : "—";
              },
            },
            {
              key: "actions",
              header: "عملیات",
              render: (row) => (
                <div className="flex items-center gap-1">
                  <IconAction label="ویرایش" icon="pencil" onClick={() => setEditor(row)} />
                  <IconAction
                    label="حذف"
                    icon="trash"
                    variant="danger"
                    onClick={() => {
                      void deleteAmenityAction(row.id).then(() => router.refresh());
                    }}
                  />
                </div>
              ),
            },
          ]}
        />
      </div>
      <Modal
        open={editor !== null}
        title={editing ? "ویرایش امکان" : "افزودن امکان"}
        onClose={() => setEditor(null)}
      >
        {editor ? (
          <AmenityForm
            key={editing?.id ?? "new"}
            amenity={editing ?? undefined}
            units={units}
            onDone={() => setEditor(null)}
          />
        ) : null}
      </Modal>
    </Card>
  );
}

function AmenityForm({
  amenity,
  units,
  onDone,
}: {
  amenity?: AmenityRow;
  units: ChargesUnit[];
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(upsertAmenityAction, null);
  const router = useRouter();
  const finished = useRef<unknown>(null);

  useEffect(() => {
    if (!state || !("ok" in state) || !state.ok || finished.current === state) return;
    finished.current = state;
    router.refresh();
    onDone();
  }, [state, router, onDone]);

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {amenity ? <input type="hidden" name="id" value={amenity.id} /> : null}
      <FormField label="نوع">
        <Select name="type" defaultValue={amenity?.type ?? "STORAGE"}>
          {Object.entries(AMENITY_TYPE_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="نام">
        <Input name="name" required defaultValue={amenity?.name ? faDigits(amenity.name) : ""} placeholder="مثلاً انباری B-۳" />
      </FormField>
      <FormField label="اجاره ماهانه">
        <MoneyInput name="monthlyFee" defaultValue={amenity?.monthlyFee ?? "0"} />
      </FormField>
      <FormField label="واگذار به واحد">
        <Select name="unitId" defaultValue={amenity?.unitId ?? ""}>
          <option value="">بدون واگذاری</option>
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              واحد {faDigits(unit.number)}
            </option>
          ))}
        </Select>
      </FormField>
      {state && "error" in state && state.error ? (
        <p className="text-sm text-danger sm:col-span-2">{state.error}</p>
      ) : null}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ذخیره..." : amenity ? "ذخیره" : "افزودن امکان"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          انصراف
        </Button>
      </div>
    </form>
  );
}

function PreviewStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-ink-faint">{label}</dt>
      <dd className="mt-1 font-medium text-ink">{value}</dd>
    </div>
  );
}
