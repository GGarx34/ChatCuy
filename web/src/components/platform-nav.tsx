"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bot,
  Building,
  Chart,
  CreditCard,
  Message,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users
} from "@/components/icons";

type PlatformNavItem = {
  href: string;
  label: string;
  group: string;
  icon: typeof Chart;
};

const items: PlatformNavItem[] = [
  { href: "/platform", label: "Ringkasan", group: "Monitoring", icon: Chart },
  { href: "/platform/traffic", label: "Trafik & Chat", group: "Monitoring", icon: Message },
  { href: "/platform/whatsapp", label: "Nomor WhatsApp", group: "Monitoring", icon: QrCode },
  { href: "/platform/ai", label: "AI & Kuota Token", group: "Operasional", icon: Sparkles },
  { href: "/platform/automation", label: "Automasi", group: "Operasional", icon: Bot },
  { href: "/platform/subscriptions", label: "Langganan & Kupon", group: "Operasional", icon: CreditCard },
  { href: "/platform/system", label: "Kesehatan & Audit", group: "Sistem", icon: ShieldCheck },
  { href: "/platform/businesses", label: "Bisnis", group: "Direktori", icon: Building },
  { href: "/platform/users", label: "Pengguna", group: "Direktori", icon: Users }
];

export function PlatformNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Navigasi platform" className="stack" style={{ gap: "var(--space-xs)" }}>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 2 }}>
        {items.map((item, index) => {
          const active =
            item.href === "/platform"
              ? pathname === "/platform"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          const showGroup = item.group !== items[index - 1]?.group;
          return (
            <li key={item.href}>
              {showGroup ? <span className="nav__group">{item.group}</span> : null}
              <Link
                href={item.href}
                className="nav-link"
                aria-current={active ? "page" : undefined}
                data-active={active || undefined}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
