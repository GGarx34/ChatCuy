import Link from "next/link";
import { getPlatformTraffic } from "@/lib/session";
import { angka, waktu, formatCustomerName } from "@/lib/format";
import { Inbox, Message, ShieldCheck, Users } from "@/components/icons";

export const metadata = { title: "Trafik & chat" };

function n(value: string | number | null | undefined): number {
  return Number(value ?? 0);
}

function dateLabel(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date)).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC"
  });
}

const DIRECTION_LABEL: Record<string, string> = {
  inbound: "Masuk",
  outbound: "Keluar"
};

export default async function TrafficPage({
  searchParams
}: {
  searchParams: Promise<{ days?: string; businessId?: string }>;
}) {
  const query = await searchParams;
  const days = Number(query.days ?? 14);
  const businessId = query.businessId;
  const data = await getPlatformTraffic({ days, businessId });

  if (!data) {
    return (
      <div className="stack">
        <h1 style={{ fontSize: "var(--text-section)" }}>Trafik & chat</h1>
        <p className="notice" data-tone="danger" role="alert">
          Gagal memuat data trafik. Coba muat ulang halaman.
        </p>
      </div>
    );
  }

  const totals = data.totals;
  const perDay = data.per_day;
  const peak = Math.max(1, ...perDay.map((item) => n(item.total)));

  const totalWindow = perDay.reduce((sum, item) => sum + n(item.total), 0);
  const inboundShare =
    totals.messages && n(totals.messages) > 0
      ? Math.round((n(totals.inbound) / n(totals.messages)) * 100)
      : 0;

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="stack" style={{ gap: "var(--space-xs)" }}>
        <div className="section-head">
          <h1 style={{ fontSize: "var(--text-section)" }}>Trafik & chat masuk</h1>
          <form className="bar-form">
            <label className="label" htmlFor="days">
              Rentang
            </label>
            <select className="select" id="days" name="days" defaultValue={String(days)} style={{ width: 130 }}>
              <option value="7">7 hari</option>
              <option value="14">14 hari</option>
              <option value="30">30 hari</option>
              <option value="90">90 hari</option>
            </select>
            {businessId ? <input type="hidden" name="businessId" value={businessId} /> : null}
            <button className="btn" data-size="sm" type="submit">
              Terapkan
            </button>
          </form>
        </div>
        <p className="lede">
          Pantauan seluruh bisnis di ChatCuy. Angka berasal dari percakapan WhatsApp yang
          tercatat di database, bukan perkiraan.
        </p>
      </header>

      {businessId ? (
        <p className="notice" role="status">
          Menampilkan satu bisnis saja.{" "}
          <Link href="/platform/traffic" className="link-underline">
            Tampilkan semua
          </Link>
        </p>
      ) : null}

      <section className="card-grid" aria-label="Angka utama">
        {[
          {
            icon: Message,
            label: "Pesan 24 jam",
            value: angka(n(totals.messages_24h)),
            meta: `${angka(n(totals.inbound))} masuk · ${angka(n(totals.outbound))} keluar total`
          },
          {
            icon: Inbox,
            label: "Percakapan aktif 24 jam",
            value: angka(n(totals.active_conversations_24h)),
            meta: `${angka(n(totals.conversations))} percakapan tercatat`
          },
          {
            icon: Users,
            label: "Customer",
            value: angka(n(totals.customers)),
            meta: `${inboundShare}% pesan datang dari customer`
          },
          {
            icon: ShieldCheck,
            label: "Nomor WhatsApp terhubung",
            value: angka(n(totals.connected_accounts)),
            meta:
              Number(totals.connected_accounts) > 0
                ? "Bot siap menerima chat"
                : "Belum ada nomor aktif"
          }
        ].map(card => {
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
              <span className="stat-card__meta">{card.meta}</span>
            </article>
          );
        })}
      </section>

      <section className="card">
        <div className="card__head">
          <div className="stack" style={{ gap: 2 }}>
            <h2 style={{ fontSize: "var(--text-title)" }}>Volume pesan per hari</h2>
            <span className="label">
              {angka(totalWindow)} pesan dalam {data.window_days} hari terakhir
            </span>
          </div>
          <div className="bars__legend">
            <span>
              <span className="swatch" aria-hidden="true" /> masuk
            </span>
            <span>
              <span className="swatch" data-tone="out" aria-hidden="true" /> keluar
            </span>
          </div>
        </div>
        <div className="card__body">
          <div className="bars" role="img" aria-label={`Volume pesan harian selama ${data.window_days} hari`}>
            {perDay.map((item) => {
              const inbound = n(item.inbound);
              const outbound = n(item.outbound);
              return (
                <div key={item.day} className="bars__col" title={`${item.day}: ${n(item.total)} pesan`}>
                  <div
                    className="bars__fill"
                    data-tone="out"
                    style={{ height: `${Math.round((outbound / peak) * 100)}%` }}
                  />
                  <div
                    className="bars__fill"
                    data-tone="in"
                    style={{ height: `${Math.round((inbound / peak) * 100)}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="row" style={{ justifyContent: "space-between", marginTop: "var(--space-sm)" }}>
            <span className="label">{perDay[0] ? dateLabel(perDay[0].day) : ""}</span>
            <span className="label">{perDay.at(-1) ? dateLabel(perDay.at(-1)!.day) : ""}</span>
          </div>
        </div>
      </section>

      <section className="stack" style={{ gap: "var(--space-md)" }}>
        <div className="section-head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Bisnis paling ramai</h2>
          <span className="label">Urut dari pesan 24 jam terakhir</span>
        </div>

        {data.businesses.length === 0 ? (
          <p className="notice">Belum ada bisnis terdaftar.</p>
        ) : (
          <div className="card card--flat table-wrap">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">Bisnis</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="table__num">Percakapan</th>
                  <th scope="col" className="table__num">Pesan</th>
                  <th scope="col" className="table__num">Masuk</th>
                  <th scope="col" className="table__num">24 jam</th>
                  <th scope="col">Pesan terakhir</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {data.businesses.map((business) => (
                  <tr key={business.id}>
                    <td data-label="Bisnis">
                      <div className="stack" style={{ gap: 2 }}>
                        <strong>{business.name}</strong>
                        <span className="label fig">{business.slug}</span>
                      </div>
                    </td>
                    <td data-label="Status">
                      <span
                        className="tag"
                        data-tone={business.status === "active" ? "live" : "notice"}
                      >
                        {business.status === "active" ? "Aktif" : business.status}
                      </span>
                    </td>
                    <td data-label="Percakapan" className="table__num">{angka(n(business.conversations))}</td>
                    <td data-label="Pesan" className="table__num">{angka(n(business.messages))}</td>
                    <td data-label="Masuk" className="table__num">{angka(n(business.inbound))}</td>
                    <td data-label="24 jam" className="table__num">
                      <strong>{angka(n(business.messages_24h))}</strong>
                    </td>
                    <td data-label="Pesan terakhir" className="label">
                      {business.last_message_at ? waktu(business.last_message_at) : "belum ada"}
                    </td>
                    <td>
                      <div className="action-row">
                        <Link
                          className="btn"
                          data-size="sm"
                          data-variant="quiet"
                          href={`/platform/traffic?businessId=${business.id}&days=${data.window_days}`}
                        >
                          Pantau
                        </Link>
                        <Link
                          className="btn"
                          data-size="sm"
                          data-variant="quiet"
                          href={`/platform/businesses/${business.id}`}
                        >
                          Detail
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="stack" style={{ gap: "var(--space-md)" }}>
        <div className="section-head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Pesan terbaru</h2>
          <span className="label">60 pesan terakhir, semua bisnis</span>
        </div>

        {data.recent_messages.length === 0 ? (
          <div className="card card--flat">
            <div className="card__body stack" style={{ gap: "var(--space-xs)" }}>
              <strong>Belum ada pesan masuk.</strong>
              <span className="label">
                Pesan muncul di sini setelah nomor WhatsApp bisnis terhubung dan customer mengirim chat.
              </span>
            </div>
          </div>
        ) : (
          <div className="card card--flat">
            {data.recent_messages.map((message) => (
              <article key={message.id} className="msg" data-direction={message.direction}>
                <div className="msg__meta">
                  <span
                    className="tag"
                    data-tone={message.direction === "inbound" ? "accent" : undefined}
                  >
                    {DIRECTION_LABEL[message.direction] ?? message.direction}
                  </span>
                  <strong style={{ color: "var(--color-ink)", fontWeight: 600 }}>
                    {message.business_name}
                  </strong>
                  <span>{formatCustomerName(message.customer_name, message.customer_phone)}</span>
                  <span className="fig">{waktu(message.created_at)}</span>
                  {message.has_media ? <span className="tag">media</span> : null}
                </div>
                <p className="msg__body">
                  {message.content || (message.has_media ? "Lampiran media" : "Pesan kosong")}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      {data.by_type.length > 0 ? (
        <section className="stack" style={{ gap: "var(--space-md)" }}>
          <h2 style={{ fontSize: "var(--text-title)" }}>Jenis pesan</h2>
          <div className="card card--flat table-wrap">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">Jenis</th>
                  <th scope="col" className="table__num">Jumlah</th>
                  <th scope="col" className="table__num">Porsi</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const sum = data.by_type.reduce((acc, item) => acc + n(item.total), 0) || 1;
                  return data.by_type.map((item, index) => (
                    <tr key={`${item.message_type ?? "lain"}-${index}`}>
                      <td data-label="Jenis">{item.message_type ?? "tidak diketahui"}</td>
                      <td data-label="Jumlah" className="table__num">{angka(n(item.total))}</td>
                      <td data-label="Porsi" className="table__num">{Math.round((n(item.total) / sum) * 100)}%</td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
