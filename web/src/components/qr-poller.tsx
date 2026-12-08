"use client";

import { useEffect, useState } from "react";

/**
 * Menampilkan kode pindai untuk nomor yang belum terhubung.
 * Memantau status nomor; begitu terhubung halaman dimuat ulang.
 *
 * ponytail: polling 4 detik, bukan websocket. Naikkan ke SSE kalau
 * jumlah nomor yang menunggu pindai jadi banyak.
 */
export function QrPoller({
  businessId,
  accountId,
  initialStatus,
  initialQr
}: {
  businessId: string;
  accountId: string;
  initialStatus: string;
  initialQr: string | null;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [qr, setQr] = useState<string | null>(initialQr);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "connected") return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const tick = async () => {
      try {
        const response = await fetch(`/api/wa-qr/${businessId}/${accountId}`, {
          cache: "no-store"
        });
        const data = (await response.json()) as {
          account_status?: string;
          qr?: string | null;
        };
        if (!alive) return;

        if (data.account_status && data.account_status !== status) {
          setStatus(data.account_status);
        }
        if (data.qr !== undefined) setQr(data.qr);
        setError(null);

        if (data.account_status === "connected") {
          window.location.reload();
          return;
        }
      } catch {
        if (alive) setError("Gagal memperbarui kode. Mencoba lagi…");
      }
      if (alive) timer = setTimeout(tick, 4000);
    };

    timer = setTimeout(tick, 4000);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [businessId, accountId, status]);

  return (
    <div className="stack" style={{ gap: "var(--space-md)" }}>
      <div className="qr-frame">
        {qr ? (
          // Gambar datang dari server sebagai data URL PNG.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="Kode pindai WhatsApp" width={240} height={240} />
        ) : (
          <span className="label">Menyiapkan kode pindai…</span>
        )}
      </div>
      <p className="hint">
        Buka WhatsApp di ponsel toko, pilih Perangkat Tertaut, lalu pindai kode ini. Kode
        diperbarui otomatis sampai nomor terhubung.
      </p>
      {error ? (
        <p className="notice" data-tone="danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
