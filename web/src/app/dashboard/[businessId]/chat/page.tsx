import Link from "next/link";
import type { Metadata } from "next";
import { requireBusiness } from "@/lib/guard-bridge";
import { listConversations, getConversation } from "@/lib/session";
import { api } from "@/lib/api";
import type { Order } from "@/lib/types";
import {
  formatCustomerName,
  formatCustomerPhone,
  PAYMENT_STATUS_LABEL,
  rupiah,
  waktu
} from "@/lib/format";
import { Message, Search, ShoppingBag } from "@/components/icons";
import { ChatThreadView } from "@/components/chat-thread-view";

export const metadata: Metadata = { title: "Inbox WhatsApp" };

const STATUS_LABEL: Record<string, string> = {
  open: "Terbuka",
  waiting_admin: "Menunggu admin",
  closed: "Selesai"
};

export default async function ChatPage({
  params,
  searchParams
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ id?: string; search?: string; status?: string }>;
}) {
  const { businessId } = await params;
  const query = await searchParams;
  await requireBusiness(businessId);

  const [conversations, ordersRes] = await Promise.all([
    listConversations(businessId, {
      status: query.status,
      search: query.search
    }),
    api<{ orders: Order[] }>({ path: `/businesses/${businessId}/orders` })
  ]);

  const activeId = query.id ?? conversations[0]?.id ?? null;
  const detail = activeId ? await getConversation(businessId, activeId) : null;
  const allOrders = ordersRes.ok ? ordersRes.data.orders : [];

  // Pesanan milik pelanggan pada percakapan aktif (untuk panel kanan 3-kolom)
  const activePhone = detail?.conversation?.customer_phone ?? null;
  const activeCustomerName = detail
    ? formatCustomerName(detail.conversation.customer_name, detail.conversation.customer_phone)
    : null;
  const activeSafePhone = detail ? formatCustomerPhone(detail.conversation.customer_phone) : null;

  const customerOrders = activePhone
    ? allOrders.filter(o => o.customer_phone === activePhone).slice(0, 6)
    : [];

  const base = `/dashboard/${businessId}/chat`;

  return (
    <div className="stack" style={{ gap: "var(--space-lg)" }}>
      <header className="page-head" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <div className="stack" style={{ gap: 2 }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Inbox WhatsApp</h1>
          <p className="label">
            {conversations.length} percakapan · Tata letak 3 kolom (Daftar · Chat · Info Pelanggan &amp; Pesanan).
          </p>
        </div>
        <div className="action-row">
          <form
            className="bar-form"
            method="get"
            action={base}
            style={{ display: "flex", gap: "var(--space-sm)", flexWrap: "wrap", alignItems: "center" }}
          >
            <div style={{ position: "relative", minWidth: 200 }}>
              <span
                style={{
                  position: "absolute",
                  left: "var(--space-md)",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--color-muted)",
                  pointerEvents: "none"
                }}
              >
                <Search size={16} />
              </span>
              <input
                className="input"
                name="search"
                defaultValue={query.search ?? ""}
                placeholder="Cari nama atau nomor"
                aria-label="Cari percakapan"
                style={{ paddingLeft: "calc(var(--space-md) + 22px)" }}
              />
            </div>
            <select
              className="select"
              name="status"
              defaultValue={query.status ?? ""}
              aria-label="Filter status"
              style={{ minWidth: 140 }}
            >
              <option value="">Semua status</option>
              <option value="open">Terbuka</option>
              <option value="waiting_admin">Menunggu admin</option>
              <option value="closed">Selesai</option>
            </select>
            <button className="btn" data-size="sm" type="submit">
              Cari
            </button>
          </form>
          <Link className="btn" data-variant="outline" data-size="sm" href={`/dashboard/${businessId}/whatsapp`}>
            Nomor WhatsApp
          </Link>
        </div>
      </header>

      {conversations.length === 0 ? (
        <div
          className="card card--flat stack"
          style={{ gap: "var(--space-md)", textAlign: "center", padding: "var(--space-3xl) var(--space-xl)" }}
        >
          <span className="stat-card__icon" aria-hidden="true" style={{ margin: "0 auto" }}>
            <Message size={44} />
          </span>
          <div className="stack" style={{ gap: "var(--space-xs)", justifyItems: "center" }}>
            <h2 style={{ fontSize: "var(--text-title)" }}>Belum ada percakapan</h2>
            <p className="label" style={{ maxWidth: "56ch" }}>
              Percakapan muncul setelah nomor WhatsApp toko terhubung dan pelanggan mengirim pesan pertama.
            </p>
            <Link className="btn" data-variant="primary" href={`/dashboard/${businessId}/whatsapp`}>
              Hubungkan nomor
            </Link>
          </div>
        </div>
      ) : (
        <div className="inbox-3col">
          {/* KOLOM 1: Daftar Percakapan */}
          <div className="inbox-3col__list" role="list" aria-label="Daftar percakapan">
            {conversations.map(item => {
              const active = item.id === activeId;
              const customerName = formatCustomerName(item.customer_name, item.customer_phone);

              return (
                <Link
                  key={item.id}
                  role="listitem"
                  href={`${base}?id=${item.id}${query.search ? `&search=${encodeURIComponent(query.search)}` : ""}`}
                  className="inbox__item"
                  data-active={active || undefined}
                  aria-current={active ? "true" : undefined}
                >
                  <span className="wa-avatar" aria-hidden="true">
                    {customerName.charAt(0).toUpperCase()}
                  </span>
                  <span className="inbox__item-main">
                    <span className="inbox__item-top">
                      <strong style={{ fontSize: "var(--text-sm)" }}>{customerName}</strong>
                      <span className="label fig" style={{ fontSize: 11 }}>
                        {item.last_message_at ? waktu(item.last_message_at) : ""}
                      </span>
                    </span>
                    <span className="inbox__item-preview">
                      {item.last_direction === "outbound" ? "Kamu: " : ""}
                      {item.last_content ?? "Belum ada pesan"}
                    </span>
                    <span style={{ marginTop: 4, display: "inline-flex" }}>
                      <span
                        className="tag"
                        data-tone={
                          item.status === "waiting_admin"
                            ? "notice"
                            : item.status === "closed"
                              ? undefined
                              : "live"
                        }
                      >
                        {STATUS_LABEL[item.status] ?? item.status}
                      </span>
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>

          {/* KOLOM 2: Ruang Chat Live */}
          <div className="inbox-3col__thread">
            {!detail ? (
              <div className="inbox__empty">
                <strong>Pilih percakapan</strong>
                <span className="label">Klik salah satu percakapan di daftar kiri untuk membuka isi chat.</span>
              </div>
            ) : (
              <ChatThreadView
                businessId={businessId}
                base={base}
                conversation={detail.conversation}
                messages={detail.messages}
              />
            )}
          </div>

          {/* KOLOM 3: Panel Konteks Pelanggan & Pesanan Aktif */}
          <aside className="inbox-3col__info" aria-label="Detail pelanggan dan pesanan">
            {!detail ? (
              <p className="label">Info pelanggan dan riwayat pesanan akan tampil di sini.</p>
            ) : (
              <>
                <div className="stack" style={{ gap: "var(--space-xs)" }}>
                  <span className="nav__group" style={{ padding: 0 }}>Info Pelanggan</span>
                  <div className="row" style={{ gap: "var(--space-sm)" }}>
                    <span className="wa-avatar" aria-hidden="true">
                      {(activeCustomerName ?? "P").charAt(0).toUpperCase()}
                    </span>
                    <div className="stack" style={{ gap: 1, minWidth: 0 }}>
                      <strong style={{ fontSize: "var(--text-md)" }}>{activeCustomerName}</strong>
                      {activeSafePhone ? (
                        <span className="label fig" style={{ fontSize: "var(--text-xs)" }}>
                          {activeSafePhone}
                        </span>
                      ) : (
                        <span className="label" style={{ fontSize: "var(--text-xs)" }}>
                          Pelanggan WhatsApp
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <hr className="hairline" />

                <div className="stack" style={{ gap: "var(--space-sm)" }}>
                  <div className="spread">
                    <span className="nav__group" style={{ padding: 0 }}>
                      Pesanan ({customerOrders.length})
                    </span>
                    <Link
                      className="btn"
                      data-variant="outline"
                      data-size="sm"
                      href={`/dashboard/${businessId}/pesanan#buat-pesanan`}
                    >
                      <ShoppingBag size={14} /> Buat
                    </Link>
                  </div>

                  {customerOrders.length === 0 ? (
                    <p className="label" style={{ margin: 0, fontSize: "var(--text-xs)" }}>
                      Belum ada pesanan tercatat untuk pelanggan ini.
                    </p>
                  ) : (
                    <div className="stack" style={{ gap: "var(--space-xs)" }}>
                      {customerOrders.map(order => (
                        <Link
                          key={order.id}
                          href={`/dashboard/${businessId}/pesanan/${order.id}`}
                          className="card card--flat card--interactive"
                          style={{
                            padding: "var(--space-sm) var(--space-md)",
                            display: "grid",
                            gap: 4
                          }}
                        >
                          <div className="spread">
                            <strong className="fig" style={{ fontSize: "var(--text-xs)" }}>
                              {order.order_number}
                            </strong>
                            <span
                              className="tag"
                              data-tone={
                                order.payment_status === "verified"
                                  ? "live"
                                  : order.payment_status === "reported"
                                    ? "notice"
                                    : undefined
                              }
                            >
                              {PAYMENT_STATUS_LABEL[order.payment_status] ?? order.payment_status}
                            </span>
                          </div>
                          <div className="spread">
                            <span className="fig" style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>
                              {rupiah(order.total_amount)}
                            </span>
                            <span className="label" style={{ fontSize: 11 }}>
                              {waktu(order.created_at)}
                            </span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
