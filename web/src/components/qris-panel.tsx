"use client";

import QRCode from "react-qr-code";

/* QRIS render di klien karena hanya muncul setelah invoice dibuat.
   QR string dari Midtrans, bukan gambar yang diunduh server. */
export function QrisPanel({ qrString, paymentUrl }: { qrString: string; paymentUrl: string | null }) {
  return (
    <div className="stack" style={{ gap: "var(--space-md)", justifyItems: "center" }}>
      <div
        style={{
          background: "var(--color-card)",
          padding: "var(--space-lg)",
          borderRadius: "var(--radius-card)",
          border: "1px solid var(--color-rule)"
        }}
      >
        <QRCode value={qrString} size={220} bgColor="var(--color-card)" fgColor="var(--color-ink)" />
      </div>
      <p className="label" style={{ textAlign: "center", maxWidth: "40ch" }}>
        Pindai dengan aplikasi bank atau e-wallet. Invoice kedaluwarsa dalam 24 jam.
      </p>
      {paymentUrl ? (
        <a className="btn" data-variant="primary" href={paymentUrl} target="_blank" rel="noreferrer">
          Buka halaman pembayaran
        </a>
      ) : null}
    </div>
  );
}
