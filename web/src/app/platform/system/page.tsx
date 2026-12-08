import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { api } from "@/lib/api";
import { getSession } from "@/lib/session";
import { waktu } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import {
  createAnnouncementAction,
  deleteAnnouncementAction,
  restartWhatsAppSessionAction,
  toggleAnnouncementAction
} from "@/app/platform-actions";

export const metadata: Metadata = { title: "Kesehatan, Pengumuman & Audit — Platform" };

type HealthService = {
  id: string;
  name: string;
  ok: boolean;
  latency_ms: number;
  summary: string;
};

type WaRow = {
  id: string;
  session_name: string;
  phone_number: string | null;
  status: string;
  business_name: string;
};

type Announcement = {
  id: string;
  title: string;
  body: string;
  tone: string;
  is_active: boolean;
  starts_at: string;
  ends_at: string | null;
  created_at: string;
};

type AuditLog = {
  id: string;
  actor_email: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
};

export default async function PlatformSystemPage() {
  const session = await getSession();
  if (!session.authenticated) redirect("/masuk");
  if (!session.is_platform_admin) redirect("/dashboard");

  const [healthRes, annRes, auditRes] = await Promise.all([
    api<{ checked_at: string; services: HealthService[]; whatsapp_accounts: WaRow[] }>({
      path: "/platform/health"
    }),
    api<{ announcements: Announcement[] }>({ path: "/platform/announcements" }),
    api<{ logs: AuditLog[] }>({ path: "/platform/audit-logs" })
  ]);

  const services = healthRes.ok ? healthRes.data.services : [];
  const waAccounts = healthRes.ok ? healthRes.data.whatsapp_accounts : [];
  const announcements = annRes.ok ? annRes.data.announcements : [];
  const logs = auditRes.ok ? auditRes.data.logs : [];

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Kesehatan Layanan, Pengumuman &amp; Audit</h1>
          <p className="label">
            Pantau status layanan inti, mulai ulang sesi WhatsApp bermasalah, kirim banner global, dan tinjau jejak aksi platform.
          </p>
        </div>
      </header>

      {/* #3: Panel Kesehatan Layanan */}
      <section className="stack" style={{ gap: "var(--space-md)" }}>
        <h2 style={{ fontSize: "var(--text-title)" }}>Status Layanan Real-Time</h2>
        <div className="card-grid">
          {services.map(svc => (
            <article key={svc.id} className="card stack" style={{ gap: "var(--space-xs)", padding: "var(--space-lg)" }}>
              <div className="spread">
                <strong>{svc.name}</strong>
                <span className="tag" data-tone={svc.ok ? "live" : "danger"}>
                  {svc.ok ? "Sehat" : "Gangguan"}
                </span>
              </div>
              <p className="label" style={{ margin: 0 }}>{svc.summary}</p>
              <span className="label fig" style={{ fontSize: "var(--text-xs)" }}>
                Latensi: {svc.latency_ms} ms
              </span>
            </article>
          ))}
        </div>

        <div className="card card--flat table-wrap">
          <table className="table table--stack">
            <thead>
              <tr>
                <th scope="col">Bisnis</th>
                <th scope="col">Nomor WhatsApp</th>
                <th scope="col">Status</th>
                <th scope="col">Pemulihan</th>
              </tr>
            </thead>
            <tbody>
              {waAccounts.length === 0 ? (
                <tr>
                  <td colSpan={4} className="label">Belum ada nomor WhatsApp terdaftar.</td>
                </tr>
              ) : (
                waAccounts.map(acc => (
                  <tr key={acc.id}>
                    <td data-label="Bisnis"><strong>{acc.business_name}</strong></td>
                    <td data-label="Nomor" className="fig">{acc.phone_number ?? "-"}</td>
                    <td data-label="Status">
                      <span
                        className="tag"
                        data-tone={
                          acc.status === "connected"
                            ? "live"
                            : acc.status === "error"
                              ? "danger"
                              : "notice"
                        }
                      >
                        {acc.status}
                      </span>
                    </td>
                    <td data-label="Pemulihan">
                      <form action={restartWhatsAppSessionAction.bind(null, acc.id)}>
                        <button type="submit" className="btn" data-size="sm" data-variant="outline">
                          Restart Sesi
                        </button>
                      </form>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* #4: Pengumuman Global / Banner Maintenance */}
      <section className="stack" style={{ gap: "var(--space-md)" }}>
        <h2 style={{ fontSize: "var(--text-title)" }}>Pengumuman Global &amp; Banner Maintenance</h2>
        <div className="card">
          <div className="card__body">
            <ActionForm
              action={createAnnouncementAction}
              submitLabel="Tayangkan pengumuman"
              className="stack"
            >
              <div className="form-grid">
                <label className="field">
                  <span>Judul Banner</span>
                  <input className="input" name="title" placeholder="Contoh: Pemeliharaan Terjadwal" required />
                </label>
                <label className="field">
                  <span>Tingkat / Warna</span>
                  <select className="input" name="tone" defaultValue="info">
                    <option value="info">Info (Netral)</option>
                    <option value="live">Fitur Baru (Hijau)</option>
                    <option value="warning">Peringatan / Maintenance (Kuning)</option>
                    <option value="danger">Gangguan Darurat (Merah)</option>
                  </select>
                </label>
                <label className="field">
                  <span>Berakhir Pada (Opsional)</span>
                  <input className="input" type="datetime-local" name="ends_at" />
                </label>
              </div>
              <label className="field">
                <span>Isi Pesan</span>
                <textarea
                  className="input"
                  name="body"
                  rows={2}
                  placeholder="Tulis informasi singkat yang akan tampil di bagian atas dashboard seluruh bisnis..."
                  required
                />
              </label>
            </ActionForm>
          </div>
        </div>

        {announcements.length > 0 ? (
          <div className="card card--flat table-wrap">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">Pengumuman</th>
                  <th scope="col">Status</th>
                  <th scope="col">Berakhir</th>
                  <th scope="col">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {announcements.map(ann => (
                  <tr key={ann.id}>
                    <td data-label="Pengumuman">
                      <div className="stack" style={{ gap: 2 }}>
                        <strong>{ann.title}</strong>
                        <span className="label">{ann.body}</span>
                      </div>
                    </td>
                    <td data-label="Status">
                      <span className="tag" data-tone={ann.is_active ? "live" : undefined}>
                        {ann.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td data-label="Berakhir" className="label">
                      {ann.ends_at ? waktu(ann.ends_at) : "Tanpa batas"}
                    </td>
                    <td data-label="Aksi">
                      <div className="row" style={{ gap: "var(--space-xs)" }}>
                        <form action={toggleAnnouncementAction.bind(null, ann.id, !ann.is_active)}>
                          <button type="submit" className="btn" data-size="sm" data-variant="outline">
                            {ann.is_active ? "Matikan" : "Aktifkan"}
                          </button>
                        </form>
                        <form action={deleteAnnouncementAction.bind(null, ann.id)}>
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

      {/* #5: Audit Log Aksi Platform */}
      <section className="stack" style={{ gap: "var(--space-md)" }}>
        <h2 style={{ fontSize: "var(--text-title)" }}>Audit Log Aksi Platform</h2>
        <div className="card card--flat table-wrap">
          <table className="table table--stack">
            <thead>
              <tr>
                <th scope="col">Waktu</th>
                <th scope="col">Pelaku</th>
                <th scope="col">Aksi</th>
                <th scope="col">Target</th>
                <th scope="col">Detail</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="label">Belum ada riwayat aksi platform tercatat.</td>
                </tr>
              ) : (
                logs.map(log => (
                  <tr key={log.id}>
                    <td data-label="Waktu" className="label">{waktu(log.created_at)}</td>
                    <td data-label="Pelaku" className="fig">{log.actor_email ?? "-"}</td>
                    <td data-label="Aksi">
                      <span className="tag">{log.action}</span>
                    </td>
                    <td data-label="Target" className="label">
                      {log.target_type}{log.target_id ? ` · ${log.target_id.slice(0, 8)}` : ""}
                    </td>
                    <td data-label="Detail" className="label fig" style={{ fontSize: "var(--text-xs)", maxWidth: 280 }}>
                      {JSON.stringify(log.details)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
