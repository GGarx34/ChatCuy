import Link from "next/link";

/**
 * Identitas visual ChatCuy dari berkas nyata di `web/public/logo/`.
 *
 * Dua varian: `landscape` (logo + tulisan) dan `square` (mark saja).
 * Ganti berkasnya di folder itu, nama tetap, jangan ubah komponen ini.
 *
 * `light` menampilkan versi untuk latar gelap; saat ini berkasnya sama,
 * tetapi komponen sudah menyediakan kait `logo-square-light.png` bila
 * desainer menyiapkan versi terang.
 */

type Variant = "landscape" | "square";

export function Brand({
  href = "/",
  variant = "landscape",
  size,
  showTagline = false
}: {
  href?: string | null;
  variant?: Variant;
  size?: number;
  showTagline?: boolean;
}) {
  const src = variant === "square" ? "/logo/logo-square.png" : "/logo/logo.png";

  const img =
    variant === "square" ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt="ChatCuy"
        width={size ?? 36}
        height={size ?? 36}
        style={{ width: size ?? 36, height: size ?? 36 }}
      />
    ) : (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt="ChatCuy"
        style={{ height: size ?? 30, width: "auto", maxWidth: "100%" }}
      />
    );

  const body = (
    <span className="brand">
      {img}
      {showTagline ? (
        <span className="brand__tagline">Layanan pelanggan WhatsApp untuk UMKM</span>
      ) : null}
    </span>
  );

  if (!href) return body;
  return (
    <Link href={href} className="brand-link" aria-label="ChatCuy, kembali ke beranda">
      {body}
    </Link>
  );
}
