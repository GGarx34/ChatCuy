"use client";

import { useActionState, useState } from "react";
import { createOrderAction, type ActionState } from "@/app/dashboard-actions";
import { FormButton } from "@/components/form-button";
import { rupiah } from "@/lib/format";
import type { PaymentMethod, Product, ProductVariant } from "@/lib/types";

const initial: ActionState = { error: null, notice: null };

/* Tiap baris pesanan: produk + varian opsional + jumlah.
   Varian diambil realtime dari API saat produk dipilih. */

interface OrderRow {
  id: number;
  productId: string;
  variantId: string;
  variants: ProductVariant[];
  loadingVariants: boolean;
}

export function CreateOrderForm({
  businessId,
  products,
  methods
}: {
  businessId: string;
  products: Product[];
  methods: PaymentMethod[];
}) {
  const action = createOrderAction.bind(null, businessId);
  const [state, formAction] = useActionState(action, initial);
  const [rows, setRows] = useState<OrderRow[]>([{ id: 0, productId: "", variantId: "", variants: [], loadingVariants: false }]);

  const aktif = methods.filter(m => m.is_active);
  const produkAktif = products.filter(p => p.is_active);

  async function onProductChange(rowId: number, productId: string) {
    setRows(prev => prev.map(r => r.id === rowId
      ? { ...r, productId, variantId: "", variants: [], loadingVariants: !!productId }
      : r
    ));
    if (!productId) return;

    try {
      const res = await fetch(
        `/api/variants/${businessId}/${productId}`,
        { credentials: "include" }
      );
      const json = await res.json();
      const variants: ProductVariant[] = json.variants ?? [];
      setRows(prev => prev.map(r => r.id === rowId
        ? { ...r, variants: variants.filter(v => v.is_active), loadingVariants: false }
        : r
      ));
    } catch {
      setRows(prev => prev.map(r => r.id === rowId ? { ...r, loadingVariants: false } : r));
    }
  }

  function addRow() {
    setRows(prev => [...prev, { id: Math.max(...prev.map(r => r.id)) + 1, productId: "", variantId: "", variants: [], loadingVariants: false }]);
  }

  function removeRow(id: number) {
    setRows(prev => prev.filter(r => r.id !== id));
  }

  // Hitung preview harga untuk baris yang sudah pilih produk/varian
  function getPreviewPrice(row: OrderRow): number | null {
    if (!row.productId) return null;
    if (row.variants.length > 0 && row.variantId) {
      return row.variants.find(v => v.id === row.variantId)?.price ?? null;
    }
    if (row.variants.length === 0) {
      return products.find(p => p.id === row.productId)?.price ?? null;
    }
    return null;
  }

  return (
    <form action={formAction} className="stack" style={{ gap: "var(--space-lg)" }} noValidate>
      {state.error ? (
        <p className="notice" data-tone="danger" role="alert">{state.error}</p>
      ) : null}
      {state.notice ? (() => {
        const m = state.notice.match(/Kode:\s*(\S+)/);
        const kode = m?.[1];
        return (
          <div className="notice" data-tone="live" role="status">
            <div className="spread">
              <span>✓ {kode ? "Pesanan berhasil dibuat" : state.notice}</span>
              {kode ? (
                <strong className="fig" style={{ fontSize: "var(--text-lg)", letterSpacing: "0.06em" }}>
                  {kode}
                </strong>
              ) : null}
            </div>
            {kode ? (
              <p className="label" style={{ marginTop: "var(--space-xs)" }}>
                Bagikan kode ini ke pelanggan untuk konfirmasi pembayaran.
              </p>
            ) : null}
          </div>
        );
      })() : null}

      {/* Info pelanggan */}
      <div className="form-grid">
        <div className="field">
          <label htmlFor="customer_phone">Nomor WhatsApp pelanggan</label>
          <input
            className="input fig"
            id="customer_phone"
            name="customer_phone"
            inputMode="tel"
            placeholder="+6281234567890"
            required
          />
          <p className="hint">Boleh diawali 08 atau +62.</p>
        </div>
        <div className="field">
          <label htmlFor="customer_name">Nama pelanggan</label>
          <input className="input" id="customer_name" name="customer_name" maxLength={160} />
        </div>
      </div>

      {/* Baris produk */}
      <fieldset className="stack" style={{ gap: "var(--space-md)", border: 0, padding: 0, margin: 0 }}>
        <legend className="label" style={{ fontWeight: 600 }}>Baris pesanan</legend>

        {rows.map((row, index) => {
          const preview = getPreviewPrice(row);
          const needVariant = row.variants.length > 0 && !row.variantId;
          return (
            <div
              key={row.id}
              className="card"
              style={{ background: "var(--color-rail)", padding: "var(--space-md)", gap: "var(--space-sm)", display: "flex", flexDirection: "column" }}
            >
              {/* Header baris */}
              <div className="spread" style={{ marginBottom: "var(--space-xs)" }}>
                <span className="label" style={{ fontWeight: 600 }}>Baris {index + 1}</span>
                {rows.length > 1 ? (
                  <button
                    type="button"
                    className="btn"
                    data-variant="quiet"
                    data-size="sm"
                    onClick={() => removeRow(row.id)}
                  >
                    Hapus
                  </button>
                ) : null}
              </div>

              <div className="row" style={{ gap: "var(--space-sm)", flexWrap: "wrap", alignItems: "flex-start" }}>
                {/* Produk */}
                <div className="field" style={{ flex: "2 1 220px" }}>
                  <label htmlFor={`product_id_${row.id}`}>Produk</label>
                  <select
                    className="select"
                    id={`product_id_${row.id}`}
                    name="product_id"
                    value={row.productId}
                    onChange={e => onProductChange(row.id, e.target.value)}
                    required
                  >
                    <option value="">Pilih produk…</option>
                    {produkAktif.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Varian — tampil jika produk punya varian */}
                {row.productId && (row.loadingVariants || row.variants.length > 0) ? (
                  <div className="field" style={{ flex: "2 1 180px" }}>
                    <label htmlFor={`variant_id_${row.id}`}>Varian / Ukuran</label>
                    {row.loadingVariants ? (
                      <select className="select" disabled><option>Memuat…</option></select>
                    ) : (
                      <select
                        className="select"
                        id={`variant_id_${row.id}`}
                        name="variant_id"
                        value={row.variantId}
                        onChange={e => setRows(prev => prev.map(r => r.id === row.id ? { ...r, variantId: e.target.value } : r))}
                        required={row.variants.length > 0}
                        aria-invalid={needVariant ? "true" : undefined}
                      >
                        <option value="">Pilih varian…</option>
                        {row.variants.map(v => (
                          <option key={v.id} value={v.id}>
                            {v.label} — {rupiah(v.price)}{v.stock <= 0 ? " (habis)" : ""}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                ) : row.productId ? (
                  /* Produk tanpa varian — hidden input kosong agar getAll("variant_id") tetap sinkron jumlahnya */
                  <input type="hidden" name="variant_id" value="" />
                ) : null}

                {/* Jumlah */}
                <div className="field" style={{ flex: "0 1 100px" }}>
                  <label htmlFor={`qty_${row.id}`}>Jumlah</label>
                  <input
                    className="input fig"
                    id={`qty_${row.id}`}
                    name="quantity"
                    inputMode="numeric"
                    defaultValue="1"
                    min={1}
                    required
                  />
                </div>
              </div>

              {/* Preview harga */}
              {preview !== null ? (
                <div className="row" style={{ gap: "var(--space-xs)" }}>
                  <span className="label">Harga satuan:</span>
                  <span className="fig" style={{ color: "var(--color-accent)" }}>{rupiah(preview)}</span>
                </div>
              ) : needVariant ? (
                <p className="label" style={{ color: "var(--color-notice)" }}>⚠ Pilih varian untuk melanjutkan</p>
              ) : null}
            </div>
          );
        })}

        <div>
          <button type="button" className="btn" data-size="sm" onClick={addRow}>
            + Tambah produk lain
          </button>
        </div>
      </fieldset>

      {/* Pembayaran & catatan */}
      <div className="form-grid">
        <div className="field">
          <label htmlFor="payment_method_id">Metode pembayaran</label>
          <select className="select" id="payment_method_id" name="payment_method_id" defaultValue="">
            <option value="">Belum ditentukan</option>
            {aktif.map(m => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
          <p className="hint">
            {aktif.length === 0
              ? "Belum ada metode aktif. Tambahkan di halaman Metode bayar."
              : "Instruksi pembayaran akan tampil di detail pesanan."}
          </p>
        </div>
        <div className="field">
          <label htmlFor="notes">Catatan</label>
          <input className="input" id="notes" name="notes" maxLength={2000} />
        </div>
      </div>

      <div>
        <FormButton>Buat pesanan</FormButton>
      </div>
    </form>
  );
}
