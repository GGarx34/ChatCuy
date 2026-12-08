"use client";

import { useId, useState } from "react";
import { PlatformNav } from "@/components/platform-nav";

/** Laci navigasi platform untuk layar sempit. */
export function PlatformAside() {
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <div>
      <div className="app-aside__bar">
        <span className="label">Menu platform</span>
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
      <div className="app-aside__drawer" id={id} data-open={open || undefined}>
        <PlatformNav />
      </div>
    </div>
  );
}
