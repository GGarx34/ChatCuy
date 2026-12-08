import { requireBusiness, getBilling, canWrite } from "@/lib/guard-bridge";
import { api } from "@/lib/api";
import { adjustStockAction } from "@/app/dashboard-actions";
import { ActionForm } from "@/components/action-form";
import { waktu } from "@/lib/format";
import { Package, AlertTriangle } from "@/components/icons";
import type { Product, StockMovement } from "@/lib/types";

export const metadata = { title: "Stok" };

export default async function StokPage({
  params
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  await requireBusiness(businessId);
  const billing = await getBilling(businessId);
  const writable = canWrite(billing);

  const [productsResult, movementsResult] = await Promise.all([
    api<{ products: Product[] }>({ path: `/businesses/${businessId}/products` }),
    api<{ movements: StockMovement[] }>({ path: `/businesses/${businessId}/stock/movements` })
  ]);

  const products = (productsResult.ok ? productsResult.data.products : []).filter(
    item => item.is_active
  );
  const movements = movementsResult.ok ? movementsResult.data.movements : [];
  const menipis = products.filter(item => item.stock <= 5);

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Stok</h1>
          <p className="label">
            {products.length} produk aktif, {menipis.length} perlu diisi ulang.
          </p>
        </div>
      </header>

      {!writable ? (
        <div className="notice" data-tone="danger" role="alert" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <AlertTriangle size={20} />
          <div>
            <strong>Langganan tidak aktif</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              Riwayat stok tetap terbaca, tetapi penyesuaian diblokir sampai pembayaran selesai.
            </p>
          </div>
        </div>
      ) : null}

      <section className="stack" style={{ gap: "var(--space-lg)" }}>
        <div className="section-head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Produk aktif</h2>
          <span className="label">{products.length} item</span>
        </div>

        {!productsResult.ok ? (
          <div className="notice" data-tone="danger" role="alert" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
            <strong>Gagal memuat produk:</strong> {productsResult.message}
          </div>
        ) : products.length === 0 ? (
          <div className="card card--flat stack" style={{ gap: "var(--space-md)", textAlign: "center", padding: "var(--space-3xl) var(--space-xl)" }}>
            <span className="stat-card__icon" style={{ color: "var(--color-muted)", margin: "0 auto" }}>
              <Package size={48} />
            </span>
            <div className="stack" style={{ gap: "var(--space-xs)" }}>
              <strong style={{ fontSize: "var(--text-lg)" }}>Belum ada produk aktif</strong>
              <p className="label">Tambahkan produk di halaman Produk agar muncul di sini untuk penyesuaian stok.</p>
            </div>
          </div>
        ) : (
          <div className="stack" style={{ gap: "var(--space-md)" }}>
            {products.map(product => (
              <article key={product.id} className="card card--flat">
                <div className="card__body" style={{ display: "grid", gap: "var(--space-lg)" }}>
                  <div className="spread">
                    <div className="stack" style={{ gap: 2 }}>
                      <strong>{product.name}</strong>
                      <span className="label fig">{product.sku}</span>
                    </div>
                    <span
                      className="tag"
                      data-tone={product.stock === 0 ? "danger" : product.stock <= 5 ? "notice" : "live"}
                    >
                      Stok {product.stock}
                    </span>
                  </div>

                  {writable ? (
                    <ActionForm
                      action={adjustStockAction.bind(null, businessId, product.id)}
                      submitLabel="Catat perubahan"
                      variant="default"
                      size="sm"
                      className="form-grid"
                    >
                      <div className="field">
                        <label htmlFor={`qty-${product.id}`}>Perubahan jumlah</label>
                        <input
                          className="input fig"
                          id={`qty-${product.id}`}
                          name="quantity_change"
                          inputMode="numeric"
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`reason-${product.id}`}>Alasan</label>
                        <input
                          className="input"
                          id={`reason-${product.id}`}
                          name="reason"
                          required
                          minLength={2}
                          maxLength={500}
                        />
                      </div>
                    </ActionForm>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="stack" style={{ gap: "var(--space-lg)" }}>
        <div className="section-head">
          <h2 style={{ fontSize: "var(--text-title)" }}>Riwayat seluruh bisnis</h2>
          <span className="label">{movements.length} perubahan</span>
        </div>

        {movements.length === 0 ? (
          <div className="card card--flat stack" style={{ gap: "var(--space-md)", textAlign: "center", padding: "var(--space-3xl) var(--space-xl)" }}>
            <span className="stat-card__icon" style={{ color: "var(--color-muted)", margin: "0 auto" }}>
              <Package size={48} />
            </span>
            <div className="stack" style={{ gap: "var(--space-xs)" }}>
              <strong style={{ fontSize: "var(--text-lg)" }}>Belum ada perubahan stok</strong>
              <p className="label">Riwayat akan muncul setelah pertama kali menyesuaikan stok produk.</p>
            </div>
          </div>
        ) : (
          <div className="card card--flat table-wrap">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">Waktu</th>
                  <th scope="col">Produk</th>
                  <th scope="col" className="table__num">Perubahan</th>
                  <th scope="col" className="table__num">Stok akhir</th>
                  <th scope="col">Alasan</th>
                </tr>
              </thead>
              <tbody>
                {movements.map(movement => (
                  <tr key={movement.id}>
                    <td data-label="Waktu" className="label">{waktu(movement.created_at)}</td>
                    <td data-label="Produk">
                      <div className="stack" style={{ gap: 2 }}>
                        <span>{movement.product_name ?? "-"}</span>
                        <span className="label fig">{movement.sku ?? ""}</span>
                      </div>
                    </td>
                    <td data-label="Perubahan" className="table__num">
                      {movement.quantity_change > 0 ? "+" : ""}
                      {movement.quantity_change}
                    </td>
                    <td data-label="Stok akhir" className="table__num">{movement.new_stock}</td>
                    <td data-label="Alasan">{movement.reason}</td>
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