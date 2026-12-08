"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED = ["image/png", "image/jpeg", "image/webp"];

/**
 * Unggah gambar QRIS untuk satu metode pembayaran.
 * Kirim badan biner mentah ke proxy web `/api/qris/...`, tanpa dependency.
 */
export function QrisUpload({
  businessId,
  methodId,
  hasImage,
  disabled
}: {
  businessId: string;
  methodId: string;
  hasImage: boolean;
  disabled?: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [version, setVersion] = useState(0);

  async function upload(file: File) {
    setError(null);

    if (!ALLOWED.includes(file.type)) {
      setError("Format harus PNG, JPEG, atau WebP.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Ukuran gambar maksimal 2 MB.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`/api/qris/${businessId}/${methodId}`, {
        method: "POST",
        headers: { "content-type": file.type },
        body: file
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null;
        setError(payload?.message ?? "Gagal mengunggah gambar.");
        return;
      }
      setVersion((value) => value + 1);
      router.refresh();
    } catch {
      setError("Tidak dapat menghubungi server.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/qris/${businessId}/${methodId}`, { method: "DELETE" });
      if (!response.ok) {
        setError("Gagal menghapus gambar.");
        return;
      }
      setVersion((value) => value + 1);
      router.refresh();
    } catch {
      setError("Tidak dapat menghubungi server.");
    } finally {
      setBusy(false);
    }
  }

  if (disabled) {
    return (
      <p className="label">
        Gambar QRIS hanya bisa diubah oleh owner atau admin saat langganan aktif.
      </p>
    );
  }

  return (
    <div className="stack" style={{ gap: "var(--space-md)" }}>
      {hasImage ? (
        <div className="row" style={{ alignItems: "flex-start", gap: "var(--space-lg)" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={version}
            src={`/api/qris/${businessId}/${methodId}?v=${version}`}
            alt="Gambar QRIS bisnis"
            className="qris-preview"
            width={260}
            height={260}
          />
          <div className="stack" style={{ gap: "var(--space-sm)" }}>
            <p className="label">
              Pelanggan menerima gambar QRIS ini otomatis di ruang chat WhatsApp saat membuat pesanan.
            </p>
            <div className="row">
              <button
                type="button"
                className="btn"
                data-size="sm"
                onClick={() => inputRef.current?.click()}
                disabled={busy}
              >
                Ganti gambar
              </button>
              <button
                type="button"
                className="btn"
                data-variant="destructive"
                data-size="sm"
                onClick={remove}
                disabled={busy}
              >
                Hapus gambar
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="dropzone"
          data-over={over || undefined}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setOver(false);
            const file = event.dataTransfer.files?.[0];
            if (file) void upload(file);
          }}
          disabled={busy}
          style={{ cursor: busy ? "progress" : "pointer" }}
        >
          <strong style={{ fontSize: "var(--text-md)" }}>
            {busy ? "Mengunggah..." : "Letakkan gambar QRIS di sini"}
          </strong>
          <span className="label">atau klik untuk memilih berkas. PNG, JPEG, atau WebP, maksimal 2 MB.</span>
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={ALLOWED.join(",")}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }}
      />

      {error ? (
        <p className="notice" data-tone="danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
