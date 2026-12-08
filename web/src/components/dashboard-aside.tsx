"use client";

import { useId, useState } from "react";
import { DashboardNav, type NavItem } from "@/components/dashboard-nav";

/** Laci navigasi bisnis untuk layar sempit; tetap tampil penuh di layar lebar. */
export function DashboardAside({
  items,
  footer
}: {
  items: NavItem[];
  footer?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <div className="stack" style={{ gap: "var(--space-lg)" }}>
      <div className="dashboard-aside__bar">
        <span className="label">Menu bisnis</span>
        <button
          type="button"
          className="btn"
          data-size="sm"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Tutup" : "Buka menu"}
        </button>
      </div>
      <div className="dashboard-aside__drawer" id={id} data-open={open || undefined}>
        <DashboardNav items={items} />
        {footer}
      </div>
    </div>
  );
}
