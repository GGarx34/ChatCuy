"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";

const LINKS = [
  { href: "/#fitur", label: "Fitur" },
  { href: "/#cara-kerja", label: "Cara kerja" },
  { href: "/#harga", label: "Harga" },
  { href: "/#faq", label: "Tanya jawab" }
];

export function MarketingNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 900) setOpen(false);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return (
    <header className="marketing-nav" data-scrolled={scrolled || undefined}>
      <div className="shell marketing-nav__inner">
        <Brand href="/" variant="landscape" size={36} />

        <nav
          id="menu-marketing"
          aria-label="Navigasi utama"
          className="marketing-nav__menu"
          data-open={open || undefined}
        >
          <div className="marketing-nav__links">
            {LINKS.map(link => (
              <Link
                key={link.href}
                className="marketing-nav__link"
                href={link.href}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </Link>
            ))}
          </div>
          <div className="marketing-nav__actions">
            <Link className="btn" data-size="sm" data-variant="ghost" href="/masuk" onClick={() => setOpen(false)}>
              Masuk
            </Link>
            <Link className="btn" data-size="sm" data-variant="primary" href="/daftar" onClick={() => setOpen(false)}>
              Coba 14 hari
            </Link>
          </div>
        </nav>

        <div className="marketing-nav__side">
          <ThemeToggle />
          <button
            type="button"
            className="marketing-nav__toggle"
            aria-expanded={open}
            aria-controls="menu-marketing"
            aria-label={open ? "Tutup menu" : "Buka menu"}
            onClick={() => setOpen(value => !value)}
          >
            <span aria-hidden="true" />
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
