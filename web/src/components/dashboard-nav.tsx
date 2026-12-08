"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Chart,
  CreditCard,
  Inbox,
  Message,
  Package,
  QrCode,
  ShoppingBag,
  Users,
  Wallet
} from "@/components/icons";

export type NavIcon =
  | "chart"
  | "message"
  | "package"
  | "inbox"
  | "bag"
  | "wallet"
  | "card"
  | "bell"
  | "users"
  | "qr";

export type NavItem = { href: string; label: string; icon?: NavIcon; group?: string };

const ICONS: Record<NavIcon, typeof Chart> = {
  chart: Chart,
  message: Message,
  package: Package,
  inbox: Inbox,
  bag: ShoppingBag,
  wallet: Wallet,
  card: CreditCard,
  bell: Bell,
  users: Users,
  qr: QrCode
};

export function DashboardNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  const isCurrent = (href: string) => {
    const clean = href.split("?")[0];
    if (pathname === clean) return true;
    // Beranda bisnis (/dashboard/<id>) hanya aktif di halamannya sendiri,
    // bukan di setiap subhalaman.
    if (/^\/dashboard\/[^/]+$/.test(clean)) return false;
    return pathname.startsWith(`${clean}/`);
  };

  return (
    <nav aria-label="Navigasi bisnis" className="stack" style={{ gap: "var(--space-xs)" }}>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 2 }}>
        {items.map((item, index) => {
          const active = isCurrent(item.href);
          const Icon = item.icon ? ICONS[item.icon] : null;
          const showGroup = item.group && item.group !== items[index - 1]?.group;
          return (
            <li key={item.href}>
              {showGroup ? <span className="nav__group">{item.group}</span> : null}
              <Link
                href={item.href}
                className="nav-link"
                aria-current={active ? "page" : undefined}
                data-active={active || undefined}
              >
                {Icon ? <Icon size={17} /> : null}
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
