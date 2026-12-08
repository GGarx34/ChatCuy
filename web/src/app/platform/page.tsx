import type { Metadata } from "next";
import Link from "next/link";
import { getPlatformStats, getPlatformTraffic } from "@/lib/session";
import { angka, BILLING_LABEL } from "@/lib/format";
import { Building, Chart, Message, Package, ShoppingBag, Users } from "@/components/icons";
import { Alert } from "@/components/alert";
import { MiniBarChart, type BarDatum } from "@/components/mini-chart";

export const metadata = { title: "Ringkasan Platform" };

export default async function PlatformDashboardPage() {
  const [stats, traffic] = await Promise.all([
    getPlatformStats(),
    getPlatformTraffic({ days: 14 })
  ]);

  if (!stats) {
    return (
      <div className="stack" style={{ gap: "var(--space-lg)" }}>
        <h1 style={{ fontSize: "var(--text-section)" }}>Ringkasan platform</h1>
        <Alert tone="danger">Gagal memuat statistik platform. Coba muat ulang halaman.</Alert>
      </div>
    );
  }

  const cards = [
    { icon: Building, label: "Bisnis terdaftar", value: angka(stats.total_businesses) },
    { icon: Users, label: "Pengguna terdaftar", value: angka(stats.total_users) },
    { icon: Package, label: "Produk katalog", value: angka(stats.total_products) },
    { icon: ShoppingBag, label: "Pesanan tercatat", value: angka(stats.total_orders) }
  ];

  const trafficCards = traffic
    ? [
        { icon: Message, label: "Percakapan", value: angka(Number(traffic.totals.conversations)) },
        { icon: Message, label: "Pesan 14 hari", value: angka(Number(traffic.totals.messages)) },
        { icon: Users, label: "Pelanggan", value: angka(Number(traffic.totals.customers)) },
        {
          icon: Message,
          label: "Nomor WA terhubung",
          value: angka(Number(traffic.totals.connected_accounts))
        }
      ]
    : [];

  const dailySeries: BarDatum[] = (traffic?.per_day ?? []).slice(-10).map(row => {
    const rawDate = String(row.day ?? "");
    const label = rawDate.length >= 10 ? rawDate.slice(5, 10) : rawDate;
    const val = Number(row.total ?? 0);
    return { label, value: val, hint: `${rawDate}: ${val} pesan (${row.inbound} masuk · ${row.outbound} keluar)` };
  });

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Ringkasan Platform</h1>
          <p className="label">Kondisi seluruh bisnis, trafik WhatsApp, kuota AI, dan kesehatan layanan.</p>
        </div>
        <div className="action-row">
          <Link className="btn" data-variant="outline" data-size="sm" href="/platform/ai">
            AI &amp; Token
          </Link>
          <Link className="btn" data-variant="outline" data-size="sm" href="/platform/system">
            Kesehatan &amp; Audit
          </Link>
          <Link className="btn" data-variant="primary" data-size="sm" href="/platform/businesses">
            Kelola bisnis
          </Link>
        </div>
      </header>

      <section className="card-grid" aria-label="Statistik platform">
        {cards.map(card => {
          const Icon = card.icon;
          return (
            <article key={card.label} className="card stat-card">
              <span className="stat-card__head">
                <span className="stat-card__icon" aria-hidden="true">
                  <Icon />
                </span>
                {card.label}
              </span>
              <span className="stat-card__value">{card.value}</span>
            </article>
          );
        })}
      </section>

      {trafficCards.length > 0 ? (
        <section className="stack" style={{ gap: "var(--space-md)" }}>
          <div className="section-head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Trafik 14 hari terakhir</h2>
            <Link className="label link-underline" href="/platform/traffic">
              Lihat detail
            </Link>
          </div>
          <div className="card-grid">
            {trafficCards.map(card => {
              const Icon = card.icon;
              return (
                <article key={card.label} className="card stat-card">
                  <span className="stat-card__head">
                    <span className="stat-card__icon" aria-hidden="true">
                      <Icon />
                    </span>
                    {card.label}
                  </span>
                  <span className="stat-card__value">{card.value}</span>
                </article>
              );
            })}
          </div>
          <div className="card">
            <div className="card__head">
              <div className="stack" style={{ gap: 2 }}>
                <h3 style={{ fontSize: "var(--text-md)" }}>Grafik Volume Pesan Harian</h3>
                <span className="label">Pesan masuk &amp; keluar lintas tenant (10 hari terakhir).</span>
              </div>
              <Link className="btn" data-variant="outline" data-size="sm" href="/platform/traffic">
                Buka analitik trafik
              </Link>
            </div>
            <div className="card__body">
              <MiniBarChart data={dailySeries} tone="live" emptyLabel="Belum ada volume pesan harian tercatat" />
            </div>
          </div>
        </section>
      ) : null}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))",
          gap: "var(--space-lg)"
        }}
      >
        <section className="card card--flat">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Langganan</h2>
          </div>
          {stats.subscriptions_by_status.length === 0 ? (
            <div className="card__body">
              <p className="label">Belum ada data langganan.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table table--stack">
                <thead>
                  <tr>
                    <th scope="col">Status</th>
                    <th scope="col" className="table__num">Bisnis</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.subscriptions_by_status.map(row => (
                    <tr key={row.status}>
                      <td data-label="Status">
                        <span className="tag" data-tone={row.status === "active" ? "live" : "notice"}>
                          {BILLING_LABEL[row.status] ?? row.status}
                        </span>
                      </td>
                      <td data-label="Bisnis" className="table__num">{angka(Number(row.total))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card card--flat">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Status bisnis</h2>
          </div>
          {stats.businesses_by_status.length === 0 ? (
            <div className="card__body">
              <p className="label">Belum ada data bisnis.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table table--stack">
                <thead>
                  <tr>
                    <th scope="col">Status</th>
                    <th scope="col" className="table__num">Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.businesses_by_status.map(row => (
                    <tr key={row.status}>
                      <td data-label="Status">
                        <span
                          className="tag"
                          data-tone={
                            row.status === "active"
                              ? "live"
                              : row.status === "suspended"
                                ? "danger"
                                : "notice"
                          }
                        >
                          {row.status.charAt(0).toUpperCase() + row.status.slice(1)}
                        </span>
                      </td>
                      <td data-label="Jumlah" className="table__num">{angka(Number(row.total))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {traffic && traffic.businesses.length > 0 ? (
        <section className="stack" style={{ gap: "var(--space-md)" }}>
          <div className="section-head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Bisnis paling ramai</h2>
            <Link className="label link-underline" href="/platform/traffic">
              Semua bisnis
            </Link>
          </div>
          <div className="card card--flat table-wrap">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">Bisnis</th>
                  <th scope="col" className="table__num">Percakapan</th>
                  <th scope="col" className="table__num">Pesan</th>
                  <th scope="col" className="table__num">24 jam</th>
                </tr>
              </thead>
              <tbody>
                {traffic.businesses.slice(0, 5).map(business => (
                  <tr key={business.id}>
                    <td data-label="Bisnis">
                      <Link href={`/platform/traffic?businessId=${business.id}`}>{business.name}</Link>
                    </td>
                    <td data-label="Percakapan" className="table__num">
                      {angka(Number(business.conversations))}
                    </td>
                    <td data-label="Pesan" className="table__num">
                      {angka(Number(business.messages))}
                    </td>
                    <td data-label="24 jam" className="table__num">
                      <strong>{angka(Number(business.messages_24h))}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}

/** Alias kecil supaya daftar kartu tetap terbaca. */
function Messages2(props: { size?: number }) {
  return <Chart {...props} />;
}
