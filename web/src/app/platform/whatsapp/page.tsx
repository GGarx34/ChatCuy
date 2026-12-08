import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, getPlatformWhatsApp } from "@/lib/session";
import { angka, waktu } from "@/lib/format";

export const metadata: Metadata = { title: "Nomor WhatsApp Platform" };

const STATUS_LABEL: Record<string, string> = {
  connected: "Terhubung",
  connecting: "Menunggu pemindaian",
  disconnected: "Terputus",
  error: "Gagal"
};

function tone(status: string) {
  if (status === "connected") return "live";
  if (status === "error") return "danger";
  return "notice";
}

export default async function PlatformWhatsAppPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const session = await getSession();
  if (!session.authenticated) redirect("/masuk");
  if (!session.is_platform_admin) redirect("/dashboard");

  const query = await searchParams;
  const data = await getPlatformWhatsApp(query.status ?? undefined);

  if (!data) {
    return (
      <div className="stack" style={{ gap: "var(--space-lg)" }}>
        <h1 style={{ fontSize: "var(--text-section)" }}>Nomor WhatsApp</h1>
        <p className="notice" data-tone="danger" role="alert">
          Gagal memuat data nomor. Coba muat ulang.
        </p>
      </div>
    );
  }

  const total = data.summary.reduce((sum, row) => sum + Number(row.total), 0);

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Nomor WhatsApp</h1>
          <p className="label">
            {angka(total)} nomor terdaftar di seluruh bisnis. Status disinkronkan saat halaman
            dimuat.
          </p>
        </div>
        <form className="bar-form" method="get">
          <div className="field" style={{ minWidth: 180 }}>
            <label htmlFor="status">Status</label>
            <select className="select" id="status" name="status" defaultValue={query.status ?? ""}>
              <option value="">Semua</option>
              <option value="connected">Terhubung</option>
              <option value="connecting">Menunggu pemindaian</option>
              <option value="disconnected">Terputus</option>
              <option value="error">Gagal</option>
            </select>
          </div>
          <button type="submit" className="btn" data-variant="primary" data-size="sm">
            Terapkan
          </button>
        </form>
      </header>

      <section className="card-grid" aria-label="Ringkasan status nomor">
        {data.summary.length === 0 ? (
          <article className="card stat-card">
            <span className="stat-card__head">Belum ada nomor</span>
            <span className="stat-card__value">0</span>
          </article>
        ) : (
          data.summary.map(row => (
            <article key={row.status} className="card stat-card">
              <span className="stat-card__head">
                <span className="tag" data-tone={tone(row.status)}>
                  {STATUS_LABEL[row.status] ?? row.status}
                </span>
              </span>
              <span className="stat-card__value">{angka(Number(row.total))}</span>
            </article>
          ))
        )}
      </section>

      {data.accounts.length === 0 ? (
        <p className="notice">Tidak ada nomor yang cocok dengan filter ini.</p>
      ) : (
        <div className="card card--flat table-wrap">
          <table className="table table--stack">
            <thead>
              <tr>
                <th scope="col">Nomor</th>
                <th scope="col">Bisnis</th>
                <th scope="col">Status</th>
                <th scope="col" className="table__num">Percakapan</th>
                <th scope="col">Pesan terakhir</th>
                <th scope="col">Ditambahkan</th>
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              {data.accounts.map(account => (
                <tr key={account.id}>
                  <td data-label="Nomor">
                    <strong className="fig">{account.phone_number}</strong>
                  </td>
                  <td data-label="Bisnis">
                    <div className="stack" style={{ gap: 2 }}>
                      <Link href={`/platform/businesses/${account.business_id}`}>
                        {account.business_name}
                      </Link>
                      <span className="label">{account.business_status}</span>
                    </div>
                  </td>
                  <td data-label="Status">
                    <span className="tag" data-tone={tone(account.status)}>
                      {STATUS_LABEL[account.status] ?? account.status}
                    </span>
                  </td>
                  <td data-label="Percakapan" className="table__num">
                    {angka(Number(account.conversations))}
                  </td>
                  <td data-label="Pesan terakhir" className="label">
                    {account.last_message_at ? waktu(account.last_message_at) : "belum ada"}
                  </td>
                  <td data-label="Ditambahkan" className="label">{waktu(account.created_at)}</td>
                  <td>
                    <Link
                      className="btn"
                      data-size="sm"
                      data-variant="quiet"
                      href={`/platform/businesses/${account.business_id}`}
                    >
                      Buka bisnis
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="label">
        Nomor dengan status &quot;Menunggu pemindaian&quot; belum aktif: owner perlu memindai kode di
        halaman Nomor WhatsApp bisnisnya.
      </p>
    </div>
  );
}
