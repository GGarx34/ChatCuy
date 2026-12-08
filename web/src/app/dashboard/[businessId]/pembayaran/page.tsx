import { requireBusiness, getBilling, canWrite, isManager } from "@/lib/guard-bridge";
import { api } from "@/lib/api";
import {
  savePaymentMethodAction,
  togglePaymentMethodAction
} from "@/app/dashboard-actions";
import { ActionForm, PlainForm } from "@/components/action-form";
import { QrisUpload } from "@/components/qris-upload";
import { METHOD_LABEL, waktu } from "@/lib/format";
import { CreditCard, QrCode, AlertTriangle, ShieldCheck } from "@/components/icons";
import type { PaymentMethod } from "@/lib/types";

export const metadata = { title: "Metode pembayaran" };

export default async function PembayaranPage({
  params
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const business = await requireBusiness(businessId);
  const billing = await getBilling(businessId);
  const writable = canWrite(billing);

  const result = await api<{ methods: PaymentMethod[] }>({
    path: `/businesses/${businessId}/payment-methods`
  });
  const methods = result.ok ? result.data.methods : [];
  const bolehUbah = writable && isManager(business);

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Metode pembayaran</h1>
          <p className="label">
            Transfer bank ditampilkan otomatis di detail pesanan. QRIS disimpan sebagai gambar
            supaya bisa dikirim manual ke customer atau ditunjukkan dari dashboard.
          </p>
        </div>
      </header>

      {!writable ? (
        <div className="notice" data-tone="danger" role="alert" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <AlertTriangle size={20} />
          <div>
            <strong>Langganan tidak aktif</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              Metode pembayaran tetap terbaca, tetapi perubahan diblokir sampai pembayaran selesai.
            </p>
          </div>
        </div>
      ) : !bolehUbah ? (
        <div className="notice" data-tone="notice" role="status" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <ShieldCheck size={20} />
          <div>
            <strong>Hanya owner atau admin</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              yang dapat mengubah metode pembayaran.
            </p>
          </div>
        </div>
      ) : null}

      {bolehUbah ? (
        <section className="card">
          <div className="card__head">
            <div className="stack" style={{ gap: 2 }}>
              <h2 style={{ fontSize: "var(--text-title)" }}>Tambah metode</h2>
              <span className="label">Pilih jenisnya dulu; gambar QRIS bisa diunggah setelah tersimpan.</span>
            </div>
          </div>
          <div className="card__body">
            <ActionForm
              action={savePaymentMethodAction.bind(null, businessId)}
              submitLabel="Simpan metode"
              className="stack"
            >
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="method_type">Jenis pembayaran</label>
                  <select className="select" id="method_type" name="method_type" defaultValue="bank_transfer" required>
                    {Object.entries(METHOD_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="label">Label</label>
                  <input
                    className="input"
                    id="label"
                    name="label"
                    placeholder="BCA a.n. Toko Contoh"
                    required
                    minLength={2}
                    maxLength={100}
                  />
                  <span className="hint">Nama yang dilihat admin saat memilih metode di pesanan.</span>
                </div>
              </div>
              <div className="field">
                <label htmlFor="instructions">Instruksi pembayaran</label>
                <textarea
                  className="textarea"
                  id="instructions"
                  name="instructions"
                  rows={3}
                  placeholder="Transfer ke 1234567890, lalu kirim bukti transfer di chat."
                  required
                  minLength={2}
                  maxLength={2000}
                />
                <span className="hint">
                  Untuk QRIS, tulis langkah singkat: buka aplikasi bank, pindai gambar, lalu kirim bukti.
                </span>
              </div>
            </ActionForm>
          </div>
        </section>
      ) : null}

      <section className="stack" style={{ gap: "var(--space-lg)" }}>
        <div className="section-head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Daftar metode</h2>
          {methods.length > 0 ? <span className="label">{methods.length} metode</span> : null}
        </div>

        {!result.ok ? (
          <div className="notice" data-tone="danger" role="alert" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
            <strong>Gagal memuat metode:</strong> {result.message}
          </div>
        ) : methods.length === 0 ? (
          <div className="card card--flat stack" style={{ gap: "var(--space-md)", textAlign: "center", padding: "var(--space-3xl) var(--space-xl)" }}>
            <div className="row" style={{ justifyContent: "center", gap: "var(--space-md)" }}>
              <span className="stat-card__icon"><CreditCard size={32} /></span>
              <span className="stat-card__icon"><QrCode size={32} /></span>
            </div>
            <div className="stack" style={{ gap: "var(--space-xs)" }}>
              <strong style={{ fontSize: "var(--text-lg)" }}>Belum ada metode pembayaran</strong>
              <p className="label" style={{ maxWidth: "56ch" }}>
                Tambahkan transfer bank atau QRIS supaya customer tahu harus bayar ke mana.
              </p>
            </div>
          </div>
        ) : (
          <div className="stack" style={{ gap: "var(--space-lg)" }}>
            {methods.map(method => (
              <article key={method.id} className="card">
                <div className="card__head">
                  <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                    <strong style={{ fontSize: "var(--text-lg)" }}>{method.label}</strong>
                    <span className="label">
                      {METHOD_LABEL[method.method_type] ?? method.method_type}
                      {method.method_type === "qris"
                        ? method.qris_image_path
                          ? " · gambar tersimpan"
                          : " · kirim manual"
                        : ""}
                    </span>
                  </div>
                  <div className="row">
                    <span className="tag" data-tone={method.is_active ? "live" : undefined}>
                      {method.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                    <span className="label">{waktu(method.created_at)}</span>
                  </div>
                </div>

                <div className="card__body stack" style={{ gap: "var(--space-lg)" }}>
                  <div className="stack" style={{ gap: "var(--space-xs)" }}>
                    <span className="label">Instruksi</span>
                    <p style={{ whiteSpace: "pre-wrap", maxWidth: "70ch" }}>{method.instructions}</p>
                  </div>

                  {method.method_type === "qris" ? (
                    <div className="stack" style={{ gap: "var(--space-sm)" }}>
                      <span className="label">Gambar QRIS</span>
                      <QrisUpload
                        businessId={businessId}
                        methodId={method.id}
                        hasImage={Boolean(method.qris_image_path)}
                        disabled={!bolehUbah}
                      />
                    </div>
                  ) : null}

                  {bolehUbah ? (
                    <div className="row" style={{ paddingTop: "var(--space-xs)" }}>
                      <PlainForm
                        action={togglePaymentMethodAction.bind(
                          null,
                          businessId,
                          method.id,
                          !method.is_active
                        )}
                        submitLabel={method.is_active ? "Nonaktifkan" : "Aktifkan"}
                        variant={method.is_active ? "danger" : "primary"}
                        confirm={
                          method.is_active
                            ? "Nonaktifkan metode ini? Pesanan lama tetap menyimpan labelnya."
                            : undefined
                        }
                      />
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}