import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardNav, type NavItem } from "@/components/dashboard-nav";
import { AppShell } from "@/components/app-shell";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { logoutAction } from "@/app/auth-actions";
import { Alert } from "@/components/alert";
import { api } from "@/lib/api";
import { getBilling, getSession, listBusinesses, listNotifications } from "@/lib/session";
import { BILLING_LABEL, ROLE_LABEL, waktu } from "@/lib/format";
import type { Business } from "@/lib/types";

function navItems(business: Business, unread: number) {
  const base = `/dashboard/${business.id}`;
  const items: NavItem[] = [
    { href: base, label: "Ringkasan", icon: "chart", group: "Operasional" },
    { href: `${base}/chat`, label: "Inbox Chat", icon: "message", group: "Operasional" },
    { href: `${base}/pesanan`, label: "Pesanan", icon: "bag", group: "Operasional" },
    { href: `${base}/produk`, label: "Produk", icon: "package", group: "Katalog" },
    { href: `${base}/stok`, label: "Stok", icon: "inbox", group: "Katalog" },
    { href: `${base}/pembayaran`, label: "Metode bayar", icon: "wallet", group: "Keuangan" },
    { href: `${base}/langganan`, label: "Langganan", icon: "card", group: "Keuangan" },
    {
      href: `${base}/notifikasi`,
      label: unread > 0 ? `Notifikasi (${unread})` : "Notifikasi",
      icon: "bell",
      group: "Pengaturan"
    }
  ];

  if (business.role === "owner" || business.role === "admin") {
    items.push({ href: `${base}/staf`, label: "Staf", icon: "users", group: "Pengaturan" });
    items.push({ href: `${base}/whatsapp`, label: "Nomor WhatsApp", icon: "qr", group: "Pengaturan" });
  }

  return items;
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session.authenticated) redirect("/masuk");

  const businesses = await listBusinesses();
  if (businesses.length === 0) redirect("/onboarding");

  const business = businesses[0];
  const [billing, notifications, annRes] = await Promise.all([
    getBilling(business.id),
    listNotifications(business.id),
    api<{
      announcements: Array<{ id: string; title: string; body: string; tone: string }>;
    }>({ path: "/announcements/active" })
  ]);
  const announcements = annRes.ok ? annRes.data.announcements : [];

  const unread = notifications.filter(item => !item.read_at).length;
  const alertStatus =
    billing && ["grace", "suspended", "scheduled_for_deletion"].includes(billing.status)
      ? billing.status
      : null;

  const banners =
    announcements.length > 0 || alertStatus ? (
      <>
        {announcements.map(ann => (
          <Alert
            key={ann.id}
            tone={
              ann.tone === "danger"
                ? "danger"
                : ann.tone === "warning"
                  ? "warning"
                  : ann.tone === "live"
                    ? "success"
                    : "info"
            }
            title={ann.title}
          >
            {ann.body}
          </Alert>
        ))}

        {alertStatus ? (
          <Alert
            tone={alertStatus === "grace" ? "warning" : "danger"}
            title={alertStatus === "grace" ? "Pembayaran diperlukan" : "Layanan dinonaktifkan"}
          >
            <div className="row" style={{ justifyContent: "space-between", gap: "var(--space-md)" }}>
              <p style={{ margin: 0 }}>
                {alertStatus === "grace"
                  ? `Layanan berjalan sampai ${waktu(billing?.grace_ends_at)}. Setelah itu bot, kirim WhatsApp, dan perubahan data berhenti.`
                  : "Baca dan ekspor tetap bisa. Bot, kirim WhatsApp keluar, dan perubahan produk, stok, pesanan, serta otomasi diblokir."}
              </p>
              <Link
                className="btn"
                data-variant="primary"
                data-size="sm"
                href={`/dashboard/${business.id}/langganan`}
              >
                Bayar dan aktifkan
              </Link>
            </div>
          </Alert>
        ) : null}
      </>
    ) : null;

  return (
    <AppShell
      brand={<Brand href="/dashboard" variant="landscape" size={24} />}
      sidebarNav={<DashboardNav items={navItems(business, unread)} />}
      sidebarFooter={
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          {businesses.length > 1 ? (
            <div className="stack" style={{ gap: 2, marginBottom: "var(--space-xs)" }}>
              <span className="nav__group" style={{ paddingTop: 0 }}>Bisnis lain</span>
              {businesses.map(item => (
                <Link
                  key={item.id}
                  href={`/dashboard/${item.id}`}
                  className="nav-link"
                  data-active={item.id === business.id || undefined}
                >
                  <span>{item.name}</span>
                </Link>
              ))}
            </div>
          ) : null}
          <span className="label fig" style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis" }} title={session.email ?? ""}>
            {session.email}
          </span>
        </div>
      }
      topbarLeft={
        <>
          <span className="tag" data-tone="accent">
            {business.name}
          </span>
          <span className="tag hide-sm">{ROLE_LABEL[business.role] ?? business.role}</span>
          {billing ? (
            <span
              className="tag"
              data-tone={
                billing.status === "active"
                  ? "live"
                  : billing.status === "suspended" ||
                      billing.status === "scheduled_for_deletion"
                    ? "danger"
                    : "notice"
              }
            >
              {BILLING_LABEL[billing.status] ?? billing.status}
            </span>
          ) : null}
        </>
      }
      topbarRight={
        <>
          {session.is_platform_admin ? (
            <Link
              className="btn"
              data-variant="secondary"
              data-size="sm"
              href="/platform"
              title="Buka dashboard superadmin"
            >
              Platform
            </Link>
          ) : null}
          <ThemeToggle />
          <form action={logoutAction}>
            <button className="btn" data-variant="ghost" data-size="sm" type="submit">
              Keluar
            </button>
          </form>
        </>
      }
      banners={banners}
    >
      {children}
    </AppShell>
  );
}
