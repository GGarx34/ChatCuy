"use client";

import { useState, type ReactNode } from "react";

type AppShellProps = {
  brand: ReactNode;
  sidebarNav: ReactNode;
  sidebarFooter?: ReactNode;
  topbarLeft?: ReactNode;
  topbarRight?: ReactNode;
  banners?: ReactNode;
  children: ReactNode;
};

/**
 * Full-Bleed Editorial App Shell (ala Linear / Stripe):
 * - Sidebar kiri penuh dari atas ke bawah (collapsible di desktop).
 * - Topbar tipis sticky 56px.
 * - Slide-over drawer + backdrop di mobile (< 960px).
 */
export function AppShell({
  brand,
  sidebarNav,
  sidebarFooter,
  topbarLeft,
  topbarRight,
  banners,
  children
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="workspace-frame" data-collapsed={collapsed || undefined}>
      {/* Desktop Sidebar */}
      <aside className="workspace-sidebar" aria-label="Sidebar navigasi">
        <div className="workspace-sidebar__head">
          <div className="workspace-sidebar__brand">{brand}</div>
          <button
            type="button"
            className="workspace-collapse-btn"
            onClick={() => setCollapsed(v => !v)}
            title={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
            aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
          >
            {collapsed ? "»" : "«"}
          </button>
        </div>

        <div className="workspace-sidebar__scroll">
          {sidebarNav}
        </div>

        {sidebarFooter ? (
          <div className="workspace-sidebar__foot">{sidebarFooter}</div>
        ) : null}
      </aside>

      {/* Mobile Drawer Backdrop + Panel */}
      {mobileOpen ? (
        <div
          className="workspace-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      ) : null}
      <aside
        className="workspace-drawer"
        data-open={mobileOpen || undefined}
        aria-label="Menu navigasi seluler"
      >
        <div className="workspace-sidebar__head">
          <div className="workspace-sidebar__brand">{brand}</div>
          <button
            type="button"
            className="btn"
            data-variant="ghost"
            data-size="sm"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu"
          >
            Tutup
          </button>
        </div>
        <div className="workspace-sidebar__scroll" onClick={() => setMobileOpen(false)}>
          {sidebarNav}
        </div>
        {sidebarFooter ? (
          <div className="workspace-sidebar__foot" onClick={() => setMobileOpen(false)}>
            {sidebarFooter}
          </div>
        ) : null}
      </aside>

      {/* Main Fluid Workspace */}
      <div className="workspace-main">
        <header className="workspace-topbar">
          <div className="workspace-topbar__left">
            <button
              type="button"
              className="workspace-mobile-trigger btn"
              data-variant="outline"
              data-size="sm"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
            >
              Menu
            </button>
            {topbarLeft}
          </div>
          <div className="workspace-topbar__right">{topbarRight}</div>
        </header>

        {banners ? <div className="workspace-banners">{banners}</div> : null}

        <main id="konten" className="workspace-content">
          {children}
        </main>
      </div>
    </div>
  );
}
