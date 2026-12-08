import {
  requireBusiness,
  getBilling,
  listMembers,
  isOwner
} from "@/lib/guard-bridge";
import { addMemberAction } from "@/app/dashboard-actions";
import { ActionForm } from "@/components/action-form";
import { MemberRow } from "@/components/member-row";
import { ROLE_LABEL, tanggal } from "@/lib/format";
import { Users, UserPlus, ShieldCheck } from "@/components/icons";
import type { Member } from "@/lib/session";

export const metadata = { title: "Staf" };

export default async function StafPage({
  params
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const business = await requireBusiness(businessId);
  const owner = isOwner(business);

  const [members, billing] = await Promise.all([
    listMembers(businessId),
    getBilling(businessId)
  ]);

  const staffCount = members.filter(member => member.role !== "owner").length;
  const limit = billing?.staff_limit ?? null;
  const penuh = limit !== null && staffCount >= limit;

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Staf</h1>
          <p className="label">
            {staffCount} anggota non-owner
            {limit !== null ? ` dari batas paket ${limit}` : ""}. Owner tidak dihitung sebagai staf.
          </p>
        </div>
      </header>

      {!owner ? (
        <div className="notice" data-tone="notice" role="status" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <ShieldCheck size={20} />
          <div>
            <strong>Hanya owner</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              Dapat menambah, mengubah, atau mengeluarkan anggota. Daftar di bawah tetap bisa dilihat.
            </p>
          </div>
        </div>
      ) : penuh ? (
        <div className="notice" data-tone="notice" role="status" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <Users size={20} />
          <div>
            <strong>Batas staf paket sudah penuh</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              Naikkan paket di halaman Langganan untuk menambah anggota.
            </p>
          </div>
        </div>
      ) : null}

      {owner && !penuh ? (
        <section className="card">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Tambah anggota</h2>
            <UserPlus size={20} />
          </div>
          <div className="card__body">
            <ActionForm
              action={addMemberAction.bind(null, businessId)}
              submitLabel="Tambahkan"
              className="form-grid"
            >
              <div className="field">
                <label htmlFor="email">Email anggota</label>
                <input className="input" id="email" name="email" type="email" required />
                <p className="hint">
                  Orang ini harus mendaftar akun ChatCuy lebih dulu agar bisa ditambahkan.
                </p>
              </div>
              <div className="field">
                <label htmlFor="role">Peran</label>
                <select className="select" id="role" name="role" defaultValue="staff">
                  <option value="staff">Staf: operasional harian</option>
                  <option value="admin">Admin: boleh ubah metode bayar dan verifikasi</option>
                </select>
              </div>
            </ActionForm>
          </div>
        </section>
      ) : null}

      <section className="stack" style={{ gap: "var(--space-lg)" }}>
        <div className="section-head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Daftar anggota</h2>
          <span className="label">{members.length} total</span>
        </div>

        {members.length === 0 ? (
          <div className="card card--flat stack" style={{ gap: "var(--space-md)", textAlign: "center", padding: "var(--space-3xl) var(--space-xl)" }}>
            <span className="stat-card__icon" style={{ color: "var(--color-muted)", margin: "0 auto" }}>
              <Users size={48} />
            </span>
            <div className="stack" style={{ gap: "var(--space-xs)" }}>
              <strong style={{ fontSize: "var(--text-lg)" }}>Belum ada anggota tercatat</strong>
              <p className="label">Ini seharusnya tidak terjadi — owner selalu terdaftar otomatis.</p>
            </div>
          </div>
        ) : (
          <div className="card card--flat table-wrap">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">Nama</th>
                  <th scope="col">Email</th>
                  <th scope="col">Peran</th>
                  <th scope="col">Bergabung</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {members.map((member: Member) => (
                  <tr key={member.user_id}>
                    <td data-label="Nama">{member.full_name ?? "Tanpa nama"}</td>
                    <td data-label="Email" className="fig">{member.email}</td>
                    <td data-label="Peran">
                      <span className="tag" data-tone={member.role === "owner" ? "accent" : undefined}>
                        {ROLE_LABEL[member.role] ?? member.role}
                      </span>
                    </td>
                    <td data-label="Bergabung" className="label">{tanggal(member.joined_at)}</td>
                    <td>
                      {member.role === "owner" ? (
                        <span className="label">Tidak dapat diubah</span>
                      ) : (
                        <MemberRow
                          businessId={businessId}
                          userId={member.user_id}
                          isSelf={false}
                          initialRole={member.role === "admin" ? "admin" : "staff"}
                          canManage={owner}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card card--flat">
        <div className="card__body stack" style={{ gap: "var(--space-sm)" }}>
          <div className="row" style={{ gap: "var(--space-sm)" }}>
            <span className="stat-card__icon" aria-hidden="true">
              <ShieldCheck />
            </span>
            <strong>Apa yang boleh dilakukan tiap peran</strong>
          </div>
          <div className="stack" style={{ gap: "var(--space-xs)" }}>
            <p className="label">
              <strong>Owner</strong>: semua, termasuk langganan, WhatsApp, chatbot, otomasi, staf, dan
              pengaturan sensitif.
            </p>
            <p className="label">
              <strong>Admin</strong>: kelola produk, stok, pesanan, metode bayar, dan verifikasi
              pembayaran. Tidak mengubah langganan.
            </p>
            <p className="label">
              <strong>Staf</strong>: catat pesanan, sesuaikan stok, dan ubah status operasional.
              Verifikasi pembayaran dan pengaturan sensitif tetap milik owner atau admin.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}