"use client";

import { deleteUnitAction } from "@/actions/units";
import { IconAction } from "@/components/atoms";
import { AddButton, Modal } from "@/components/molecules";
import { DataTable } from "@/components/organisms/DataTable";
import { UnitForm, type UnitFormUser, type UnitFormValue } from "@/components/organisms/UnitForm";
import { UnitsTransfer } from "@/components/organisms/UnitsTransfer";
import { faDigits } from "@/lib/format";
import { useState } from "react";

export function UnitsBoard({
  units,
  users,
}: {
  units: UnitFormValue[];
  users: UnitFormUser[];
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const editing = units.find((unit) => unit.id === editingId);

  function close() {
    setOpen(false);
    setEditingId(null);
  }

  return (
    <div className="grid gap-6">
      <UnitsTransfer units={units} />
      <div className="grid gap-3">
        <AddButton
          label="واحد جدید"
          onClick={() => {
            setEditingId(null);
            setOpen(true);
          }}
        />
        <DataTable
        id="units"
        rows={units}
        rowKey={(row) => row.id}
        emptyTitle="واحدی ثبت نشده"
        mobileTitle={(row) => `واحد ${faDigits(row.number)}`}
        columns={[
          { key: "number", header: "شماره واحد", render: (row) => faDigits(row.number) },
          { key: "floor", header: "طبقه", render: (row) => (row.floor == null ? "—" : faDigits(row.floor)) },
          { key: "area", header: "متراژ", numeric: true, render: (row) => (row.areaM2 ? faDigits(row.areaM2) : "—") },
          { key: "parking", header: "پارکینگ", render: (row) => faDigits(row.parkingCount) },
          { key: "storage", header: "انباری", render: (row) => faDigits(row.storageCount) },
          { key: "electricity", header: "شناسه برق", render: (row) => (row.electricityBillId ? faDigits(row.electricityBillId) : "—") },
          { key: "gas", header: "شناسه گاز", render: (row) => (row.gasBillId ? faDigits(row.gasBillId) : "—") },
          { key: "water", header: "شناسه آب", render: (row) => (row.waterBillId ? faDigits(row.waterBillId) : "—") },
          {
            key: "owners",
            header: "مالک",
            render: (row) => names(users, row.ownerIds),
          },
          {
            key: "tenants",
            header: "مستاجر",
            render: (row) => names(users, row.tenantIds),
          },
          {
            key: "residents",
            header: "نفرات ساکن",
            render: (row) => (row.residentCount === 0 ? "۰ (خالی)" : faDigits(row.residentCount)),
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
                    setEditingId(row.id);
                    setOpen(true);
                  }}
                />
                <IconAction
                  label="حذف"
                  icon="trash"
                  variant="danger"
                  onClick={() => {
                    if (confirm("حذف شود؟")) void deleteUnitAction(row.id);
                  }}
                />
              </div>
            ),
          },
        ]}
        />
      </div>
      <Modal open={open} title={editing ? `ویرایش واحد ${faDigits(editing.number)}` : "واحد جدید"} onClose={close}>
        <UnitForm key={editing?.id ?? "new"} unit={editing} users={users} onCancel={close} onDone={close} />
      </Modal>
    </div>
  );
}

function names(users: UnitFormUser[], ids: string[]) {
  if (!ids.length) return "—";
  return (
    ids
      .map((id) => {
        const user = users.find((item) => item.id === id);
        return user ? `${user.firstName} ${user.lastName}`.trim() : undefined;
      })
      .filter(Boolean)
      .join("، ") || "—"
  );
}
