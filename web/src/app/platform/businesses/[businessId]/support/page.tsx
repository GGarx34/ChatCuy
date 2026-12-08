import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import type { Metadata } from "next";
import { api } from "@/lib/api";
import { getSession } from "@/lib/session";
import {
  BILLING_LABEL,
  formatCustomerName,
  formatCustomerPhone,
  PAYMENT_STATUS_LABEL,
  rupiah,
  waktu
} from "@/lib/format";
import { Alert } from "@/components/alert";
import { ArrowLeft } from "@/components/icons";

export const metadata: Metadata = { title: "Mode Bantuan Pelanggan (Hanya-Baca)" };

type SupportViewData = {
  business: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    status: string;
    automation_enabled: boolean;
    ai_paused: boolean;
    sub_status: string | null;
    plan_name: string | null;
    current_period_ends_at: string | null;
  };
  products: Array<{
    id: string;
    sku: string | null;
    name: string;
    price: number;
    stock_quantity: number;
    is_active: boolean;
  }>;
  orders: Array<{
    id: string;
    order_number: string;
    status: string;
    payment_status: string;
    total_amount: number;
    created_at: string;
    customer_name: string | null;
    customer_phone: string | null;
  }>;
  conversations: Array<{
    id: string;
    status: string;
    updated_at: string;
    customer_name: string | null;
    customer_phone: string | null;
    last_message: string | null;
  }>;
  whatsapp_accounts: Array<{
    id: string;
    phone_number: string | null;
    session_name: string;
    status: string;
    created_at: string;
  }>;
};

export default async function PlatformBusinessSupportViewPage({
  params
}: {
  params: Promise<{ businessId: string }>;
}) {
  const session = await getSession();
  if (!session.authenticated) redirect("/masuk");
  if (!session.is_platform_admin) redirect("/dashboard");

  const { businessId } = await params;
  const res = await api<SupportViewData>({
    path: `/platform/businesses/${encodeURIComponent(businessId)}/support-view`
  });

  if (!res.ok) notFound();
  const { business, products, orders, conversations, whatsapp_accounts } = res.data;

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <Alert tone="warning" title="Mode Bantuan Pelanggan (Hanya-Baca · Tercatat di Audit Log)">
        Anda sedang meninjau data operasional <strong>{business.name}</strong> sebagai superadmin dalam mode hanya-baca.
        Tidak ada tombol ubah/hapus di halaman ini.
      </Alert>

      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-sm)" }}>
          <Link className="btn" data-size="sm" data-variant="ghost" href={`/platform/businesses/${business.id}`}>
            <ArrowLeft size={16} /> Kembali ke detail bisnis
          </Link>
          <h1 style={{ fontSize: "var(--text-section)" }}>Inspeksi: {business.name}</h1>
          <div className="row" style={{ gap: "var(--space-sm)" }}>
            <span className="tag" data-tone="accent">{business.plan_name ?? "Tanpa paket"}</span>
            <span className="tag" data-tone={business.sub_status === "active" ? "live" : "notice"}>
              {BILLING_LABEL[business.sub_status ?? ""] ?? business.sub_status ?? "-"}
            </span>
            <span className="tag" data-tone={business.ai_paused ? "danger" : "live"}>
              {business.ai_paused ? "AI Dijeda" : "AI Aktif"}
            </span>
          </div>
        </div>
      </header>

      <section className="stack" style={{ gap: "var(--space-md)" }}>
        <h2 style={{ fontSize: "var(--text-title)" }}>Nomor WhatsApp ({whatsapp_accounts.length})</h2>
        <div className="card card--flat table-wrap">
          <table className="table table--stack">
            <thead>
              <tr>
                <th scope="col">Nomor</th>
                <th scope="col">Status</th>
                <th scope="col">Ditambahkan</th>
              </tr>
            </thead>
            <tbody>
              {whatsapp_accounts.length === 0 ? (
                <tr><td colSpan={3} className="label">Belum ada nomor WhatsApp terhubung.</td></tr>
              ) : (
                whatsapp_accounts.map(acc => (
                  <tr key={acc.id}>
                    <td data-label="Nomor" className="fig">{acc.phone_number ?? "-"}</td>
                    <td data-label="Status">
                      <span className="tag" data-tone={acc.status === "connected" ? "live" : acc.status === "error" ? "danger" : "notice"}>
                        {acc.status}
                      </span>
                    </td>
                    <td data-label="Ditambahkan" className="label">{waktu(acc.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="stack" style={{ gap: "var(--space-md)" }}>
        <h2 style={{ fontSize: "var(--text-title)" }}>Katalog Produk ({products.length})</h2>
        <div className="card card--flat table-wrap">
          <table className="table table--stack">
            <thead>
              <tr>
                <th scope="col">Produk</th>
                <th scope="col" className="table__num">Harga</th>
                <th scope="col" className="table__num">Stok</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {products.length === 0 ? (
                <tr><td colSpan={4} className="label">Belum ada produk.</td></tr>
              ) : (
                products.map(p => (
                  <tr key={p.id}>
                    <td data-label="Produk">
                      <div className="stack" style={{ gap: 2 }}>
                        <strong>{p.name}</strong>
                        {p.sku ? <span className="label fig">{p.sku}</span> : null}
                      </div>
                    </td>
                    <td data-label="Harga" className="table__num">{rupiah(p.price)}</td>
                    <td data-label="Stok" className="table__num">{p.stock_quantity}</td>
                    <td data-label="Status">
                      <span className="tag" data-tone={p.is_active ? "live" : undefined}>
                        {p.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="stack" style={{ gap: "var(--space-md)" }}>
        <h2 style={{ fontSize: "var(--text-title)" }}>Pesanan Terbaru ({orders.length})</h2>
        <div className="card card--flat table-wrap">
          <table className="table table--stack">
            <thead>
              <tr>
                <th scope="col">No. Pesanan</th>
                <th scope="col">Pelanggan</th>
                <th scope="col" className="table__num">Total</th>
                <th scope="col">Pembayaran</th>
                <th scope="col">Waktu</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 ? (
                <tr><td colSpan={5} className="label">Belum ada pesanan.</td></tr>
              ) : (
                orders.map(o => {
                  const safePhone = formatCustomerPhone(o.customer_phone);
                  return (
                    <tr key={o.id}>
                      <td data-label="No. Pesanan" className="fig"><strong>{o.order_number}</strong></td>
                      <td data-label="Pelanggan">
                        <div className="stack" style={{ gap: 2 }}>
                          <span>{formatCustomerName(o.customer_name, o.customer_phone)}</span>
                          {safePhone ? <span className="label fig">{safePhone}</span> : null}
                        </div>
                      </td>
                      <td data-label="Total" className="table__num">{rupiah(o.total_amount)}</td>
                      <td data-label="Pembayaran">
                        <span className="tag">{PAYMENT_STATUS_LABEL[o.payment_status] ?? o.payment_status}</span>
                      </td>
                      <td data-label="Waktu" className="label">{waktu(o.created_at)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="stack" style={{ gap: "var(--space-md)" }}>
        <h2 style={{ fontSize: "var(--text-title)" }}>Percakapan Terbaru ({conversations.length})</h2>
        <div className="card card--flat table-wrap">
          <table className="table table--stack">
            <thead>
              <tr>
                <th scope="col">Pelanggan</th>
                <th scope="col">Pesan Terakhir</th>
                <th scope="col">Diperbarui</th>
              </tr>
            </thead>
            <tbody>
              {conversations.length === 0 ? (
                <tr><td colSpan={3} className="label">Belum ada percakapan.</td></tr>
              ) : (
                conversations.map(cv => {
                  const safePhone = formatCustomerPhone(cv.customer_phone);
                  return (
                    <tr key={cv.id}>
                      <td data-label="Pelanggan">
                        <div className="stack" style={{ gap: 2 }}>
                          <strong>{formatCustomerName(cv.customer_name, cv.customer_phone)}</strong>
                          {safePhone ? <span className="label fig">{safePhone}</span> : null}
                        </div>
                      </td>
                      <td data-label="Pesan Terakhir" className="label">
                        {cv.last_message ? cv.last_message.slice(0, 110) : "-"}
                      </td>
                      <td data-label="Diperbarui" className="label">{waktu(cv.updated_at)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
