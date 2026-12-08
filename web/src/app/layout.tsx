import type { Metadata, Viewport } from "next";
import "./globals.css";
import { themeScript } from "@/components/theme-toggle";
import { ToastProvider } from "@/components/toast-provider";

/**
 * Basis URL publik web. Sumber tunggal: WEB_APP_URL (domain asli, termasuk tunnel),
 * cadangan localhost dengan WEB_PORT dari .env — tidak ada angka port yang ditulis di kode.
 */
const webBaseUrl = (() => {
  if (process.env.WEB_APP_URL) return process.env.WEB_APP_URL;
  const port = process.env.WEB_PORT ?? process.env.PORT ?? "4080";
  return `http://localhost:${port}`;
})();

export const metadata: Metadata = {
  metadataBase: new URL(webBaseUrl),
  title: {
    default: "ChatCuy — Inbox, Katalog, dan Pesanan WhatsApp untuk Toko",
    template: "%s · ChatCuy"
  },
  description:
    "Kelola chat pelanggan, stok katalog, pesanan, dan verifikasi transfer WhatsApp dalam satu inbox multi-admin.",
  applicationName: "ChatCuy",
  other: {
    "page-type": "software",
    "site-kind": "software"
  },
  icons: {
    icon: [
      { url: "/logo/logo-square.png", type: "image/png", sizes: "850x850" },
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" }
    ],
    shortcut: [{ url: "/favicon.ico" }],
    apple: [{ url: "/logo/logo-square-192.png", sizes: "192x192", type: "image/png" }]
  },
  openGraph: {
    type: "website",
    siteName: "ChatCuy",
    locale: "id_ID",
    title: "ChatCuy — kelola chat dan pesanan WhatsApp tanpa kacau",
    description:
      "Inbox WhatsApp, katalog produk, pesanan, dan verifikasi pembayaran dalam satu dashboard.",
    images: [{ url: "/logo/og-image.png", width: 1200, height: 630, alt: "ChatCuy" }]
  },
  twitter: {
    card: "summary_large_image",
    title: "ChatCuy — kelola chat dan pesanan WhatsApp tanpa kacau",
    images: ["/logo/og-image.png"]
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf9f7" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1a18" }
  ]
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" data-type="software" data-motion="" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a className="skip" href="#konten">
          Lewati ke konten utama
        </a>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
