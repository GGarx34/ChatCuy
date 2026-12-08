import Link from "next/link";
import { requireBusiness, getBilling, canWrite } from "@/lib/guard-bridge";
import { api } from "@/lib/api";
import { createProductAction } from "@/app/dashboard-actions";
import { ActionForm } from "@/components/action-form";
import { rupiah, waktu } from "@/lib/format";
import { Package, Plus } from "@/components/icons";
import type { Product } from "@/lib/types";

export const metadata = { title: "Produk" };

export default async function ProdukPage({
  params
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const business = await requireBusiness(businessId);
  const billing = await getBilling(businessId);
  const writable = canWrite(billing);

  const result = await api<{ products: Product[]; total: number }>({
    path: `/businesses/${businessId}/products`
  });
  const products = result.ok ? result.data.products : [];
  const limit = billing?.product_limit ?? null;

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Produk</h1>
          <p className="label">
            {products.length} produk tercatat
            {limit ? `, batas paket ${limit}` : ""}.
          </p>
        </div>
        {writable && (
          <Link className="btn" data-variant="primary" data-size="sm" href="#tambah-produk">
            <Plus size={18} /> Tambah produk
          </Link>
        )}
      </header>

      {!writable ? (
        <div className="notice" data-tone="danger" role="alert" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <Package size={20} />
          <div>
            <strong>Langganan tidak aktif</strong>
            <p className="label" style={{ margin: "var(--space-xs) 0 0" }}>
              Produk tetap bisa dibaca dan diekspor, tetapi penambahan dan perubahan diblokir sampai pembayaran selesai.
            </p>
          </div>
        </div>
      ) : null}

      {writable ? (
        <section id="tambah-produk" className="card">
          <div className="card__head">
            <h2 style={{ fontSize: "var(--text-title)" }}>Tambah produk</h2>
            <ol className="steps" aria-label="Langkah menambah produk">
              <li>Identitas produk</li>
              <li>Harga dan stok</li>
              <li>Simpan</li>
            </ol>
          </div>
          <div className="card__body">
            <ActionForm
              action={createProductAction.bind(null, businessId)}
              submitLabel="Simpan produk"
              className="form-grid"
            >
              <div className="form-group">
                <div className="field">
                  <label htmlFor="sku">SKU</label>
                  <input className="input fig" id="sku" name="sku" required maxLength={100} />
                  <p className="hint">Kode unik di dalam bisnis kamu, contoh: KSS-001.</p>
                </div>
                <div className="field">
                  <label htmlFor="name">Nama produk</label>
                  <input className="input" id="name" name="name" required maxLength={200} />
                </div>
              </div>

              <div className="form-group">
                <div className="field">
                  <label htmlFor="price">Harga</label>
                  <input
                    className="input fig"
                    id="price"
                    name="price"
                    inputMode="numeric"
                    pattern="[0-9]+"
                    title="Isi angka saja, contoh 25000"
                    required
                    placeholder="25000"
                  />
                  <p className="hint">Rupiah penuh tanpa titik, contoh 25000.</p>
                </div>
                <div className="field">
                  <label htmlFor="stock">Stok awal</label>
                  <input
                    className="input fig"
                    id="stock"
                    name="stock"
                    inputMode="numeric"
                    pattern="[0-9]+"
                    title="Isi angka saja, contoh 12"
                    defaultValue="0"
                  />
                  <p className="hint">Bisa diubah kapan saja dari halaman Stok.</p>
                </div>
              </div>

              <div className="form-group">
                <div className="field">
                  <label htmlFor="description">Deskripsi (opsional)</label>
                  <textarea className="textarea" id="description" name="description" rows={2} />
                  <p className="hint">Muncul di chat saat admin mengirim katalog.</p>
                </div>
              </div>
            </ActionForm>
          </div>
        </section>
      ) : null}

      <section className="stack" style={{ gap: "var(--space-lg)" }}>
        <h2 style={{ fontSize: "var(--text-title)" }}>Daftar produk</h2>

        {!result.ok ? (
          <div className="notice" data-tone="danger" role="alert" style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
            <strong>Gagal memuat produk:</strong> {result.message}
          </div>
        ) : products.length === 0 ? (
          <div className="card card--flat stack" style={{ gap: "var(--space-md)", textAlign: "center", padding: "var(--space-3xl) var(--space-xl)" }}>
            <span className="stat-card__icon" style={{ color: "var(--color-muted)", margin: "0 auto" }}>
              <Package size={48} />
            </span>
            <div className="stack" style={{ gap: "var(--space-xs)" }}>
              <strong style={{ fontSize: "var(--text-lg)" }}>Katalog masih kosong</strong>
              <p className="label" style={{ maxWidth: "46ch" }}>
                Mulai dari form Tambah produk di atas: isi SKU dan nama, lalu harga dan stok.
                Setelah tersimpan, produk langsung bisa dipakai admin saat mencatat pesanan.
              </p>
            </div>
            {limit ? (
              <span className="tag" data-tone="accent" style={{ margin: "0 auto" }}>
                Batas paketmu: {limit} produk
              </span>
            ) : null}
          </div>
        ) : (
          <div className="card card--flat table-wrap">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th scope="col">SKU</th>
                  <th scope="col">Nama</th>
                  <th scope="col" className="table__num">Harga</th>
                  <th scope="col" className="table__num">Stok</th>
                  <th scope="col">Status</th>
                  <th scope="col">Diubah</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {products.map(product => (
                  <tr key={product.id}>
                    <td data-label="SKU" className="fig">{product.sku}</td>
                    <td data-label="Nama">
                      <div className="stack" style={{ gap: 2 }}>
                        <span>{product.name}</span>
                        {product.description ? (
                          <span className="label" style={{ maxWidth: "52ch" }}>
                            {product.description}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td data-label="Harga" className="table__num">{rupiah(product.price)}</td>
                    <td data-label="Stok" className="table__num">
                      <span
                        className="tag"
                        data-tone={product.stock === 0 ? "danger" : product.stock <= 5 ? "notice" : undefined}
                      >
                        {product.stock}
                      </span>
                    </td>
                    <td data-label="Status">
                      <span className="tag" data-tone={product.is_active ? "live" : undefined}>
                        {product.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td data-label="Diubah" className="label">{waktu(product.updated_at)}</td>
                    <td>
                      <Link
                        className="btn"
                        data-size="sm"
                        href={`/dashboard/${businessId}/produk/${product.id}`}
                      >
                        Kelola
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