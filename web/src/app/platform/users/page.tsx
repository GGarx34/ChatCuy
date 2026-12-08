import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import {
  getPlatformUsers,
  updatePlatformUserStatus,
  type PlatformUser
} from "@/lib/session";
import { waktu } from "@/lib/format";

export const metadata: Metadata = { title: "Semua Pengguna" };

function UserStatusForm({ user, sessionEmail }: { user: PlatformUser; sessionEmail: string | null }) {
  const disabled = user.email === sessionEmail;
  const next = user.status === "active" ? "suspended" : "active";
  return (
    <form
      action={async () => {
        "use server";
        if (!disabled) await updatePlatformUserStatus(user.id, next);
      }}
    >
      <button
        type="submit"
        className="btn"
        data-size="sm"
        data-variant={user.status === "active" ? "danger" : "primary"}
        disabled={disabled}
        title={disabled ? "Tidak bisa menonaktifkan akun sendiri" : undefined}
      >
        {disabled
          ? "Akun kamu"
          : user.status === "active"
            ? "Nonaktifkan"
            : "Aktifkan kembali"}
      </button>
    </form>
  );
}

export default async function PlatformUsersPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string; search?: string }>;
}) {
  const session = await getSession();
  if (!session.authenticated) redirect("/masuk");
  if (!session.is_platform_admin) redirect("/dashboard");

  const query = await searchParams;
  const users = await getPlatformUsers({
    status: query.status ?? undefined,
    search: query.search ?? undefined
  });

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Semua pengguna</h1>
          <p className="label">
            Seluruh akun terdaftar di ChatCuy. Cari email, cek peran platform, dan lihat bisnis yang
            dipegang.
          </p>
        </div>
        <form className="bar-form" method="get">
          <div className="field" style={{ minWidth: 170 }}>
            <label htmlFor="status">Status</label>
            <select className="select" id="status" name="status" defaultValue={query.status ?? ""}>
              <option value="">Semua</option>
              <option value="active">Aktif</option>
              <option value="suspended">Dinonaktifkan</option>
            </select>
          </div>
          <div className="field" style={{ minWidth: 200 }}>
            <label htmlFor="search">Cari</label>
            <input
              className="input"
              id="search"
              name="search"
              defaultValue={query.search ?? ""}
              placeholder="Email pengguna"
            />
          </div>
          <button type="submit" className="btn" data-variant="primary" data-size="sm">
            Terapkan
          </button>
        </form>
      </header>

      {users.length === 0 ? (
        <p className="notice">Tidak ada pengguna yang cocok dengan filter ini.</p>
      ) : (
        <div className="card card--flat table-wrap">
          <table className="table table--stack">
            <thead>
              <tr>
                <th scope="col">Pengguna</th>
                <th scope="col">Status</th>
                <th scope="col">Peran</th>
                <th scope="col">Terdaftar</th>
                <th scope="col">Bisnis yang dipegang</th>
                <th scope="col">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user: PlatformUser) => (
                <tr key={user.id}>
                  <td data-label="Pengguna">
                    <div className="stack" style={{ gap: 2 }}>
                      <span className="fig">{user.email}</span>
                      <span className="label">
                        {user.is_platform_admin ? "Admin platform" : "Pengguna biasa"}
                      </span>
                    </div>
                  </td>
                  <td data-label="Status">
                    <span
                      className="tag"
                      data-tone={user.status === "active" ? "live" : "danger"}
                    >
                      {user.status.charAt(0).toUpperCase() + user.status.slice(1)}
                    </span>
                  </td>
                  <td data-label="Peran">
                    <span
                      className="tag"
                      data-tone={user.is_platform_admin ? "accent" : undefined}
                    >
                      {user.is_platform_admin ? "Admin platform" : "Pengguna"}
                    </span>
                  </td>
                  <td data-label="Terdaftar" className="label">{waktu(user.created_at)}</td>
                  <td data-label="Bisnis">
                    {user.owned_businesses.length === 0 ? (
                      <span className="label">Belum ada</span>
                    ) : (
                      <div className="stack" style={{ gap: 2 }}>
                        {user.owned_businesses.map((b) => (
                          <Link
                            key={b.id}
                            href={`/platform/businesses/${b.id}`}
                            className="link-underline"
                            style={{ fontSize: "var(--text-sm)" }}
                          >
                            {b.name}
                            <span className="label"> · {b.status}</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </td>
                  <td data-label="Aksi">
                    <UserStatusForm user={user} sessionEmail={session.email} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
