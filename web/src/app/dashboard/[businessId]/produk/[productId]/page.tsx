import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBusiness, getBilling, canWrite } from "@/lib/guard-bridge";
import { api } from "@/lib/api";
import { adjustStockAction, updateProductAction } from "@/app/dashboard-actions";
import { ActionForm } from "@/components/action-form";
import { VariantManager } from "@/components/variant-manager";
import { rupiah, waktu } from "@/lib/format";
import { Package, AlertTriangle, ArrowLeft } from "@/components/icons";
import type { Product, ProductVariant, StockMovement } from "@/lib/types";

export const metadata = { title: "Ubah produk" };

export default async function ProdukDetailPage({
  params
}: {
  params: Promise<{ businessId: string; productId: string }>;
}) {
  const { businessId, productId } = await params;
  await requireBusiness(businessId);
  const billing = await getBilling(businessId);
  const writable = canWrite(billing);

  const [productsResult, variantsResult, historyResult] = await Promise.all([
    api<{ products: Product[] }>({ path: `/businesses/${businessId}/products` }),
    api<{ variants: ProductVariant[] }>({ path: `/businesses/${businessId}/products/${productId}/variants` }),
    api<{ movements: StockMovement[] }>({ path: `/businesses/${businessId}/products/${productId}/stock/history` })
  ]);

  const product = productsResult.ok
    ? productsResult.data.products.find(item => item.id === productId)
    : undefined;

  if (!product) notFound();

  const variants = variantsResult.ok ? variantsResult.data.variants : [];
  const movements = historyResult.ok ? historyResult.data.movements : [];
  const hasVariants = variants.length > 0;

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <Link className="label" href={`/dashboard/${businessId}/produk`} style={{ textDecoration: "underline" }}>
            <ArrowLeft size={16} /> Kembali ke daftar produk
          </Link>
          <h1 style={{ fontSize: "var(--text-section)" }}>{product.name}</h1>
          <p className="label fig">
            {product.sku}
            {hasVariants
              ? ` · ${variants.length} varian`
              : ` · stok ${product.stock} · ${rupiah(product.price)}`}
          </p>
        </div>
      </header>

      {!writable ? (
        <div className="notice" data-tone="danger" role="alert" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <AlertTriangle size={20} />
          <div>
            <strong>Langganan tidak aktif</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              Perubahan produk dan stok diblokir sampai pembayaran selesai.
            </p>
          </div>
        </div>
      ) : null}

      <div className="card-grid" style={{ alignItems: "start" }}>
        <div className="stack" style={{ gap: "var(--space-lg)" }}>
          <section className="card">
            <div className="card__head">
              <h2 style={{ fontSize: "var(--text-title)" }}>Detail produk</h2>
            </div>
            <div className="card__body">
              <ActionForm
                action={updateProductAction.bind(null, businessId, productId)}
                submitLabel="Simpan perubahan"
                className="stack"
              >
                <div className="field">
                  <label htmlFor="sku-readonly">SKU</label>
                  <input className="input fig" id="sku-readonly" value={product.sku} disabled readOnly />
                  <p className="hint">SKU tidak diubah dari sini agar riwayat pesanan tetap utuh.</p>
                </div>
                <div className="field">
                  <label htmlFor="name">Nama produk</label>
                  <input
                    className="input"
                    id="name"
                    name="name"
                    defaultValue={product.name}
                    required
                    maxLength={200}
                    disabled={!writable}
                  />
                </div>
                <div className="field">
                  <label htmlFor="price">Harga dasar</label>
                  <input
                    className="input fig"
                    id="price"
                    name="price"
                    defaultValue={product.price ?? ""}
                    inputMode="numeric"
                    required
                    disabled={!writable}
                  />
                  <p className="hint">
                    {hasVariants
                      ? "Harga dasar digunakan jika tidak ada varian yang dipilih."
                      : "Harga ini dipakai jika produk tidak punya varian."}
                  </p>
                </div>
                <div className="field">
                  <label htmlFor="description">Deskripsi</label>
                  <textarea
                    className="textarea"
                    id="description"
                    name="description"
                    defaultValue={product.description ?? ""}
                    rows={3}
                    disabled={!writable}
                  />
                </div>
                <label className="row" style={{ gap: "var(--space-sm)" }}>
                  <input
                    type="checkbox"
                    name="is_active"
                    defaultChecked={product.is_active}
                    disabled={!writable}
                  />
                  <span>Produk aktif dan bisa dipesan</span>
                </label>
              </ActionForm>
            </div>
          </section>

          {/* Varian produk */}
          <section className="card">
            <div className="card__head">
              <h2 style={{ fontSize: "var(--text-title)" }}>Varian produk</h2>
              <span className="label">Ukuran, kapasitas, atau tipe dengan harga berbeda</span>
            </div>
            <div className="card__body">
              <VariantManager
                businessId={businessId}
                productId={productId}
                variants={variants}
                disabled={!writable}
              />
            </div>
          </section>
        </div>

        <div className="stack" style={{ gap: "var(--space-lg)" }}>
          {!hasVariants ? (
            <section className="card">
              <div className="card__head">
                <h2 style={{ fontSize: "var(--text-title)" }}>Sesuaikan stok</h2>
                <span className="fig">Sekarang {product.stock}</span>
              </div>
              <div className="card__body">
                <ActionForm
                  action={adjustStockAction.bind(null, businessId, productId)}
                  submitLabel="Catat perubahan stok"
                  variant="default"
                >
                  <div className="field">
                    <label htmlFor="quantity_change">Perubahan jumlah</label>
                    <input
                      className="input fig"
                      id="quantity_change"
                      name="quantity_change"
                      inputMode="numeric"
                      placeholder="-3 atau 12"
                      required
                      disabled={!writable}
                    />
                    <p className="hint">Gunakan angka negatif untuk stok keluar.</p>
                  </div>
                  <div className="field">
                    <label htmlFor="reason">Alasan</label>
                    <input
                      className="input"
                      id="reason"
                      name="reason"
                      placeholder="Barang datang, rusak, koreksi hitung"
                      required
                      minLength={2}
                      maxLength={500}
                      disabled={!writable}
                    />
                  </div>
                </ActionForm>
              </div>
            </section>
          ) : (
            <div className="notice" data-tone="notice" role="note" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
              <Package size={20} />
              <div>
                Stok dikelola per varian. Ubah stok tiap varian langsung di tabel di atas.
              </div>
            </div>
          )}

          <section className="card card--flat">
            <div className="card__head">
              <h2 style={{ fontSize: "var(--text-title)" }}>Riwayat stok</h2>
              <span className="label">100 perubahan terakhir</span>
            </div>
            <div className="card__body">
              {movements.length === 0 ? (
                <div className="stack" style={{ gap: "var(--space-md)", textAlign: "center", padding: "var(--space-xl) 0" }}>
                  <span className="stat-card__icon" style={{ color: "var(--color-muted)", margin: "0 auto" }}>
                    <Package size={32} />
                  </span>
                  <p className="label">Belum ada perubahan stok tercatat.</p>
                </div>
              ) : (
                <ol className="stack" style={{ gap: "var(--space-md)", listStyle: "none", padding: 0, margin: 0 }}>
                  {movements.map(movement => (
                    <li key={movement.id} className="stack" style={{ gap: 2 }}>
                      <div className="spread">
                        <span className="fig">
                          {movement.quantity_change > 0 ? "+" : ""}
                          {movement.quantity_change} → {movement.new_stock}
                        </span>
                        <span className="label">{waktu(movement.created_at)}</span>
                      </div>
                      <span className="label">{movement.reason}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}