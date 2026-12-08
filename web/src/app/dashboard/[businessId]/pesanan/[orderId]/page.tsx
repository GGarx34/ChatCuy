import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBusiness, getBilling, canWrite, isManager } from "@/lib/guard-bridge";
import { api } from "@/lib/api";
import { updateOrderAction } from "@/app/dashboard-actions";
import { ActionForm } from "@/components/action-form";
import {
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  rupiah,
  waktu,
  formatCustomerName,
  formatCustomerPhone
} from "@/lib/format";
import { ArrowLeft, AlertTriangle, ShieldCheck, Package } from "@/components/icons";
import type { Order } from "@/lib/types";

export const metadata = { title: "Detail pesanan" };

export default async function PesananDetailPage({
  params
}: {
  params: Promise<{ businessId: string; orderId: string }>;
}) {
  const { businessId, orderId } = await params;
  const business = await requireBusiness(businessId);
  const billing = await getBilling(businessId);
  const writable = canWrite(billing);

  const result = await api<{ order: Order }>({
    path: `/businesses/${businessId}/orders/${orderId}`
  });

  if (!result.ok) notFound();
  const order = result.data.order;

  const bolehVerifikasi = writable && isManager(business);

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <Link className="label" href={`/dashboard/${businessId}/pesanan`} style={{ textDecoration: "underline" }}>
            <ArrowLeft size={16} /> Kembali ke daftar pesanan
          </Link>
          <h1 style={{ fontSize: "var(--text-section)" }} className="fig">
            {order.order_number}
          </h1>
          <p className="label" style={{ marginTop: 2 }}>
            Kode ini bisa digunakan pelanggan untuk konfirmasi pembayaran
          </p>
          <div className="row">
            <span className="tag">{ORDER_STATUS_LABEL[order.status] ?? order.status}</span>
            <span
              className="tag"
              data-tone={order.payment_status === "verified" ? "live" : order.payment_status === "reported" ? "notice" : undefined}
            >
              {PAYMENT_STATUS_LABEL[order.payment_status] ?? order.payment_status}
            </span>
            <span className="label">{waktu(order.created_at)}</span>
          </div>
        </div>
      </header>

      {/* Alur langkah pesanan & pembayaran visual */}
      <div className="card" style={{ background: "var(--color-rail)", padding: "var(--space-md)" }}>
        <div className="spread" style={{ flexWrap: "wrap", gap: "var(--space-sm)" }}>
          {[
            {
              num: "1",
              label: "Pesanan Dibuat",
              done: true,
              current: order.status === "pending" && order.payment_status === "unpaid"
            },
            {
              num: "2",
              label: "Bukti Dilaporkan",
              done: order.payment_status === "reported" || order.payment_status === "verified",
              current: order.payment_status === "reported"
            },
            {
              num: "3",
              label: "Pembayaran Lunas",
              done: order.payment_status === "verified",
              current: order.payment_status === "verified" && order.status !== "completed" && order.status !== "processing"
            },
            {
              num: "4",
              label: order.status === "completed" ? "Selesai" : "Diproses",
              done: order.status === "completed",
              current: order.status === "processing"
            }
          ].map(step => (
            <div
              key={step.num}
              className="row"
              style={{
                gap: "var(--space-xs)",
                alignItems: "center",
                opacity: step.done || step.current ? 1 : 0.4
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "24px",
                  height: "24px",
                  borderRadius: "50%",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  background: step.done ? "var(--color-live)" : step.current ? "var(--color-accent)" : "var(--color-rule-strong)",
                  color: step.done || step.current ? "#fff" : "var(--color-muted)"
                }}
              >
                {step.done ? "✓" : step.num}
              </span>
              <span style={{ fontSize: "var(--text-sm)", fontWeight: step.current ? 600 : 400 }}>
                {step.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {!writable ? (
        <div className="notice" data-tone="danger" role="alert" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <AlertTriangle size={20} />
          <div>
            <strong>Langganan tidak aktif</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              Detail pesanan tetap terbaca, tetapi perubahan status dan
              verifikasi pembayaran diblokir.
            </p>
          </div>
        </div>
      ) : !bolehVerifikasi ? (
        <div className="notice" data-tone="notice" role="status" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <ShieldCheck size={20} />
          <div>
            <strong>Kamu masuk sebagai staf</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              Status pesanan bisa diubah, tetapi verifikasi pembayaran hanya
              oleh owner atau admin.
            </p>
          </div>
        </div>
      ) : null}

      <div className="card-grid" style={{ alignItems: "start" }}>
        <section className="card">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Isi pesanan</h2>
            <span className="fig">{rupiah(order.total_amount)}</span>
          </div>
          <div className="card__body stack" style={{ gap: "var(--space-md)" }}>
            <div className="stack" style={{ gap: "var(--space-xs)" }}>
              <span className="label">Pelanggan</span>
              <strong>{formatCustomerName(order.customer_name, order.customer_phone)}</strong>
              {formatCustomerPhone(order.customer_phone) ? (
                <span className="fig">{formatCustomerPhone(order.customer_phone)}</span>
              ) : null}
            </div>
            <hr className="hairline" />
            <div className="table-wrap">
              <table className="table table--stack">
                <thead>
                  <tr>
                    <th scope="col">Produk</th>
                    <th scope="col" className="table__num">Jumlah</th>
                    <th scope="col" className="table__num">Harga</th>
                    <th scope="col" className="table__num">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item, index) => (
                    <tr key={item.id ?? index}>
                      <td data-label="Produk">
                        <div className="stack" style={{ gap: 2 }}>
                          <span>{item.product_name}</span>
                          {item.variant_label ? (
                            <span className="tag" data-tone="accent" style={{ alignSelf: "flex-start", fontSize: "0.75rem" }}>
                              {item.variant_label}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td data-label="Jumlah" className="table__num">{item.quantity}</td>
                      <td data-label="Harga" className="table__num">{rupiah(item.unit_price)}</td>
                      <td data-label="Subtotal" className="table__num">{rupiah(item.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {order.notes ? (
              <>
                <hr className="hairline" />
                <div className="stack" style={{ gap: "var(--space-xs)" }}>
                  <span className="label">Catatan</span>
                  <p>{order.notes}</p>
                </div>
              </>
            ) : null}

            <hr className="hairline" />
            <div className="stack" style={{ gap: "var(--space-xs)" }}>
              <span className="label">Metode pembayaran</span>
              <span>{order.payment_method_label ?? "Belum ditentukan"}</span>
              {order.payment_instructions ? (
                <p className="label" style={{ whiteSpace: "pre-wrap" }}>
                  {order.payment_instructions}
                </p>
              ) : null}
              {order.payment_reference ? (
                <span className="label fig">Referensi: {order.payment_reference}</span>
              ) : null}
              {order.payment_note ? <p className="label">{order.payment_note}</p> : null}
              {order.paid_at ? <span className="label">Dibayar {waktu(order.paid_at)}</span> : null}
            </div>
          </div>
        </section>

        <div className="stack" style={{ gap: "var(--space-lg)" }}>
          <section className="card">
            <div className="card__head">
              <h2 style={{ fontSize: "var(--text-title)" }}>Ubah status</h2>
            </div>
            <div className="card__body">
              {writable ? (
                <ActionForm
                  action={updateOrderAction.bind(null, businessId, orderId)}
                  submitLabel="Simpan perubahan"
                >
                  <div className="field">
                    <label htmlFor="status">Status pesanan</label>
                    <select className="select" id="status" name="status" defaultValue={order.status}>
                      {Object.entries(ORDER_STATUS_LABEL).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {bolehVerifikasi ? (
                    <div className="field">
                      <label htmlFor="payment_status">Status pembayaran</label>
                      <select
                        className="select"
                        id="payment_status"
                        name="payment_status"
                        defaultValue={order.payment_status}
                      >
                        {Object.entries(PAYMENT_STATUS_LABEL).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <p className="hint">
                        Pilih Lunas setelah dana benar-benar masuk. Pilihan Lunas mencatat waktu dan
                        verifikator.
                      </p>
                    </div>
                  ) : null}

                  {bolehVerifikasi ? (
                    <>
                      <div className="field">
                        <label htmlFor="payment_reference">Referensi transfer</label>
                        <input
                          className="input fig"
                          id="payment_reference"
                          name="payment_reference"
                          defaultValue={order.payment_reference ?? ""}
                          maxLength={200}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="payment_note">Catatan verifikasi</label>
                        <textarea
                          className="textarea"
                          id="payment_note"
                          name="payment_note"
                          defaultValue={order.payment_note ?? ""}
                          rows={2}
                          maxLength={2000}
                        />
                      </div>
                    </>
                  ) : null}
                </ActionForm>
              ) : (
                <p className="label">Perubahan status butuh langganan aktif.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}