import Link from "next/link";
import { requireBusiness, getBilling, canWrite } from "@/lib/guard-bridge";
import { api } from "@/lib/api";
import { CreateOrderForm } from "@/components/create-order-form";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, rupiah, waktu, formatCustomerName, formatCustomerPhone } from "@/lib/format";
import type { Order, PaymentMethod, Product } from "@/lib/types";
import { Search, Filter } from "@/components/icons";

export const metadata = { title: "Pesanan" };

const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "Semua" },
  { value: "pending", label: "Menunggu" },
  { value: "confirmed", label: "Dikonfirmasi" },
  { value: "processing", label: "Diproses" },
  { value: "completed", label: "Selesai" },
  { value: "cancelled", label: "Dibatalkan" }
];

export default async function PesananPage({
  params,
  searchParams
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ status?: string; search?: string }>;
}) {
  const { businessId } = await params;
  const query = await searchParams;
  await requireBusiness(businessId);
  const billing = await getBilling(businessId);
  const writable = canWrite(billing);

  const search = new URLSearchParams();
  if (query.status) search.set("status", query.status);
  if (query.search) search.set("search", query.search);
  const suffix = search.size > 0 ? `?${search.toString()}` : "";

  const [ordersResult, productsResult, methodsResult] = await Promise.all([
    api<{ orders: Order[] }>({ path: `/businesses/${businessId}/orders${suffix}` }),
    api<{ products: Product[] }>({ path: `/businesses/${businessId}/products` }),
    api<{ methods: PaymentMethod[] }>({ path: `/businesses/${businessId}/payment-methods` })
  ]);

  const orders = ordersResult.ok ? ordersResult.data.orders : [];
  const products = productsResult.ok ? productsResult.data.products : [];
  const methods = methodsResult.ok ? methodsResult.data.methods : [];

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Pesanan</h1>
          <p className="label">{orders.length} pesanan ditampilkan, terbaru lebih dulu.</p>
        </div>
        {writable && (
          <Link className="btn" data-variant="primary" data-size="sm" href="#buat-pesanan">
            Buat pesanan
          </Link>
        )}
      </header>

      {!writable ? (
        <div className="notice" data-tone="danger" role="alert" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <Filter size={20} />
          <div>
            <strong>Langganan tidak aktif</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              Pesanan tetap bisa dibaca, tetapi pembuatan dan perubahan diblokir. Verifikasi pembayaran juga butuh langganan aktif.
            </p>
          </div>
        </div>
      ) : null}

      {writable ? (
        <section id="buat-pesanan" className="card">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Buat pesanan</h2>
            <span className="label">Total dihitung dari harga produk di server</span>
          </div>
          <div className="card__body">
            {products.length === 0 ? (
              <div className="stack" style={{ gap: "var(--space-md)", textAlign: "center", padding: "var(--space-xl) 0" }}>
                <strong>Belum ada produk</strong>
                <p className="label">Tambahkan produk sebelum mencatat pesanan.</p>
                <Link className="btn" data-variant="outline" href={`/dashboard/${businessId}/produk`}>
                  Kelola produk
                </Link>
              </div>
            ) : (
              <CreateOrderForm businessId={businessId} products={products} methods={methods} />
            )}
          </div>
        </section>
      ) : null}

      <section className="stack" style={{ gap: "var(--space-lg)" }}>
        <form className="row" method="get" style={{ gap: "var(--space-md)", flexWrap: "wrap" }}>
          <div className="field" style={{ minWidth: 160, flex: "0 0 auto" }}>
            <label htmlFor="status">Filter status</label>
            <select className="select" id="status" name="status" defaultValue={query.status ?? ""}>
              {STATUS_FILTERS.map(filter => (
                <option key={filter.value} value={filter.value}>
                  {filter.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ flex: "1 1 280px", minWidth: 200 }}>
            <label htmlFor="search">Cari</label>
            <div style={{ position: "relative" }}>
              <span style={{ position: "absolute", left: "var(--space-md)", top: "50%", transform: "translateY(-50%)", color: "var(--color-muted)", pointerEvents: "none" }}>
              <Search size={18} />
            </span>
              <input
                className="input"
                id="search"
                name="search"
                defaultValue={query.search ?? ""}
                placeholder="Nomor pesanan, nama, atau nomor pelanggan"
                style={{ paddingLeft: "calc(var(--space-md) + 22px)" }}
              />
            </div>
          </div>
          <button type="submit" className="btn" style={{ alignSelf: "flex-end" }}>
            Terapkan
          </button>
        </form>

        {!ordersResult.ok ? (
          <div className="notice" data-tone="danger" role="alert" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
            <strong>Gagal memuat pesanan:</strong> {ordersResult.message}
          </div>
        ) : orders.length === 0 ? (
          <div className="card card--flat stack" style={{ gap: "var(--space-md)", textAlign: "center", padding: "var(--space-3xl) var(--space-xl)" }}>
            <strong style={{ fontSize: "var(--text-lg)" }}>Tidak ada pesanan</strong>
            <p className="label">{query.status || query.search ? "Coba ubah filter atau kata kunci pencarian." : "Belum ada pesanan yang cocok dengan filter ini."}</p>
            {writable && (
              <Link className="btn" data-size="sm" href={`/dashboard/${businessId}/pesanan`}>
                Buat pesanan baru
              </Link>
            )}
          </div>
        ) : (
          <div className="card card--flat table-wrap">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">Nomor</th>
                  <th scope="col">Pelanggan</th>
                  <th scope="col">Isi</th>
                  <th scope="col" className="table__num">Total</th>
                  <th scope="col">Status</th>
                  <th scope="col">Bayar</th>
                  <th scope="col">Waktu</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {orders.map(order => (
                  <tr key={order.id}>
                    <td data-label="Nomor" className="fig">{order.order_number}</td>
                    <td data-label="Pelanggan">
                      <div className="stack" style={{ gap: 2 }}>
                        <span>{formatCustomerName(order.customer_name, order.customer_phone)}</span>
                        {formatCustomerPhone(order.customer_phone) ? (
                          <span className="label fig">{formatCustomerPhone(order.customer_phone)}</span>
                        ) : null}
                      </div>
                    </td>
                    <td data-label="Isi" className="label" style={{ maxWidth: "30ch" }}>
                      {order.items
                        .map(item => `${item.product_name} x${item.quantity}`)
                        .join(", ") || "-"}
                    </td>
                    <td data-label="Total" className="table__num">{rupiah(order.total_amount)}</td>
                    <td data-label="Status">
                      <span className="tag">{ORDER_STATUS_LABEL[order.status] ?? order.status}</span>
                    </td>
                    <td data-label="Bayar">
                      <span
                        className="tag"
                        data-tone={
                          order.payment_status === "verified"
                            ? "live"
                            : order.payment_status === "reported"
                              ? "notice"
                              : order.payment_status === "rejected"
                                ? "danger"
                                : undefined
                        }
                      >
                        {PAYMENT_STATUS_LABEL[order.payment_status] ?? order.payment_status}
                      </span>
                    </td>
                    <td data-label="Waktu" className="label">{waktu(order.created_at)}</td>
                    <td>
                      <Link
                        className="btn"
                        data-size="sm"
                        data-variant="quiet"
                        href={`/dashboard/${businessId}/pesanan/${order.id}`}
                      >
                        Buka
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}