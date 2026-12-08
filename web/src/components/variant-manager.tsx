"use client";

import { useActionState, useTransition } from "react";
import { rupiah } from "@/lib/format";
import type { ProductVariant } from "@/lib/types";
import {
  createVariantAction,
  deleteVariantAction,
  toggleVariantAction,
  type ActionState
} from "@/app/dashboard-actions";

const initial: ActionState = { error: null, notice: null };

interface Props {
  businessId: string;
  productId: string;
  variants: ProductVariant[];
  disabled?: boolean;
}

export function VariantManager({ businessId, productId, variants, disabled = false }: Props) {
  const addAction = createVariantAction.bind(null, businessId, productId);
  const [state, formAction] = useActionState(addAction, initial);
  const [isPending, startTransition] = useTransition();

  function handleDelete(variantId: string) {
    startTransition(() => deleteVariantAction(businessId, productId, variantId));
  }

  function handleToggle(v: ProductVariant) {
    startTransition(() => toggleVariantAction(businessId, productId, v.id, !v.is_active));
  }

  return (
    <div className="stack" style={{ gap: "var(--space-md)" }}>
      {variants.length === 0 ? (
        <p className="label">Belum ada varian. Tambahkan di bawah — jika produk ini hanya satu ukuran/harga, biarkan kosong.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Label</th>
                <th scope="col" className="table__num">Harga</th>
                <th scope="col" className="table__num">Stok</th>
                <th scope="col">Status</th>
                {!disabled ? <th scope="col" /> : null}
              </tr>
            </thead>
            <tbody>
              {variants.map(v => (
                <tr key={v.id} style={{ opacity: v.is_active ? 1 : 0.55 }}>
                  <td data-label="Label"><strong>{v.label}</strong></td>
                  <td data-label="Harga" className="table__num fig">{rupiah(v.price)}</td>
                  <td data-label="Stok" className="table__num">
                    <span className="tag" data-tone={v.stock === 0 ? "danger" : v.stock <= 3 ? "notice" : undefined}>
                      {v.stock}
                    </span>
                  </td>
                  <td data-label="Status">
                    <span className="tag" data-tone={v.is_active ? "live" : undefined}>
                      {v.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  {!disabled ? (
                    <td>
                      <div className="row" style={{ gap: "var(--space-xs)" }}>
                        <button
                          type="button"
                          className="btn"
                          data-size="sm"
                          data-variant="quiet"
                          disabled={isPending}
                          onClick={() => handleToggle(v)}
                        >
                          {v.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                        <button
                          type="button"
                          className="btn"
                          data-size="sm"
                          data-variant="danger"
                          disabled={isPending}
                          onClick={() => handleDelete(v.id)}
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!disabled ? (
        <details className="card" style={{ background: "var(--color-rail)" }} open={variants.length === 0}>
          <summary style={{
            padding: "var(--space-md) var(--space-lg)",
            fontWeight: 600,
            fontSize: "var(--text-sm)",
            cursor: "pointer",
            userSelect: "none"
          }}>
            + Tambah varian
          </summary>
          <div className="card__body stack" style={{ gap: "var(--space-sm)", borderTop: "var(--rule-hair) solid var(--color-rule)" }}>
            {state.error ? (
              <p className="notice" data-tone="danger" role="alert" style={{ fontSize: "var(--text-sm)" }}>
                {state.error}
              </p>
            ) : null}
            {state.notice ? (
              <p className="notice" data-tone="live" role="status" style={{ fontSize: "var(--text-sm)" }}>
                ✓ {state.notice}
              </p>
            ) : null}
            <form action={formAction} className="row" style={{ gap: "var(--space-sm)", flexWrap: "wrap", alignItems: "flex-end" }}>
              <div className="field" style={{ flex: "2 1 160px" }}>
                <label htmlFor="v-label">Label varian</label>
                <input
                  className="input"
                  id="v-label"
                  name="label"
                  placeholder="Contoh: 500ml, 1 Liter, XL"
                  maxLength={100}
                  required
                />
              </div>
              <div className="field" style={{ flex: "1 1 120px" }}>
                <label htmlFor="v-price">Harga (Rp)</label>
                <input
                  className="input fig"
                  id="v-price"
                  name="price"
                  inputMode="numeric"
                  placeholder="25000"
                  required
                />
              </div>
              <div className="field" style={{ flex: "0 1 90px" }}>
                <label htmlFor="v-stock">Stok</label>
                <input
                  className="input fig"
                  id="v-stock"
                  name="stock"
                  inputMode="numeric"
                  defaultValue="0"
                  min={0}
                />
              </div>
              <div style={{ paddingBottom: "2px" }}>
                <button type="submit" className="btn">Tambah</button>
              </div>
            </form>
          </div>
        </details>
      ) : null}
    </div>
  );
}
