import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession, getPlatformAutomation, setPlatformAutomation, type PlatformAutomationItem } from "@/lib/session";
import { Bot } from "@/components/icons";

export const metadata: Metadata = { title: "Automasi" };

const N8N_URL = process.env.AUTOMATION_PUBLIC_URL ?? "http://127.0.0.1:5680";

function ToggleForm({ item, enabled }: { item: PlatformAutomationItem; enabled: boolean }) {
  return (
    <form
      action={async () => {
        "use server";
        await setPlatformAutomation(item.id, !enabled);
      }}
    >
      <button
        type="submit"
        className="btn"
        data-size="sm"
        data-variant={enabled ? "default" : "primary"}
      >
        {enabled ? "Matikan" : "Nyalakan"}
      </button>
    </form>
  );
}

export default async function PlatformAutomationPage() {
  const session = await getSession();
  if (!session.authenticated) redirect("/masuk");
  if (!session.is_platform_admin) redirect("/dashboard");

  const automation = await getPlatformAutomation();

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Automasi</h1>
          <p className="label">
            Satu mesin otomasi melayani semua bisnis. Tombol di tabel mengatur siapa yang
            dibalas bot, per bisnis — tanpa menyentuh workflow.
          </p>
        </div>
      </header>

      {!automation ? (
        <p className="notice" data-tone="danger" role="alert">
          Data automasi gagal dimuat dari API. Coba muat ulang halaman.
        </p>
      ) : (
        <>
          <section className="card-grid">
            <article className="card stat-card">
              <span className="stat-card__head">
                <span className="stat-card__icon" aria-hidden="true">
                  <Bot size={18} />
                </span>
                Editor workflow
              </span>
              <span className="stat-card__value" style={{ fontSize: "var(--text-title)" }}>
                <a className="link-underline" href={N8N_URL} target="_blank" rel="noreferrer">
                  Buka editor workflow
                </a>
              </span>
              <span className="stat-card__meta">
                {automation.n8n_configured
                  ? "Terhubung: kredensial otomasi tersimpan."
                  : "Belum terhubung: workflow belum ditempel ke ChatCuy."}
              </span>
            </article>

            <article className="card stat-card">
              <span className="stat-card__head">
                <span className="stat-card__icon" aria-hidden="true">WA</span>
                Webhook pesan masuk
              </span>
              <span className="stat-card__value" style={{ fontSize: "var(--text-title)" }}>
                <span className="tag" data-tone={automation.webhook_configured ? "live" : "notice"}>
                  {automation.webhook_configured ? "Terpasang" : "Belum diisi"}
                </span>
              </span>
              <span className="stat-card__meta">
                {automation.webhook_configured
                  ? "Pesan masuk diteruskan ke workflow."
                  : "Isi konfigurasi webhook di .env setelah domain siap."}
              </span>
            </article>
          </section>

          <section className="stack" style={{ gap: "var(--space-md)" }}>
            <div className="section-head">
              <h2 style={{ fontSize: "var(--text-title)" }}>Per bisnis</h2>
            </div>

            {automation.items.length === 0 ? (
              <p className="notice">Belum ada bisnis terdaftar.</p>
            ) : (
              <div className="card card--flat table-wrap">
                <table className="table table--stack">
                  <thead>
                    <tr>
                      <th scope="col">Bisnis</th>
                      <th scope="col">Status bisnis</th>
                      <th scope="col" className="table__num">Nomor WA nyambung</th>
                      <th scope="col">Bot</th>
                      <th scope="col" />
                    </tr>
                  </thead>
                  <tbody>
                    {automation.items.map(item => (
                      <tr key={item.id}>
                        <td data-label="Bisnis">
                          <div className="stack" style={{ gap: 2 }}>
                            <Link href={`/platform/businesses/${item.id}`}>{item.name}</Link>
                            <span className="label fig">{item.slug}</span>
                          </div>
                        </td>
                        <td data-label="Status bisnis">
                          <span
                            className="tag"
                            data-tone={
                              item.status === "active"
                                ? "live"
                                : item.status === "suspended" || item.status === "closed"
                                  ? "danger"
                                  : "notice"
                            }
                          >
                            {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                          </span>
                        </td>
                        <td data-label="Nomor WA" className="table__num">{item.wa_connected}</td>
                        <td data-label="Bot">
                          <span className="tag" data-tone={item.automation_enabled ? "live" : undefined}>
                            {item.automation_enabled ? "Membalas" : "Mati"}
                          </span>
                        </td>
                        <td>
                          <ToggleForm item={item} enabled={item.automation_enabled} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <p className="label">
            Bisnis yang dinonaktifkan (status Nonaktif/Tutup) tidak dibalas bot apa pun yang
            ditandai di halaman ini, meskipun togglnya menyala.
          </p>
        </>
      )}
    </div>
  );
}
