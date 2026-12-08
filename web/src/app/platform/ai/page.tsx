import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { api } from "@/lib/api";
import { getSession } from "@/lib/session";
import { angka } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { updateAiGlobalConfigAction, updateBusinessAiLimitsAction } from "@/app/platform-actions";

export const metadata: Metadata = { title: "AI & Kuota Token — Platform" };

type AiUsageRow = {
  id: string;
  name: string;
  slug: string;
  status: string;
  ai_paused: boolean;
  ai_daily_limit_override: number | null;
  plan_code: string;
  plan_name: string;
  plan_max_tokens: number;
  replies_24h: number;
  replies_30d: number;
  effective_daily_cap: number;
  in_auto_economy: boolean;
  est_tokens_30d: number;
};

type AiGlobalConfig = {
  model: string;
  starter_daily_cap: number;
  growth_daily_cap: number;
  lowest_output_tokens: number;
};

export default async function PlatformAiPage() {
  const session = await getSession();
  if (!session.authenticated) redirect("/masuk");
  if (!session.is_platform_admin) redirect("/dashboard");

  const res = await api<{ config: AiGlobalConfig; businesses: AiUsageRow[] }>({
    path: "/platform/ai-usage"
  });

  const config: AiGlobalConfig = res.ok
    ? res.data.config
    : {
        model: "gemini/gemini-3.5-flash-lite",
        starter_daily_cap: 80,
        growth_daily_cap: 300,
        lowest_output_tokens: 65
      };
  const businesses = res.ok ? res.data.businesses : [];

  const total24h = businesses.reduce((s, b) => s + b.replies_24h, 0);
  const totalEstTokens = businesses.reduce((s, b) => s + b.est_tokens_30d, 0);
  const autoEconCount = businesses.filter(b => b.in_auto_economy).length;
  const pausedCount = businesses.filter(b => b.ai_paused).length;

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>AI &amp; Kuota Token</h1>
          <p className="label">
            Kontrol model AI aktif, batas auto-hemat global, dan pemakaian balasan AI tiap bisnis.
          </p>
        </div>
      </header>

      <section className="card-grid">
        <article className="card stat-card">
          <span className="stat-card__head">Balasan AI 24 jam</span>
          <span className="stat-card__value">{angka(total24h)}</span>
        </article>
        <article className="card stat-card">
          <span className="stat-card__head">Est. token 30 hari</span>
          <span className="stat-card__value">{angka(totalEstTokens)}</span>
        </article>
        <article className="card stat-card">
          <span className="stat-card__head">Mode Auto-Hemat</span>
          <span className="stat-card__value">{angka(autoEconCount)}</span>
        </article>
        <article className="card stat-card">
          <span className="stat-card__head">AI Dijeda</span>
          <span className="stat-card__value">{angka(pausedCount)}</span>
        </article>
      </section>

      <section className="card">
        <div className="card__head">
          <div className="stack" style={{ gap: 2 }}>
            <h2 style={{ fontSize: "var(--text-title)" }}>Pengaturan Global Asisten AI</h2>
            <span className="label">
              Perubahan langsung aktif dalam ~30 detik tanpa restart server.
            </span>
          </div>
        </div>
        <div className="card__body">
          <ActionForm
            action={updateAiGlobalConfigAction}
            submitLabel="Simpan konfigurasi AI"
            className="stack"
          >
            <div className="form-grid">
              <label className="field">
                <span>Model AI Aktif</span>
                <select className="input" name="model" defaultValue={config.model}>
                  <option value="gemini/gemini-3.5-flash-lite">gemini/gemini-3.5-flash-lite (Paling cepat &amp; irit)</option>
                  <option value="gemini/gemini-3.6-flash">gemini/gemini-3.6-flash</option>
                  <option value="gemini/gemini-3.7-flash">gemini/gemini-3.7-flash</option>
                  <option value="gemini/gemini-3.8-flash">gemini/gemini-3.8-flash</option>
                  <option value="openai/gpt-4.1-nano">openai/gpt-4.1-nano</option>
                  <option value="openai/gpt-4o-mini">openai/gpt-4o-mini</option>
                </select>
              </label>

              <label className="field">
                <span>Batas Harian Starter (balasan/24j)</span>
                <input
                  className="input fig"
                  type="number"
                  name="starter_daily_cap"
                  min={10}
                  max={10000}
                  defaultValue={config.starter_daily_cap}
                  required
                />
              </label>

              <label className="field">
                <span>Batas Harian Growth+ (balasan/24j)</span>
                <input
                  className="input fig"
                  type="number"
                  name="growth_daily_cap"
                  min={20}
                  max={50000}
                  defaultValue={config.growth_daily_cap}
                  required
                />
              </label>

              <label className="field">
                <span>Batas Output Terendah Auto-Hemat (token)</span>
                <input
                  className="input fig"
                  type="number"
                  name="lowest_output_tokens"
                  min={40}
                  max={120}
                  defaultValue={config.lowest_output_tokens}
                  required
                />
              </label>
            </div>
          </ActionForm>
        </div>
      </section>

      <section className="card card--flat table-wrap">
        <table className="table table--stack">
          <thead>
            <tr>
              <th scope="col">Bisnis</th>
              <th scope="col">Paket</th>
              <th scope="col">Balasan 24j / Batas</th>
              <th scope="col">Est. Token 30h</th>
              <th scope="col">Status AI</th>
              <th scope="col">Kontrol</th>
            </tr>
          </thead>
          <tbody>
            {businesses.length === 0 ? (
              <tr>
                <td colSpan={6} className="label">Belum ada bisnis terdaftar.</td>
              </tr>
            ) : (
              businesses.map(biz => (
                <tr key={biz.id}>
                  <td data-label="Bisnis">
                    <div className="stack" style={{ gap: 2 }}>
                      <Link href={`/platform/businesses/${biz.id}`}>{biz.name}</Link>
                      <span className="label fig">{biz.slug}</span>
                    </div>
                  </td>
                  <td data-label="Paket">
                    <span className="tag">{biz.plan_name}</span>
                  </td>
                  <td data-label="Balasan 24j">
                    <span className="fig">
                      {angka(biz.replies_24h)} / {angka(biz.effective_daily_cap)}
                    </span>
                    {biz.ai_daily_limit_override != null ? (
                      <span className="label" style={{ display: "block", fontSize: 11 }}>
                        Override manual
                      </span>
                    ) : null}
                  </td>
                  <td data-label="Est. Token 30h" className="fig">
                    ~{angka(biz.est_tokens_30d)}
                  </td>
                  <td data-label="Status AI">
                    {biz.ai_paused ? (
                      <span className="tag" data-tone="danger">Dijeda</span>
                    ) : biz.in_auto_economy ? (
                      <span className="tag" data-tone="notice">Auto-Hemat ({config.lowest_output_tokens}t)</span>
                    ) : (
                      <span className="tag" data-tone="live">Normal</span>
                    )}
                  </td>
                  <td data-label="Kontrol">
                    <div className="row" style={{ gap: "var(--space-xs)" }}>
                      <form action={updateBusinessAiLimitsAction.bind(null, biz.id)}>
                        <input type="hidden" name="ai_paused" value={biz.ai_paused ? "false" : "true"} />
                        <button
                          type="submit"
                          className="btn"
                          data-size="sm"
                          data-variant={biz.ai_paused ? "primary" : "outline"}
                        >
                          {biz.ai_paused ? "Aktifkan AI" : "Jeda AI"}
                        </button>
                      </form>
                      <form
                        action={updateBusinessAiLimitsAction.bind(null, biz.id)}
                        className="row"
                        style={{ gap: 4 }}
                      >
                        <input
                          className="input fig"
                          type="number"
                          name="ai_daily_limit_override"
                          placeholder={String(biz.effective_daily_cap)}
                          defaultValue={biz.ai_daily_limit_override ?? ""}
                          min={5}
                          max={50000}
                          style={{ width: 84, minHeight: 32, padding: "0 8px", fontSize: "var(--text-xs)" }}
                          title="Override batas harian (kosongkan untuk default)"
                        />
                        <button type="submit" className="btn" data-size="sm" data-variant="ghost">
                          Set
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
