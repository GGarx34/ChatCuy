import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import type { Metadata } from "next";
import { getSession, getPlatformBusiness, getPlatformTraffic, updatePlatformBusinessStatus, setPlatformAutomation } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { overrideBusinessSubscriptionAction } from "@/app/platform-actions";
import { rupiah, waktu, BILLING_LABEL, angka, formatCustomerName } from "@/lib/format";
import { Message, Package, ShoppingBag, Users, ArrowLeft } from "@/components/icons";

export const metadata: Metadata = { title: "Detail Bisnis" };

function statusTone(status: string) {
  if (status === "active") return "live";
  if (status === "suspended" || status === "scheduled_for_deletion") return "danger";
  return "notice";
}

export default async function PlatformBusinessDetailPage({
  params
}: {
  params: Promise<{ businessId: string }>;
}) {
  const session = await getSession();
  if (!session.authenticated) redirect("/masuk");
  if (!session.is_platform_admin) redirect("/dashboard");

  const { businessId } = await params;
  const biz = await getPlatformBusiness(businessId);
  if (!biz) notFound();

  const traffic = await getPlatformTraffic({ days: 14, businessId });

  const statCards = [
    { icon: Package, label: "Produk", value: angka(biz.stats.products) },
    { icon: ShoppingBag, label: "Pesanan", value: angka(biz.stats.orders) },
    { icon: Users, label: "Anggota", value: angka(biz.stats.members) },
    {
      icon: Message,
      label: "Percakapan",
      value: traffic ? angka(Number(traffic.totals.conversations)) : "-"
    }
  ];

  const info: Array<[string, React.ReactNode]> = [
    ["Nama", biz.name],
    ["Slug", <span className="fig" key="slug">{biz.slug}</span>],
    [
      "Status",
      <span className="tag" data-tone={statusTone(biz.status)} key="status">
        {biz.status.charAt(0).toUpperCase() + biz.status.slice(1)}
      </span>
    ],
    ["Zona waktu", biz.timezone],
    ["Dibuat", <span className="label" key="created">{waktu(biz.created_at)}</span>],
    ["Diperbarui", <span className="label" key="updated">{waktu(biz.updated_at)}</span>]
  ];

  const sub = biz.subscription;
  const subRows: Array<[string, React.ReactNode]> = [];
  if (sub) {
    subRows.push(["Paket", sub.plan_name ?? "-"]);
    subRows.push([
      "Status",
      <span className="tag" data-tone={statusTone(sub.status ?? "active")} key="substatus">
        {BILLING_LABEL[sub.status ?? "active"] ?? sub.status ?? "-"}
      </span>
    ]);
    subRows.push(["Interval", sub.billing_interval === "year" ? "Tahunan" : "Bulanan"]);
    subRows.push(["Harga", <span className="fig" key="price">{rupiah(sub.price_idr ?? 0)}</span>]);
    if (sub.trial_ends_at)
      subRows.push(["Trial berakhir", <span className="label" key="trial">{waktu(sub.trial_ends_at)}</span>]);
    if (sub.current_period_ends_at)
      subRows.push([
        "Periode berakhir",
        <span className="label" key="period">{waktu(sub.current_period_ends_at)}</span>
      ]);
    if (sub.grace_ends_at)
      subRows.push(["Masa tenggang", <span className="label" key="grace">{waktu(sub.grace_ends_at)}</span>]);
    if (sub.suspended_at)
      subRows.push(["Nonaktif sejak", <span className="label" key="susp">{waktu(sub.suspended_at)}</span>]);
  }

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-sm)" }}>
          <Link className="btn" data-size="sm" data-variant="ghost" href="/platform/businesses">
            <ArrowLeft size={16} /> Daftar bisnis
          </Link>
          <h1 style={{ fontSize: "var(--text-section)" }}>{biz.name}</h1>
          <p className="label fig">{biz.slug}</p>
        </div>
        <div className="action-row">
          <Link
            className="btn"
            data-variant="primary"
            data-size="sm"
            href={`/platform/businesses/${biz.id}/support`}
          >
            Mode Bantuan (Hanya-Baca)
          </Link>
          <Link
            className="btn"
            data-variant="outline"
            data-size="sm"
            href={`/platform/traffic?businessId=${biz.id}`}
          >
            Pantau trafik
          </Link>
        </div>
      </header>

      <section className="card-grid" aria-label="Statistik bisnis">
        {statCards.map(card => {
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

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))",
          gap: "var(--space-lg)",
          alignItems: "start"
        }}
      >
        <section className="card">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Informasi bisnis</h2>
          </div>
          <div className="card__body stack" style={{ gap: 0 }}>
            {info.map(([label, value], index) => (
              <div key={label}>
                <div className="spread" style={{ paddingBlock: "var(--space-sm)" }}>
                  <span className="label">{label}</span>
                  <span>{value}</span>
                </div>
                {index < info.length - 1 ? <hr className="hairline" /> : null}
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Owner</h2>
          </div>
          <div className="card__body stack" style={{ gap: 0 }}>
            {biz.owner ? (
              <>
                <div className="spread" style={{ paddingBlock: "var(--space-sm)" }}>
                  <span className="label">Nama</span>
                  <span>{biz.owner.full_name ?? "Tanpa nama"}</span>
                </div>
                <hr className="hairline" />
                <div className="spread" style={{ paddingBlock: "var(--space-sm)" }}>
                  <span className="label">Email</span>
                  <span className="fig">{biz.owner.email}</span>
                </div>
                <hr className="hairline" />
                <div className="spread" style={{ paddingBlock: "var(--space-sm)" }}>
                  <span className="label">Nomor WhatsApp</span>
                  <span className="fig">{biz.owner.phone ?? "-"}</span>
                </div>
              </>
            ) : (
              <p className="notice">Owner tidak ditemukan.</p>
            )}
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card__head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Langganan</h2>
          {sub ? (
            <span className="tag" data-tone={statusTone(sub.status ?? "active")}>
              {BILLING_LABEL[sub.status ?? "active"] ?? sub.status}
            </span>
          ) : null}
        </div>
        <div className="card__body stack" style={{ gap: 0 }}>
          {subRows.length === 0 ? (
            <p className="notice">Belum ada langganan untuk bisnis ini.</p>
          ) : (
            subRows.map(([label, value], index) => (
              <div key={label}>
                <div className="spread" style={{ paddingBlock: "var(--space-sm)" }}>
                  <span className="label">{label}</span>
                  <span>{value}</span>
                </div>
                {index < subRows.length - 1 ? <hr className="hairline" /> : null}
              </div>
            ))
          )}
        </div>
      </section>

      {traffic && traffic.recent_messages.length > 0 ? (
        <section className="stack" style={{ gap: "var(--space-md)" }}>
          <div className="section-head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Pesan terbaru</h2>
            <Link className="label link-underline" href={`/platform/traffic?businessId=${biz.id}`}>
              Semua pesan
            </Link>
          </div>
          <div className="card card--flat">
            {traffic.recent_messages.slice(0, 10).map(message => (
              <article key={message.id} className="msg" data-direction={message.direction}>
                <div className="msg__meta">
                  <span className="tag" data-tone={message.direction === "inbound" ? "accent" : undefined}>
                    {message.direction === "inbound" ? "Masuk" : "Keluar"}
                  </span>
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
        </section>
      ) : null}

      <section className="card">
        <div className="card__head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Ubah status bisnis</h2>
        </div>
        <div className="card__body">
          <form
            className="stack"
            style={{ gap: "var(--space-lg)" }}
            action={async (formData: FormData) => {
              "use server";
              const nextStatus = formData.get("status");
              if (nextStatus === "active" || nextStatus === "suspended" || nextStatus === "closed") {
                await updatePlatformBusinessStatus(biz.id, nextStatus);
              }
            }}
          >
            <div className="stack" style={{ gap: "var(--space-sm)" }}>
              {[
                ["active", "Aktifkan", "Bisnis berjalan normal."],
                ["suspended", "Nonaktifkan", "Owner tidak bisa menulis; data tetap tersimpan."],
                ["closed", "Tutup", "Akses bisnis dihentikan."]
              ].map(([value, title, hint]) => (
                <label
                  key={value}
                  className="row"
                  style={{
                    gap: "var(--space-md)",
                    alignItems: "flex-start",
                    padding: "var(--space-md)",
                    border: "var(--rule-hair) solid var(--color-rule)",
                    borderRadius: "var(--radius-input)",
                    cursor: "pointer"
                  }}
                >
                  <input
                    className="checkbox"
                    type="radio"
                    name="status"
                    value={value}
                    defaultChecked={biz.status === value}
                    style={{ marginTop: 2 }}
                  />
                  <span className="stack" style={{ gap: 2 }}>
                    <span style={{ fontWeight: 600 }}>{title}</span>
                    <span className="label">{hint}</span>
                  </span>
                </label>
              ))}
            </div>
            <div>
              <button className="btn" data-variant="primary" type="submit">
                Simpan perubahan
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className="card">
        <div className="card__head">
          <div className="stack" style={{ gap: 2 }}>
            <h2 style={{ fontSize: "var(--text-title)" }}>Override Paket &amp; Perpanjangan Manual</h2>
            <span className="label">
              Ubah paket bisnis, berikan akses Lifetime/VIP, tambah masa trial, atau catat pembayaran transfer manual.
            </span>
          </div>
        </div>
        <div className="card__body">
          <ActionForm
            action={overrideBusinessSubscriptionAction.bind(null, biz.id)}
            submitLabel="Terapkan override langganan"
            className="stack"
          >
            <div className="form-grid">
              <label className="field">
                <span>Paket Tujuan</span>
                <select className="input" name="plan_code" defaultValue={sub?.plan_code ?? "growth_monthly"}>
                  <option value="starter_monthly">Starter Bulanan</option>
                  <option value="starter_yearly">Starter Tahunan</option>
                  <option value="growth_monthly">Growth Bulanan</option>
                  <option value="growth_yearly">Growth Tahunan</option>
                  <option value="pro_monthly">Pro Bulanan</option>
                  <option value="pro_yearly">Pro Tahunan</option>
                  <option value="platform_lifetime">Lifetime (Owner / Partner VIP)</option>
                </select>
              </label>

              <label className="field">
                <span>Status Langganan</span>
                <select className="input" name="status" defaultValue={sub?.status ?? "active"}>
                  <option value="active">Aktif</option>
                  <option value="trialing">Masa Uji Coba (Trial)</option>
                  <option value="grace">Masa Tenggang (Grace)</option>
                  <option value="suspended">Dinonaktifkan (Suspended)</option>
                </select>
              </label>

              <label className="field">
                <span>Tambah Masa Aktif (Hari)</span>
                <input
                  className="input fig"
                  type="number"
                  name="extend_days"
                  min={1}
                  max={3650}
                  defaultValue={30}
                />
              </label>

              <label className="field">
                <span>Catatan Penagihan / Alasan (Audit)</span>
                <input
                  className="input"
                  name="note"
                  placeholder="Contoh: Transfer BCA manual / Kompensasi +7 hari"
                  maxLength={300}
                />
              </label>
            </div>
          </ActionForm>
        </div>
      </section>

      <section className="card">
        <div className="card__head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Automasi (bot)</h2>
          <span className="tag" data-tone={biz.automation_enabled ? "live" : undefined}>
            {biz.automation_enabled ? "Membalas" : "Mati"}
          </span>
        </div>
        <div className="card__body stack" style={{ gap: "var(--space-md)" }}>
          <p className="label" style={{ maxWidth: "62ch" }}>
            Mematikan bot menghentikan balasan otomatis untuk bisnis ini saja. Owner tetap
            bisa membalas manual dari inbox.
          </p>
          <form
            action={async () => {
              "use server";
              await setPlatformAutomation(biz.id, !biz.automation_enabled);
            }}
          >
            <button className="btn" data-variant={biz.automation_enabled ? "default" : "primary"} type="submit">
              {biz.automation_enabled ? "Matikan bot bisnis ini" : "Nyalakan bot bisnis ini"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
