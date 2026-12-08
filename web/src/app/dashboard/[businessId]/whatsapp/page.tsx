import Link from "next/link";
import type { Metadata } from "next";
import { requireBusiness, getBilling, canWrite } from "@/lib/guard-bridge";
import { listWhatsAppAccounts } from "@/lib/session";
import { disconnectWhatsAppAction, connectWhatsAppAction } from "@/app/dashboard-actions";
import { ActionForm } from "@/components/action-form";
import { QrPoller } from "@/components/qr-poller";
import { waktu } from "@/lib/format";
import { Message, ShieldCheck, AlertTriangle, QrCode } from "@/components/icons";

export const metadata: Metadata = { title: "Nomor WhatsApp" };

const STATUS_LABEL: Record<string, string> = {
  connected: "Terhubung",
  connecting: "Menunggu pemindaian",
  disconnected: "Terputus",
  error: "Gagal"
};

function statusTone(status: string) {
  if (status === "connected") return "live";
  if (status === "error") return "danger";
  return "notice";
}

export default async function WhatsAppPage({
  params
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const business = await requireBusiness(businessId);
  const billing = await getBilling(businessId);
  const writable = canWrite(billing);

  const accounts = await listWhatsAppAccounts(businessId);
  const limit = billing?.whatsapp_account_limit ?? null;
  const penuh = limit !== null && accounts.length >= limit;
  const bolehKelola = business.role === "owner";

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Nomor WhatsApp</h1>
          <p className="label">
            {accounts.length} nomor terdaftar
            {limit !== null ? ` dari batas paket ${limit}` : ""}.
          </p>
        </div>
        <Link className="btn" data-variant="outline" data-size="sm" href={`/dashboard/${businessId}/chat`}>
          Buka inbox
        </Link>
      </header>

      {!writable ? (
        <div className="notice" data-tone="danger" role="alert" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <AlertTriangle size={20} />
          <div>
            <strong>Langganan tidak aktif</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              Daftar nomor tetap terbaca, tetapi menambah atau melepas nomor
              diblokir sampai pembayaran selesai.
            </p>
          </div>
        </div>
      ) : !bolehKelola ? (
        <div className="notice" data-tone="notice" role="status" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <ShieldCheck size={20} />
          <div>
            <strong>Hanya owner</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              yang dapat menghubungkan atau melepas nomor WhatsApp.
            </p>
          </div>
        </div>
      ) : penuh ? (
        <div className="notice" data-tone="notice" role="status" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <QrCode size={20} />
          <div>
            <strong>Batas nomor paket sudah penuh</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              Naikkan paket di halaman Langganan untuk menambah nomor.
            </p>
          </div>
        </div>
      ) : null}

      {bolehKelola && writable && !penuh ? (
        <section className="card">
          <div className="card__head">
            <div className="stack" style={{ gap: 2 }}>
              <h2 style={{ fontSize: "var(--text-title)" }}>Hubungkan nomor</h2>
              <span className="label">
                Masukkan nomor toko. Kode pindai akan muncul di bawah dan diperbarui otomatis.
              </span>
            </div>
          </div>
          <div className="card__body">
            <ActionForm
              action={connectWhatsAppAction.bind(null, businessId)}
              submitLabel="Tampilkan kode pindai"
              className="form-grid"
            >
              <div className="field">
                <label htmlFor="phone_number">Nomor WhatsApp toko</label>
                <input
                  className="input fig"
                  id="phone_number"
                  name="phone_number"
                  inputMode="tel"
                  placeholder="+6281234567890"
                  pattern="^\+[1-9][0-9]{7,14}$"
                  required
                />
                <p className="hint">Format internasional, contoh +6281234567890.</p>
              </div>
            </ActionForm>
          </div>
        </section>
      ) : null}

      <section className="stack" style={{ gap: "var(--space-lg)" }}>
        <div className="section-head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Nomor terdaftar</h2>
          <span className="label">{accounts.length} nomor</span>
        </div>

        {accounts.length === 0 ? (
          <div className="card card--flat stack" style={{ gap: "var(--space-md)", textAlign: "center", padding: "var(--space-3xl) var(--space-xl)" }}>
            <span className="stat-card__icon" aria-hidden="true" style={{ margin: "0 auto" }}>
              <Message size={48} />
            </span>
            <div className="stack" style={{ gap: "var(--space-xs)" }}>
              <strong style={{ fontSize: "var(--text-lg)" }}>Belum ada nomor terhubung</strong>
              <p className="label" style={{ maxWidth: "56ch" }}>
                Tanpa nomor terhubung, chatbot tidak bisa menerima pesan dan inbox akan kosong.
                Hubungkan nomor utama toko lebih dulu.
              </p>
            </div>
          </div>
        ) : (
          <div className="stack" style={{ gap: "var(--space-lg)" }}>
            {accounts.map(account => (
              <article key={account.id} className="card">
                <div className="card__head">
                  <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                    <strong className="fig" style={{ fontSize: "var(--text-lg)" }}>
                      {account.phone_number}
                    </strong>
                    <span className="label">WhatsApp toko</span>
                  </div>
                  <div className="row" style={{ gap: "var(--space-sm)" }}>
                    <span className="tag" data-tone={statusTone(account.status)}>
                      {STATUS_LABEL[account.status] ?? account.status}
                    </span>
                    <span className="label">ditambah {waktu(account.created_at)}</span>
                  </div>
                </div>
                <div className="card__body stack" style={{ gap: "var(--space-lg)" }}>
                  <div className="spread">
                    <span className="label">Percakapan</span>
                    <span className="fig">{account.conversations}</span>
                  </div>
                  <div className="spread">
                    <span className="label">Pesan terakhir</span>
                    <span className="label">
                      {account.last_message_at ? waktu(account.last_message_at) : "belum ada"}
                    </span>
                  </div>

                  {account.status === "connected" ? (
                    <div className="notice" data-tone="live" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
                      <span className="stat-card__icon" aria-hidden="true">
                        <ShieldCheck size={20} />
                      </span>
                      <div>
                        <strong>Nomor aktif</strong>
                        <span>Bot menerima dan membalas pesan dari nomor ini.</span>
                      </div>
                    </div>
                  ) : (
                    <QrPoller
                      businessId={businessId}
                      accountId={account.id}
                      initialStatus={account.status}
                      initialQr={null}
                    />
                  )}

                  {bolehKelola && writable ? (
                    <div className="stack" style={{ gap: "var(--space-sm)" }}>
                      <ActionForm
                        action={disconnectWhatsAppAction.bind(null, businessId, account.id)}
                        submitLabel="Lepas nomor"
                        variant="danger"
                        size="sm"
                        confirm="Lepas nomor ini? Percakapan lama tetap tersimpan sebagai riwayat, tetapi bot berhenti menerima pesan baru."
                      >
                        <></>
                      </ActionForm>
                      {Number(account.conversations) > 0 ? (
                        <p className="label">
                          {account.conversations} percakapan lama tetap tersimpan di{" "}
                          <Link className="link-underline" href={`/dashboard/${businessId}/chat`}>
                            inbox
                          </Link>{" "}
                          sebagai riwayat setelah nomor dilepas.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="card card--flat">
        <div className="card__body stack" style={{ gap: "var(--space-sm)" }}>
          <div className="row" style={{ gap: "var(--space-sm)" }}>
            <span className="stat-card__icon" aria-hidden="true">
              <ShieldCheck />
            </span>
            <strong>Apa yang terjadi setelah nomor terhubung</strong>
          </div>
          <p className="label" style={{ maxWidth: "68ch" }}>
            Semua pesan masuk disimpan sebagai percakapan per pelanggan, lengkap dengan waktu dan
            jenis pesan. Staf hanya melihat dan membalas operasional; pengaturan nomor, chatbot, dan
            otomasi tetap di tangan owner.
          </p>
        </div>
      </section>
    </div>
  );
}