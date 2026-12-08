"use client";

import { useEffect, useState } from "react";

type Theme = "light" | "dark";

/**
 * Pengalih tema. Pilihan awal: ikut sistem. Setelah user memilih,
 * pilihan disimpan di localStorage dan cookie supaya server ikut tahu.
 *
 * Skrip kecil di <head> (ThemeScript) sudah memasang atribut sebelum
 * halaman digambar, jadi tidak ada kedipan.
 */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const current = document.documentElement.dataset.theme;
    if (current === "light" || current === "dark") {
      setTheme(current);
      return;
    }
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    setTheme(prefersDark ? "dark" : "light");
  }, []);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem("chatcuy-theme", next);
    } catch {
      // localStorage bisa diblokir; cookie masih tersimpan.
    }
    document.cookie = `chatcuy_theme=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  const label =
    theme === null
      ? "Ubah tema tampilan"
      : theme === "dark"
        ? "Ganti ke tema terang"
        : "Ganti ke tema gelap";

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      aria-label={label}
      title={label}
    >
      <svg
        className="icon-sun"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4.2" />
        <path d="M12 2.2v2.4M12 19.4v2.4M2.2 12h2.4M19.4 12h2.4M5.1 5.1l1.7 1.7M17.2 17.2l1.7 1.7M18.9 5.1l-1.7 1.7M6.8 17.2l-1.7 1.7" />
      </svg>
      <svg
        className="icon-moon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20.5 14.3A8.6 8.6 0 0 1 9.7 3.5a8.5 8.5 0 1 0 10.8 10.8Z" />
      </svg>
      {compact ? null : <span className="sr-only">Tema</span>}
    </button>
  );
}

/**
 * Skrip sinkron di <head>. Membaca cookie/localStorage/sistem dan menetapkan
 * data-theme sebelum cat pertama, mencegah kedipan tema terang.
 */
export const themeScript = `(function(){try{var s=localStorage.getItem("chatcuy-theme");if(s!=="light"&&s!=="dark"){var m=document.cookie.match(/(?:^|; )chatcuy_theme=(light|dark)/);s=m?m[1]:(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");}document.documentElement.dataset.theme=s;}catch(e){document.documentElement.dataset.theme="light";}})();`;
