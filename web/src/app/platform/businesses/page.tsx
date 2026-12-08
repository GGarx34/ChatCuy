import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import {
  getPlatformBusinesses,
  type PlatformBusiness
} from "@/lib/session";
import { rupiah, waktu, BILLING_LABEL } from "@/lib/format";

export const metadata: Metadata = { title: "Semua Bisnis" };

export default async function PlatformBusinessesPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string; search?: string }>;
}) {
  const session = await getSession();
  if (!session.authenticated) redirect("/masuk");
  if (!session.is_platform_admin) redirect("/dashboard");

  const query = await searchParams;
  const businesses = await getPlatformBusinesses({
    status: query.status ?? undefined,
    search: query.search ?? undefined
  });

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Semua bisnis</h1>
          <p className="label">
            Seluruh bisnis terdaftar di ChatCuy. Ubah status bisnis (aktif / dinonaktifkan / tutup)
            dari halaman detail.
          </p>
        </div>
        <form className="bar-form" method="get">
          <div className="field" style={{ minWidth: 170 }}>
            <label htmlFor="status">Status</label>
            <select className="select" id="status" name="status" defaultValue={query.status ?? ""}>
              <option value="">Semua</option>
              <option value="active">Aktif</option>
              <option value="suspended">Dinonaktifkan</option>
              <option value="closed">Tutup</option>
            </select>
          </div>
          <div className="field" style={{ minWidth: 200 }}>
            <label htmlFor="search">Cari</label>
            <input
              className="input"
              id="search"
              name="search"
              defaultValue={query.search ?? ""}
              placeholder="Nama atau slug bisnis"
            />
          </div>
          <button type="submit" className="btn" data-variant="primary" data-size="sm">
            Terapkan
          </button>
        </form>
      </header>

      {businesses.length === 0 ? (
        <p className="notice">Tidak ada bisnis yang cocok dengan filter ini.</p>
      ) : (
        <div className="card card--flat table-wrap">
          <table className="table table--stack">
            <thead>
              <tr>
                <th scope="col">Bisnis</th>
                <th scope="col">Owner</th>
                <th scope="col">Status</th>
                <th scope="col">Ringkasan</th>
                <th scope="col">Dibuat</th>
                <th scope="col">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {businesses.map((biz: PlatformBusiness) => (
                <tr key={biz.id}>
                  <td data-label="Bisnis">
                    <div className="stack" style={{ gap: 2 }}>
                      <Link href={`/platform/businesses/${biz.id}`}>{biz.name}</Link>
                      <span className="label fig">{biz.slug}</span>
                    </div>
                  </td>
                  <td data-label="Owner">
                    <div className="stack" style={{ gap: 2 }}>
                      {biz.owner ? biz.owner.full_name ?? biz.owner.email : "-"}
                      <span className="label fig">{biz.owner?.email ?? "-"}</span>
                    </div>
                  </td>
                  <td data-label="Status">
                    <span
                      className="tag"
                      data-tone={
                        biz.status === "active"
                          ? "live"
                          : biz.status === "suspended"
                            ? "danger"
                            : "notice"
                      }
                    >
                      {biz.status.charAt(0).toUpperCase() + biz.status.slice(1)}
                    </span>
                  </td>
                  <td data-label="Ringkasan">
                    <span className="label fig">
                      {biz.stats.products} produk · {biz.stats.orders} pesanan · {biz.stats.members} staf
                    </span>
                  </td>
                  <td data-label="Dibuat" className="label">{waktu(biz.created_at)}</td>
                  <td data-label="Aksi">
                    <Link
                      className="btn"
                      data-size="sm"
                      data-variant="outline"
                      href={`/platform/businesses/${biz.id}`}
                    >
                      Buka detail
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="label">
        Menonaktifkan atau menutup bisnis memblokir fitur tulis (produk, pesanan, pembayaran) pada
        bisnis tersebut.
      </p>
    </div>
  );
}
