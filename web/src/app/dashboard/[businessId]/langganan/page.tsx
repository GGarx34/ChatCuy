import Link from "next/link";
import {
  requireBusiness,
  getBilling,
  listInvoices,
  listPlans,
  isOwner
} from "@/lib/guard-bridge";
import { createInvoiceAction, startTrialAction } from "@/app/dashboard-actions";
import { ActionForm } from "@/components/action-form";
import { QrisPanel } from "@/components/qris-panel";
import { BILLING_LABEL, rupiah, waktu } from "@/lib/format";
import { CreditCard, AlertTriangle, ShieldCheck, RotateCcw } from "@/components/icons";
import type { Invoice } from "@/lib/types";

export const metadata = { title: "Langganan" };

const INVOICE_LABEL: Record<string, string> = {
  pending: "Menunggu bayar",
  paid: "Lunas",
  expired: "Kedaluwarsa",
  cancelled: "Dibatalkan",
  failed: "Gagal"
};

export default async function LanggananPage({
  params
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const business = await requireBusiness(businessId);
  const owner = isOwner(business);

  const [billing, invoices, plans] = await Promise.all([
    getBilling(businessId),
    listInvoices(businessId),
    listPlans()
  ]);

  const monthly = plans.filter(plan => plan.billing_interval === "month");
  const yearly = plans.filter(plan => plan.billing_interval === "year");
  const pendingInvoice = invoices.find(
    invoice => invoice.status === "pending" && new Date(invoice.expires_at) > new Date()
  );
  const qris = pendingInvoice?.qr_string ?? null;

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Langganan</h1>
          <p className="label">
            Pembayaran QRIS lewat Midtrans. Invoice berlaku 24 jam sejak dibuat.
          </p>
        </div>
      </header>

      {!owner ? (
        <div className="notice" data-tone="notice" role="status" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <ShieldCheck size={20} />
          <div>
            <strong>Hanya owner bisnis</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              yang dapat mengubah langganan. Kamu bisa melihat status dan riwayat di sini.
            </p>
          </div>
        </div>
      ) : null}

      {/* Status sekarang */}
      <section className="card">
        <div className="card__head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Status saat ini</h2>
          {billing ? (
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
          ) : (
            <span className="tag">Belum berlangganan</span>
          )}
        </div>
        <div className="card__body stack" style={{ gap: "var(--space-md)" }}>
          {billing ? (
            <>
              <div className="spread">
                <span className="label">Paket</span>
                <span>
                  {billing.plan_name} ({billing.billing_interval === "year" ? "tahunan" : "bulanan"})
                </span>
              </div>
              <hr className="hairline" />
              <div className="spread">
                <span className="label">Harga</span>
                <span className="fig">{rupiah(billing.price_idr)}</span>
              </div>
              <hr className="hairline" />
              <div className="spread">
                <span className="label">Batas paket</span>
                <span className="fig">
                  {billing.product_limit} produk, {billing.staff_limit} staf,{" "}
                  {billing.whatsapp_account_limit} nomor WA
                </span>
              </div>
              {billing.status === "trialing" ? (
                <>
                  <hr className="hairline" />
                  <div className="spread">
                    <span className="label">Trial berakhir</span>
                    <span className="fig">{waktu(billing.trial_ends_at)}</span>
                  </div>
                </>
              ) : null}
              {billing.current_period_ends_at ? (
                <>
                  <hr className="hairline" />
                  <div className="spread">
                    <span className="label">Periode aktif sampai</span>
                    <span className="fig">{waktu(billing.current_period_ends_at)}</span>
                  </div>
                </>
              ) : null}
              {billing.grace_ends_at ? (
                <>
                  <hr className="hairline" />
                  <div className="spread">
                    <span className="label">Masa tenggang berakhir</span>
                    <span className="fig">{waktu(billing.grace_ends_at)}</span>
                  </div>
                </>
              ) : null}
              {billing.scheduled_deletion_at ? (
                <>
                  <hr className="hairline" />
                  <div className="spread">
                    <span className="label">Dijadwalkan hapus</span>
                    <span className="fig">{waktu(billing.scheduled_deletion_at)}</span>
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <p className="label">
              Bisnis ini belum punya langganan. Mulai trial 14 hari untuk mengaktifkan batas paket
              dan notifikasi tagihan.
            </p>
          )}
        </div>
      </section>

      {/* Invoice menunggu: QR untuk dipindai */}
      {pendingInvoice ? (
        <section className="card">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Invoice menunggu pembayaran</h2>
            <span className="fig">{rupiah(pendingInvoice.amount_idr)}</span>
          </div>
          <div className="card__body stack" style={{ gap: "var(--space-lg)" }}>
            <div className="spread">
              <span className="label">Kedaluwarsa</span>
              <span className="fig">{waktu(pendingInvoice.expires_at)}</span>
            </div>
            {qris ? (
              <QrisPanel qrString={qris} paymentUrl={pendingInvoice.payment_url} />
            ) : (
              <p className="label">
                QR tidak tersedia di invoice ini. Buka halaman pembayaran Midtrans lewat tautan
                berikut.
              </p>
            )}
            {!qris && pendingInvoice.payment_url ? (
              <a
                className="btn"
                data-variant="primary"
                href={pendingInvoice.payment_url}
                target="_blank"
                rel="noreferrer"
              >
                Buka halaman pembayaran
              </a>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Mulai trial bila belum ada langganan */}
      {owner && !billing ? (
        <section className="card">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Mulai trial</h2>
            <RotateCcw size={20} />
          </div>
          <div className="card__body">
            <ActionForm
              action={startTrialAction.bind(null, businessId)}
              submitLabel="Mulai trial"
            >
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="plan_code">Paket setelah trial</label>
                  <select className="select" id="plan_code" name="plan_code" defaultValue={monthly[0]?.code ?? ""} required>
                    {monthly.map(plan => (
                      <option key={plan.code} value={plan.code}>
                        {plan.name}, {rupiah(plan.price_idr)}/bulan
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="owner_phone">Nomor WhatsApp owner</label>
                  <input
                    className="input fig"
                    id="owner_phone"
                    name="owner_phone"
                    inputMode="tel"
                    placeholder="+6281234567890"
                    pattern="^\+[1-9][0-9]{7,14}$"
                    required
                  />
                  <p className="hint">Pengingat tagihan dikirim ke nomor ini bila WhatsApp aktif.</p>
                </div>
              </div>
            </ActionForm>
          </div>
        </section>
      ) : null}

      {/* Buat invoice baru */}
      {owner && billing ? (
        <section className="card">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Buat invoice QRIS</h2>
            <CreditCard size={20} />
          </div>
          <div className="card__body">
            <ActionForm
              action={createInvoiceAction.bind(null, businessId)}
              submitLabel="Buat invoice"
            >
              <div className="field">
                <label htmlFor="invoice-plan">Paket</label>
                <select className="select" id="invoice-plan" name="plan_code" defaultValue={billing.plan_code}>
                  <optgroup label="Bulanan">
                    {monthly.map(plan => (
                      <option key={plan.code} value={plan.code}>
                        {plan.name}, {rupiah(plan.price_idr)}/bulan
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Tahunan">
                    {yearly.map(plan => (
                      <option key={plan.code} value={plan.code}>
                        {plan.name}, {rupiah(plan.price_idr)}/tahun
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </ActionForm>
          </div>
        </section>
      ) : null}

      {/* Riwayat invoice */}
      <section className="stack" style={{ gap: "var(--space-lg)" }}>
        <div className="section-head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Riwayat invoice</h2>
          <span className="label">{invoices.length} total</span>
        </div>

        {invoices.length === 0 ? (
          <div className="card card--flat stack" style={{ gap: "var(--space-md)", textAlign: "center", padding: "var(--space-3xl) var(--space-xl)" }}>
            <span className="stat-card__icon" style={{ color: "var(--color-muted)", margin: "0 auto" }}>
              <CreditCard size={48} />
            </span>
            <div className="stack" style={{ gap: "var(--space-xs)" }}>
              <strong style={{ fontSize: "var(--text-lg)" }}>Belum ada invoice untuk bisnis ini</strong>
              <p className="label">Invoice akan muncul setelah membuat invoice pertama atau memulai trial.</p>
            </div>
          </div>
        ) : (
          <div className="card card--flat table-wrap">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">Dibuat</th>
                  <th scope="col">Paket</th>
                  <th scope="col" className="table__num">Jumlah</th>
                  <th scope="col">Status</th>
                  <th scope="col">Kedaluwarsa</th>
                  <th scope="col">Dibayar</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice: Invoice) => (
                  <tr key={invoice.id}>
                    <td data-label="Dibuat" className="label">{waktu(invoice.created_at)}</td>
                    <td data-label="Paket" className="fig">{invoice.plan_code ?? "-"}</td>
                    <td data-label="Jumlah" className="table__num">{rupiah(invoice.amount_idr)}</td>
                    <td data-label="Status">
                      <span
                        className="tag"
                        data-tone={
                          invoice.status === "paid"
                            ? "live"
                            : invoice.status === "pending"
                              ? "notice"
                              : invoice.status === "failed"
                                ? "danger"
                                : undefined
                        }
                      >
                        {INVOICE_LABEL[invoice.status] ?? invoice.status}
                      </span>
                    </td>
                    <td data-label="Kedaluwarsa" className="label">{waktu(invoice.expires_at)}</td>
                    <td data-label="Dibayar" className="label">{invoice.paid_at ? waktu(invoice.paid_at) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="label">
        Butuh bantuan tagihan?{" "}
        <Link href={`/dashboard/${businessId}/notifikasi`} style={{ textDecoration: "underline" }}>
          Periksa notifikasi
        </Link>{" "}
        untuk pemberitahuan terbaru.
      </p>
    </div>
  );
}