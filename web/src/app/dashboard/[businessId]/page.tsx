import Link from "next/link";
import { requireBusiness, getBilling, canWrite, isManager } from "@/lib/guard-bridge";
import { api } from "@/lib/api";
import { angka, BILLING_LABEL, PAYMENT_STATUS_LABEL, rupiah, waktu, formatCustomerPhone, formatCustomerName } from "@/lib/format";
import type { Business, Order, Product } from "@/lib/types";
import { ArrowRight, Message, Package, ShoppingBag, Wallet, Users } from "@/components/icons";
import { ActionForm } from "@/components/action-form";
import { AiPresetSelector } from "@/components/ai-preset-selector";
import { Alert } from "@/components/alert";
import { MiniBarChart, type BarDatum } from "@/components/mini-chart";
import { updateBusinessProfileAction } from "@/app/dashboard-actions";

export const metadata = { title: "Ringkasan" };

export default async function RingkasanPage({
  params
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const business = await requireBusiness(businessId);
  const billing = await getBilling(businessId);
  const writable = canWrite(billing);

  const [productsResult, ordersResult, bizResult] = await Promise.all([
    api<{ products: Product[]; total: number }>({ path: `/businesses/${businessId}/products` }),
    api<{ orders: Order[]; total: number }>({ path: `/businesses/${businessId}/orders` }),
    api<{ business: Business }>({ path: `/businesses/${businessId}` })
  ]);

  const currentBiz = bizResult.ok ? bizResult.data.business : business;
  const canCustomAi = Boolean(billing?.ai_custom_prompt_allowed ?? currentBiz.ai_custom_prompt_allowed);
  const maxAiTokens = billing?.ai_max_tokens ?? currentBiz.ai_max_tokens ?? 120;

  const products = productsResult.ok ? productsResult.data.products : [];
  const orders = ordersResult.ok ? ordersResult.data.orders : [];

  const produkAktif = products.filter(item => item.is_active);
  const stokMenipis = produkAktif.filter(item => item.stock <= 5);
  const belumBayar = orders.filter(
    item => item.payment_status === "unpaid" || item.payment_status === "reported"
  );
  const belumSelesai = orders.filter(
    item => item.status === "pending" || item.status === "confirmed" || item.status === "processing"
  );

  const limitProduk = billing?.product_limit ?? null;
  const pakaiDalamPersen =
    limitProduk && limitProduk > 0
      ? Math.min(100, Math.round((produkAktif.length / limitProduk) * 100))
      : null;

  const totalPenjualan = orders
    .filter(o => o.payment_status === "verified")
    .reduce((sum, o) => sum + (o.total_amount ?? 0), 0);

  // Grafik tren pesanan 7 hari terakhir
  const orderTrend7d: BarDatum[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
    const count = orders.filter(o => (o.created_at ?? "").slice(0, 10) === key).length;
    return { label, value: count, hint: `${label}: ${count} pesanan` };
  });

  const stats = [
    {
      icon: ShoppingBag,
      label: "Pesanan perlu ditindak",
      value: String(belumSelesai.length),
      meta: "Menunggu, dikonfirmasi, atau diproses",
      tone: belumSelesai.length > 0 ? "notice" : "live",
      href: `/dashboard/${businessId}/pesanan`
    },
    {
      icon: Wallet,
      label: "Menunggu verifikasi bayar",
      value: String(belumBayar.length),
      meta: "Belum dibayar atau bukti belum diperiksa",
      tone: belumBayar.length > 0 ? "notice" : "live",
      href: `/dashboard/${businessId}/pesanan`
    },
    {
      icon: Package,
      label: "Stok menipis",
      value: String(stokMenipis.length),
      meta: "Produk aktif dengan stok 5 atau kurang",
      tone: stokMenipis.length > 0 ? "notice" : "live",
      href: `/dashboard/${businessId}/stok`
    },
    {
      icon: Wallet,
      label: "Total penjualan lunas",
      value: rupiah(totalPenjualan),
      meta: `Dari ${orders.length} pesanan tercatat`,
      tone: "live",
      href: `/dashboard/${businessId}/pesanan`
    }
  ] as const;

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>{business.name}</h1>
          <p className="label">Ringkasan per {waktu(new Date().toISOString())}.</p>
        </div>
        <div className="action-row">
          <Link className="btn" data-variant="outline" data-size="sm" href={`/dashboard/${businessId}/chat`}>
            <Message size={18} /> Buka chat
          </Link>
          <Link className="btn" data-variant="primary" data-size="sm" href={`/dashboard/${businessId}/pesanan`}>
            Catat pesanan
          </Link>
        </div>
      </header>

      <section className="card-grid" aria-label="Ringkasan kunci">
        {stats.map(item => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className="card stat-card card--interactive"
              style={{ minWidth: 0 }}
            >
              <div className="stat-card__head">
                <span className="stat-card__icon" aria-hidden="true">
                  <Icon />
                </span>
                <span>{item.label}</span>
              </div>
              <div className="stat-card__value">{item.value}</div>
              <div className="stat-card__meta">{item.meta}</div>
              <span className="tag" data-tone={item.tone} style={{ justifySelf: "start", marginTop: "var(--space-sm)" }}>
                {item.tone === "live" ? "Aman" : "Perlu perhatian"}
              </span>
            </Link>
          );
        })}
      </section>

      <section className="card">
        <div className="card__head">
          <div className="stack" style={{ gap: 2 }}>
            <h2 style={{ fontSize: "var(--text-title)" }}>Tren Pesanan 7 Hari Terakhir</h2>
            <span className="label">Total {orders.length} pesanan · {belumBayar.length} menunggu verifikasi bayar.</span>
          </div>
          <Link className="btn" data-variant="outline" data-size="sm" href={`/dashboard/${businessId}/pesanan`}>
            Lihat semua pesanan <ArrowRight size={15} />
          </Link>
        </div>
        <div className="card__body">
          <MiniBarChart data={orderTrend7d} tone="accent" emptyLabel="Belum ada pesanan dalam 7 hari terakhir" />
        </div>
      </section>

      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))",
        gap: "var(--space-lg)"
      }}>
        {billing ? (
          <section className="card">
            <div className="card__head">
              <h2 style={{ fontSize: "var(--text-title)" }}>Langganan</h2>
              <span
                className="tag"
                data-tone={
                  billing.status === "active"
                    ? "live"
                    : billing.status === "suspended" || billing.status === "scheduled_for_deletion"
                      ? "danger"
                      : "notice"
                }
              >
                {BILLING_LABEL[billing.status] ?? billing.status}
              </span>
            </div>
            <div className="card__body stack" style={{ gap: "var(--space-md)" }}>
              <div className="spread">
                <span className="label">Paket</span>
                <strong>
                  {billing.plan_name}{" "}
                  <span className="label">({billing.billing_interval === "year" ? "tahunan" : "bulanan"})</span>
                </strong>
              </div>
              <div className="spread">
                <span className="label">Produk terpakai</span>
                <span className="fig">
                  {produkAktif.length}
                  {limitProduk ? ` / ${angka(limitProduk)}` : ""}
                </span>
              </div>
              {pakaiDalamPersen !== null ? (
                <div>
                  <div className="spread label" style={{ fontSize: "var(--text-xs)" }}>
                    <span>Penggunaan batas paket</span>
                    <span>{pakaiDalamPersen}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={pakaiDalamPersen}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Penggunaan batas produk"
                    style={{
                      height: 8,
                      borderRadius: "var(--radius-pill)",
                      background: "var(--color-rail-2)",
                      overflow: "hidden",
                      marginTop: "var(--space-xs)"
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${pakaiDalamPersen}%`,
                        background: pakaiDalamPersen > 80 ? "var(--color-danger)" : "var(--color-accent)",
                        borderRadius: "var(--radius-pill)",
                        transition: "width 0.3s ease"
                      }}
                    />
                  </div>
                </div>
              ) : null}
              <div className="spread">
                <span className="label">Periode aktif sampai</span>
                <span className="fig">
                  {waktu(billing.current_period_ends_at ?? billing.trial_ends_at)}
                </span>
              </div>
              <div>
                <Link className="btn" data-variant="outline" data-size="sm" href={`/dashboard/${businessId}/langganan`}>
                  Kelola langganan
                </Link>
              </div>
            </div>
          </section>
        ) : null}

        <section className="card">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Stok menipis</h2>
            <Link className="label link-underline" href={`/dashboard/${businessId}/stok`}>
              Lihat stok
            </Link>
          </div>
          <div className="card__body stack" style={{ gap: "var(--space-sm)" }}>
            {stokMenipis.length === 0 ? (
              <div className="stack" style={{ gap: "var(--space-xs)", padding: "var(--space-md) 0" }}>
                <span className="stat-card__icon" style={{ color: "var(--color-live-ink)" }}>
                  <Package size={28} />
                </span>
                <p className="label" style={{ textAlign: "center" }}>Tidak ada produk yang menipis. Stok aman.</p>
              </div>
            ) : (
              stokMenipis.slice(0, 5).map(product => (
                <div key={product.id} className="spread" style={{ padding: "var(--space-sm) 0", borderBottom: "1px solid var(--color-rule)", alignItems: "center" }}>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", fontWeight: 500 }}>
                    {product.name}
                  </span>
                  <span
                    className="tag"
                    data-tone={product.stock === 0 ? "danger" : "notice"}
                    style={{ fontSize: "var(--text-xs)", padding: "4px var(--space-sm)" }}
                  >
                    {product.stock === 0 ? "Habis" : `${product.stock} tersisa`}
                  </span>
                </div>
              ))
            )}
            {stokMenipis.length > 5 && (
              <Link className="label link-underline" href={`/dashboard/${businessId}/stok`} style={{ marginTop: "var(--space-xs)" }}>
                Lihat semua {stokMenipis.length} produk menipis
              </Link>
            )}
          </div>
        </section>
      </div>

      <section className="stack" style={{ gap: "var(--space-md)" }}>
        <div className="section-head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Pesanan terbaru</h2>
          <Link className="btn" data-size="sm" data-variant="ghost" href={`/dashboard/${businessId}/pesanan`}>
            Semua pesanan <ArrowRight size={16} />
          </Link>
        </div>

        {orders.length === 0 ? (
          <div className="card card--flat stack" style={{ gap: "var(--space-md)", textAlign: "center", padding: "var(--space-3xl) var(--space-xl)" }}>
            <span className="stat-card__icon" style={{ color: "var(--color-muted)", margin: "0 auto" }}>
              <ShoppingBag size={48} />
            </span>
            <div className="stack" style={{ gap: "var(--space-xs)" }}>
              <strong style={{ fontSize: "var(--text-lg)" }}>Belum ada pesanan</strong>
              <p className="label">Buat pesanan pertama dari halaman Pesanan.</p>
            </div>
            <Link className="btn" data-size="sm" href={`/dashboard/${businessId}/pesanan`}>
              Buat pesanan
            </Link>
          </div>
        ) : (
          <div className="card card--flat table-wrap">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">Nomor</th>
                  <th scope="col">Pelanggan</th>
                  <th scope="col">Isi</th>
                  <th scope="col" className="table__num">Total</th>
                  <th scope="col">Status</th>
                  <th scope="col">Bayar</th>
                  <th scope="col">Waktu</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {orders.slice(0, 5).map(order => (
                  <tr key={order.id}>
                    <td data-label="Nomor" className="fig">
                      {order.order_number}
                    </td>
                    <td data-label="Pelanggan">
                      <div className="stack" style={{ gap: 2 }}>
                        <span>{formatCustomerName(order.customer_name, order.customer_phone)}</span>
                        {formatCustomerPhone(order.customer_phone) ? (
                          <span className="label fig">{formatCustomerPhone(order.customer_phone)}</span>
                        ) : null}
                      </div>
                    </td>
                    <td data-label="Isi" className="label" style={{ maxWidth: "30ch" }}>
                      {order.items.map(item => `${item.product_name} x${item.quantity}`).join(", ") || "-"}
                    </td>
                    <td data-label="Total" className="table__num">
                      {rupiah(order.total_amount)}
                    </td>
                    <td data-label="Status">
                      <span className="tag">{order.status}</span>
                    </td>
                    <td data-label="Bayar">
                      <span
                        className="tag"
                        data-tone={
                          order.payment_status === "verified"
                            ? "live"
                            : order.payment_status === "reported"
                              ? "notice"
                              : order.payment_status === "rejected"
                                ? "danger"
                                : undefined
                        }
                      >
                        {PAYMENT_STATUS_LABEL[order.payment_status] ?? order.payment_status}
                      </span>
                    </td>
                    <td data-label="Waktu" className="label">
                      {waktu(order.created_at)}
                    </td>
                    <td>
                      <Link
                        className="btn"
                        data-size="sm"
                        data-variant="quiet"
                        href={`/dashboard/${businessId}/pesanan/${order.id}`}
                      >
                        Buka
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {isManager(business) ? (
        <section className="card">
          <div className="card__head">
            <div className="stack" style={{ gap: 2 }}>
              <h2 style={{ fontSize: "var(--text-title)" }}>Profil Bisnis & Pengaturan Asisten AI</h2>
              <span className="label">
                Atur identitas toko, batas konteks, dan instruksi khusus untuk asisten AI WhatsApp.
              </span>
            </div>
          </div>
          <div className="card__body">
            <ActionForm
              action={updateBusinessProfileAction.bind(null, businessId)}
              submitLabel="Simpan Pengaturan Toko & AI"
              variant="primary"
            >
              <div className="stack" style={{ gap: "var(--space-lg)" }}>
                <label className="stack" style={{ gap: "var(--space-xs)" }}>
                  <span className="label" style={{ fontWeight: 600 }}>Nama Bisnis</span>
                  <input
                    name="name"
                    type="text"
                    className="input"
                    defaultValue={currentBiz.name}
                    required
                    minLength={2}
                    maxLength={120}
                    disabled={!writable}
                  />
                </label>

                <label className="stack" style={{ gap: "var(--space-xs)" }}>
                  <span className="label" style={{ fontWeight: 600 }}>Deskripsi Toko</span>
                  <textarea
                    name="description"
                    className="input"
                    rows={3}
                    defaultValue={currentBiz.description ?? ""}
                    placeholder="Contoh: Toko kopi kekinian dan biji sangrai lokal. Melayani takeaway & delivery."
                    maxLength={2000}
                    disabled={!writable}
                  />
                  <span className="label" style={{ fontSize: "var(--text-xs)" }}>
                    Deskripsi ini otomatis menjadi pengantar konteks profil toko saat bot menjawab pesan pelanggan.
                  </span>
                </label>

                <div className="stack" style={{ gap: "var(--space-md)", borderTop: "1px solid var(--color-rule)", paddingTop: "var(--space-md)" }}>
                  <div className="spread">
                    <span className="label" style={{ fontWeight: 600 }}>Jam Operasional & Hari Buka</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-md)" }}>
                    <label className="stack" style={{ gap: "var(--space-xs)" }}>
                      <span className="label" style={{ fontWeight: 600 }}>Buka (HH:mm)</span>
                      <input
                        name="operating_hours_open"
                        type="time"
                        className="input"
                        defaultValue={(currentBiz.operating_hours as { open?: string })?.open ?? "09:00"}
                        disabled={!writable}
                      />
                    </label>
                    <label className="stack" style={{ gap: "var(--space-xs)" }}>
                      <span className="label" style={{ fontWeight: 600 }}>Tutup (HH:mm)</span>
                      <input
                        name="operating_hours_close"
                        type="time"
                        className="input"
                        defaultValue={(currentBiz.operating_hours as { close?: string })?.close ?? "21:00"}
                        disabled={!writable}
                      />
                    </label>
                  </div>
                  <fieldset className="stack" style={{ gap: "var(--space-xs)" }} disabled={!writable}>
                    <legend className="label" style={{ fontWeight: 600 }}>Hari Buka</legend>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-sm)" }}>
                      {[
                        { value: 1, label: "Sen" },
                        { value: 2, label: "Sel" },
                        { value: 3, label: "Rab" },
                        { value: 4, label: "Kam" },
                        { value: 5, label: "Jum" },
                        { value: 6, label: "Sab" },
                        { value: 7, label: "Min" }
                      ].map(day => (
                        <label key={day.value} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", border: "1px solid var(--color-rule)", borderRadius: "var(--radius-md)", cursor: "pointer", fontSize: "var(--text-sm)", transition: "background-color 0.15s, border-color 0.15s" }}>
                          <input
                            type="checkbox"
                            name="operating_days"
                            value={String(day.value)}
                            defaultChecked={(currentBiz.operating_days as number[])?.includes(day.value) ?? true}
                            disabled={!writable}
                          />
                          <span>{day.label}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>

                <div className="stack" style={{ gap: "var(--space-sm)", borderTop: "1px solid var(--color-rule)", paddingTop: "var(--space-md)" }}>
                  <div className="spread">
                    <div className="stack" style={{ gap: 2 }}>
                      <span className="label" style={{ fontWeight: 600 }}>Gaya Bahasa &amp; Template Balasan Asisten AI</span>
                      <span className="label" style={{ fontSize: "var(--text-xs)" }}>
                        Pilih dari template terkurasi platform agar respons selalu relevan, mudah dipahami, dan hemat token.
                      </span>
                    </div>
                    <span className="tag" data-tone={canCustomAi ? "live" : "notice"}>
                      {canCustomAi
                        ? `Tier ${billing?.plan_name ?? "Growth"} · 7 Opsi`
                        : "Mode Hemat · 3 Opsi Dasar"}
                    </span>
                  </div>

                  <AiPresetSelector
                    businessId={businessId}
                    initialRaw={currentBiz.ai_custom_instructions}
                    disabled={!writable}
                    economyOnly={!canCustomAi}
                    maxAiTokens={maxAiTokens}
                  />
                </div>
              </div>
            </ActionForm>
          </div>
        </section>
      ) : null}

      {!writable ? (
        <Alert tone="warning" title="Langganan Tidak Aktif">
          Data tetap bisa dibaca, tetapi perubahan diblokir sampai pembayaran selesai.
        </Alert>
      ) : null}
    </div>
  );
}