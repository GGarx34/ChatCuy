import { requireBusiness, listNotifications } from "@/lib/guard-bridge";
import { markNotificationReadAction, markAllNotificationsReadAction } from "@/app/dashboard-actions";
import { PlainForm } from "@/components/action-form";
import { waktu } from "@/lib/format";
import { Bell } from "@/components/icons";

export const metadata = { title: "Notifikasi" };

export default async function NotifikasiPage({
  params
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  await requireBusiness(businessId);
  const notifications = await listNotifications(businessId);
  const unread = notifications.filter(item => !item.read_at).length;

  return (
    <div className="stack" style={{ gap: "var(--space-2xl)" }}>
      <header className="page-head">
        <div className="stack" style={{ gap: "var(--space-xs)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Notifikasi</h1>
          <p className="label">
            {notifications.length} pemberitahuan, {unread} belum dibaca.
          </p>
        </div>
        {unread > 0 ? (
          <PlainForm
            action={markAllNotificationsReadAction.bind(null, businessId)}
            submitLabel="Tandai semua dibaca"
          />
        ) : null}
      </header>

      {notifications.length === 0 ? (
        <div className="card card--flat stack" style={{ gap: "var(--space-md)", textAlign: "center", padding: "var(--space-3xl) var(--space-xl)" }}>
          <span className="stat-card__icon" style={{ color: "var(--color-muted)", margin: "0 auto" }}>
            <Bell size={24} />
          </span>
          <div className="stack" style={{ gap: "var(--space-xs)" }}>
            <strong style={{ fontSize: "var(--text-lg)" }}>Belum ada notifikasi untuk bisnis ini</strong>
            <p className="label">Notifikasi tagihan, pembayaran, dan aktivitas sistem muncul di sini.</p>
          </div>
        </div>
      ) : (
        <ul className="stack" style={{ gap: "var(--space-md)", listStyle: "none", padding: 0, margin: 0 }}>
          {notifications.map(item => (
            <li
              key={item.id}
              className="card card--flat"
              style={{ borderLeft: item.read_at ? undefined : "3px solid var(--color-accent)" }}
            >
              <div className="card__body stack" style={{ gap: "var(--space-sm)" }}>
                <div className="spread">
                  <strong style={{ color: item.read_at ? "var(--color-ink-2)" : "var(--color-ink)" }}>
                    {item.title}
                  </strong>
                  <div className="row">
                    <span className="tag">{item.type}</span>
                    <span className="label">{waktu(item.created_at)}</span>
                  </div>
                </div>
                <p style={{ color: "var(--color-ink-2)", maxWidth: "72ch" }}>{item.body}</p>
                {item.read_at ? (
                  <span className="label">Dibaca {waktu(item.read_at)}</span>
                ) : (
                  <div>
                    <PlainForm
                      action={markNotificationReadAction.bind(null, businessId, item.id)}
                      submitLabel="Tandai dibaca"
                    />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
