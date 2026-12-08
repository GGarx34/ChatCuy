import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { api } from "@/lib/api";
import { getSession, getPlatformSubscriptions } from "@/lib/session";
import { angka, rupiah, waktu, BILLING_LABEL } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { Alert } from "@/components/alert";
import { PlanManager } from "@/components/plan-manager";
import {
  createCouponAction,
  deleteCouponAction,
  toggleCouponAction
} from "@/app/platform-actions";

export const metadata: Metadata = { title: "Langganan Platform" };

function tone(status: string) {
  if (status === "active") return "live";
  if (status === "suspended" || status === "scheduled_for_deletion") return "danger";
  return "notice";
}

export default async function PlatformSubscriptionsPage() {
  const session = await getSession();
  if (!session.authenticated) redirect("/masuk");
  if (!session.is_platform_admin) redirect("/dashboard");

  const [data, couponRes] = await Promise.all([
    getPlatformSubscriptions(),
    api<{
      coupons: Array<{
        id: string;
        code: string;
        description: string | null;
        discount_type: "percent" | "fixed_idr";
        discount_value: number;
        max_uses: number | null;
        used_count: number;
        expires_at: string | null;
        is_active: boolean;
      }>;
    }>({ path: "/platform/coupons" })
  ]);
  const coupons = couponRes.ok ? couponRes.data.coupons : [];

  if (!data) {
    return (
      <div className="stack" style={{ gap: "var(--space-lg)" }}>
        <h1 style={{ fontSize: "var(--text-section)" }}>Langganan & pendapatan</h1>
        <Alert tone="danger">Gagal memuat data langganan. Coba muat ulang.</Alert>
      </div>
    );
  }

  const { summary, revenue, plans, invoices, expiring_soon } = data;

  const cards = [
    { label: "Langganan aktif", value: angka(Number(summary.active)), hint: "termasuk trial" },
    { label: "Pendapatan bulanan", value: rupiah(Number(revenue.mrr)), hint: "estimasi MRR" },
    { label: "Nilai kontrak aktif", value: rupiah(Number(revenue.contracted)), hint: "total tagihan" },
    { label: "Dalam grace", value: angka(Number(summary.grace)), hint: "perlu ditagih" }
  ];

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Langganan & pendapatan</h1>
          <p className="label">
            Paket, pelanggan, dan tagihan seluruh bisnis. MRR menormalkan paket tahunan ke nilai
            bulanan.
          </p>
        </div>
      </header>

      <section className="card-grid" aria-label="Ringkasan langganan">
        {cards.map(card => (
          <article key={card.label} className="card stat-card">
            <span className="stat-card__head">{card.label}</span>
            <span className="stat-card__value">{card.value}</span>
            <span className="label">{card.hint}</span>
          </article>
        ))}
      </section>

      <section className="card card--flat">
        <div className="card__head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Paket</h2>
        </div>
        <div className="table-wrap">
          <table className="table table--stack">
            <thead>
              <tr>
                <th scope="col">Paket</th>
                <th scope="col" className="table__num">Harga</th>
                <th scope="col" className="table__num">Pelanggan</th>
                <th scope="col" className="table__num">MRR</th>
                <th scope="col" className="table__num">Produk</th>
                <th scope="col" className="table__num">Staf</th>
                <th scope="col" className="table__num">Nomor WA</th>
                <th scope="col" className="table__num">AI Tokens</th>
                <th scope="col">Custom Prompt</th>
              </tr>
            </thead>
            <tbody>
              {plans.map(plan => (
                <tr key={plan.code}>
                  <td data-label="Paket">
                    <div className="stack" style={{ gap: 2 }}>
                      <strong>{plan.name}</strong>
                      <span className="label fig">{plan.code}</span>
                    </div>
                  </td>
                  <td data-label="Harga" className="table__num">
                    {rupiah(plan.price_idr)}
                    <span className="label">/{plan.billing_interval === "year" ? "thn" : "bln"}</span>
                  </td>
                  <td data-label="Pelanggan" className="table__num">{angka(Number(plan.subscribers))}</td>
                  <td data-label="MRR" className="table__num">{rupiah(Number(plan.mrr))}</td>
                  <td data-label="Produk" className="table__num">{angka(plan.product_limit)}</td>
                  <td data-label="Staf" className="table__num">{angka(plan.staff_limit)}</td>
                  <td data-label="Nomor WA" className="table__num">{angka(plan.whatsapp_account_limit)}</td>
                  <td data-label="AI Tokens" className="table__num fig">{plan.ai_max_tokens ?? 120}</td>
                  <td data-label="Custom Prompt">
                    <span className="tag" data-tone={plan.ai_custom_prompt_allowed ? "live" : "notice"}>
                      {plan.ai_custom_prompt_allowed ? "Diizinkan (250 kata)" : "Baku (150 kata)"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <PlanManager plans={plans} />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))",
          gap: "var(--space-lg)"
        }}
      >
        <section className="card card--flat">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Status langganan</h2>
          </div>
          <div className="table-wrap">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">Status</th>
                  <th scope="col" className="table__num">Bisnis</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["active", summary.active],
                  ["trialing", summary.trialing],
                  ["grace", summary.grace],
                  ["suspended", summary.suspended],
                  ["scheduled_for_deletion", summary.scheduled_for_deletion]
                ].map(([status, total]) => (
                  <tr key={status as string}>
                    <td data-label="Status">
                      <span className="tag" data-tone={tone(status as string)}>
                        {BILLING_LABEL[status as string] ?? status}
                      </span>
                    </td>
                    <td data-label="Bisnis" className="table__num">{angka(Number(total))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card card--flat">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Tagihan</h2>
          </div>
          {invoices.length === 0 ? (
            <div className="card__body">
              <p className="label">Belum ada tagihan tercatat.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table table--stack">
                <thead>
                  <tr>
                    <th scope="col">Status</th>
                    <th scope="col" className="table__num">Jumlah</th>
                    <th scope="col" className="table__num">Nilai</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map(row => (
                    <tr key={row.status}>
                      <td data-label="Status">{BILLING_LABEL[row.status] ?? row.status}</td>
                      <td data-label="Jumlah" className="table__num">{angka(Number(row.total))}</td>
                      <td data-label="Nilai" className="table__num">{rupiah(Number(row.amount))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="card card--flat">
        <div className="card__head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Segera berakhir (7 hari)</h2>
        </div>
        {expiring_soon.length === 0 ? (
          <div className="card__body">
            <p className="label">Tidak ada langganan yang berakhir dalam 7 hari ke depan.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">Bisnis</th>
                  <th scope="col">Status</th>
                  <th scope="col">Paket</th>
                  <th scope="col">Periode berakhir</th>
                  <th scope="col">Batas grace</th>
                </tr>
              </thead>
              <tbody>
                {expiring_soon.map(row => (
                  <tr key={row.business_id}>
                    <td data-label="Bisnis">
                      <Link href={`/platform/businesses/${row.business_id}`}>
                        {row.business_name}
                      </Link>
                    </td>
                    <td data-label="Status">
                      <span className="tag" data-tone={tone(row.status)}>
                        {BILLING_LABEL[row.status] ?? row.status}
                      </span>
                    </td>
                    <td data-label="Paket" className="fig">{row.plan_code}</td>
                    <td data-label="Periode berakhir" className="label">
                      {row.current_period_ends_at ? waktu(row.current_period_ends_at) : "-"}
                    </td>
                    <td data-label="Batas grace" className="label">
                      {row.grace_ends_at ? waktu(row.grace_ends_at) : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {/* #7: Kupon & Promo Platform */}
      <section className="stack" style={{ gap: "var(--space-md)" }}>
        <h2 style={{ fontSize: "var(--text-title)" }}>Kupon &amp; Promo Diskon</h2>
        <div className="card">
          <div className="card__body">
            <ActionForm
              action={createCouponAction}
              submitLabel="Buat kupon promo"
              className="stack"
            >
              <div className="form-grid">
                <label className="field">
                  <span>Kode Kupon</span>
                  <input className="input fig" name="code" placeholder="PROMO20" required />
                </label>
                <label className="field">
                  <span>Tipe Diskon</span>
                  <select className="input" name="discount_type" defaultValue="percent">
                    <option value="percent">Persentase (%)</option>
                    <option value="fixed_idr">Potongan Nominal (Rp)</option>
                  </select>
                </label>
                <label className="field">
                  <span>Nilai Diskon</span>
                  <input className="input fig" type="number" name="discount_value" min={1} placeholder="20" required />
                </label>
                <label className="field">
                  <span>Batas Pemakaian (Opsional)</span>
                  <input className="input fig" type="number" name="max_uses" min={1} placeholder="100" />
                </label>
                <label className="field">
                  <span>Berlaku Sampai (Opsional)</span>
                  <input className="input" type="datetime-local" name="expires_at" />
                </label>
                <label className="field">
                  <span>Catatan / Keterangan</span>
                  <input className="input" name="description" placeholder="Promo pengguna baru / referral" />
                </label>
              </div>
            </ActionForm>
          </div>
        </div>

        {coupons.length > 0 ? (
          <div className="card card--flat table-wrap">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">Kode</th>
                  <th scope="col">Diskon</th>
                  <th scope="col">Pemakaian</th>
                  <th scope="col">Status</th>
                  <th scope="col">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map(c => (
                  <tr key={c.id}>
                    <td data-label="Kode">
                      <div className="stack" style={{ gap: 2 }}>
                        <strong className="fig">{c.code}</strong>
                        {c.description ? <span className="label">{c.description}</span> : null}
                      </div>
                    </td>
                    <td data-label="Diskon" className="fig">
                      {c.discount_type === "percent" ? `${c.discount_value}%` : rupiah(c.discount_value)}
                    </td>
                    <td data-label="Pemakaian" className="fig">
                      {c.used_count} / {c.max_uses ?? "∞"}
                    </td>
                    <td data-label="Status">
                      <span className="tag" data-tone={c.is_active ? "live" : undefined}>
                        {c.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td data-label="Aksi">
                      <div className="row" style={{ gap: "var(--space-xs)" }}>
                        <form action={toggleCouponAction.bind(null, c.id, !c.is_active)}>
                          <button type="submit" className="btn" data-size="sm" data-variant="outline">
                            {c.is_active ? "Matikan" : "Aktifkan"}
                          </button>
                        </form>
                        <form action={deleteCouponAction.bind(null, c.id)}>
                          <button type="submit" className="btn" data-size="sm" data-variant="danger">
                            Hapus
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}
