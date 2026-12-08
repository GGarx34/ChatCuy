import { redirect } from "next/navigation";
import Link from "next/link";
import { logoutAction } from "@/app/auth-actions";
import { getSession } from "@/lib/session";
import { PlatformNav } from "@/components/platform-nav";
import { AppShell } from "@/components/app-shell";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";

/* Kerangka dashboard platform (super admin). Hanya untuk akun dengan
   is_platform_admin = true. */

export default async function PlatformLayout({
  children
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();

  if (!session.authenticated) redirect("/masuk");
  if (!session.is_platform_admin) redirect("/dashboard");

  return (
    <AppShell
      brand={<Brand href="/platform" variant="landscape" size={24} />}
      sidebarNav={<PlatformNav />}
      sidebarFooter={
        <div className="stack" style={{ gap: 2 }}>
          <span className="tag" data-tone="live" style={{ justifySelf: "start" }}>
            Superadmin
          </span>
          <span
            className="label fig"
            style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis" }}
            title={session.email ?? ""}
          >
            {session.email}
          </span>
        </div>
      }
      topbarLeft={
        <>
          <span className="tag" data-tone="accent">
            Control Plane
          </span>
          <span className="tag hide-sm" data-tone="live">
            Platform Admin
          </span>
        </>
      }
      topbarRight={
        <>
          <Link
            className="btn"
            data-variant="secondary"
            data-size="sm"
            href="/dashboard"
            title="Buka dashboard bisnis"
          >
            Dashboard Bisnis
          </Link>
          <ThemeToggle />
          <form action={logoutAction}>
            <button className="btn" data-variant="ghost" data-size="sm" type="submit">
              Keluar
            </button>
          </form>
        </>
      }
    >
      {children}
    </AppShell>
  );
}
