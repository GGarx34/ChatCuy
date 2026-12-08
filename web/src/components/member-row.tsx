"use client";

import { changeMemberRoleAction, removeMemberAction } from "@/app/dashboard-actions";
import { FormButton } from "@/components/form-button";

/* Baris anggota: ubah peran lewat select yang langsung tersimpan,
   keluarkan lewat tombol dengan konfirmasi. Owner tidak bisa diubah. */
export function MemberRow({
  businessId,
  userId,
  isSelf,
  initialRole,
  canManage
}: {
  businessId: string;
  userId: string;
  isSelf: boolean;
  initialRole: "admin" | "staff";
  canManage: boolean;
}) {
  return (
    <div className="row" style={{ gap: "var(--space-sm)" }}>
      <form
        action={async (formData: FormData) => {
          const next = formData.get("role");
          if (next === "admin" || next === "staff") {
            await changeMemberRoleAction(businessId, userId, next);
          }
        }}
      >
        <label className="label" htmlFor={`role-${userId}`} style={{ display: "none" }}>
          Peran
        </label>
        <select
          className="select"
          id={`role-${userId}`}
          name="role"
          defaultValue={initialRole}
          disabled={!canManage}
          style={{ minHeight: 34, width: 120 }}
        >
          <option value="admin">Admin</option>
          <option value="staff">Staf</option>
        </select>
        {canManage ? (
          <span style={{ marginLeft: "var(--space-xs)" }}>
            <FormButton variant="quiet" size="sm">
              Simpan peran
            </FormButton>
          </span>
        ) : null}
      </form>

      {canManage ? (
        <form
          action={async () => {
            await removeMemberAction(businessId, userId);
          }}
        >
          <FormButton
            variant="danger"
            size="sm"
            confirm={
              isSelf
                ? "Keluarkan diri sendiri dari bisnis ini? Kamu akan kehilangan akses."
                : "Keluarkan anggota ini dari bisnis? Aksesnya dicabut seketika."
            }
          >
            Keluarkan
          </FormButton>
        </form>
      ) : null}
    </div>
  );
}
