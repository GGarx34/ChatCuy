"use client";

import { useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatCustomerName, formatCustomerPhone, waktu } from "@/lib/format";
import { ArrowLeft } from "@/components/icons";
import { PlainForm } from "@/components/action-form";
import { deleteConversationAction } from "@/app/dashboard-actions";
import { ChatReplyBox } from "@/components/chat-reply-box";

interface MessageItem {
  id: string;
  direction: "inbound" | "outbound" | string;
  content: string | null;
  media_url?: string | null;
  message_type?: string | null;
  created_at: string;
}

interface ConversationItem {
  id: string;
  status: string;
  customer_id?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  account_phone?: string | null;
  created_at: string;
  updated_at: string;
}

const STATUS_LABEL: Record<string, string> = {
  open: "Terbuka",
  waiting_admin: "Menunggu admin",
  closed: "Selesai"
};

export function ChatThreadView({
  businessId,
  base,
  conversation,
  messages
}: {
  businessId: string;
  base: string;
  conversation: ConversationItem;
  messages: MessageItem[];
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const customerName = formatCustomerName(conversation.customer_name, conversation.customer_phone);
  const customerPhone = formatCustomerPhone(conversation.customer_phone);

  // Gulir ke bawah saat pesan baru
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  // Auto-refresh tiap 10 detik agar balasan bot muncul tanpa reload
  const refresh = useCallback(() => router.refresh(), [router]);
  useEffect(() => {
    const id = setInterval(refresh, 10000);
    return () => clearInterval(id);
  }, [refresh]);

  return (
    <>
      <div className="card__head" style={{ borderBottom: "var(--rule-hair) solid var(--color-rule)" }}>
        <div className="row" style={{ gap: "var(--space-sm)", minWidth: 0 }}>
          <Link
            className="btn only-narrow"
            data-variant="ghost"
            data-size="icon"
            href={base}
            aria-label="Kembali ke daftar percakapan"
          >
            <ArrowLeft size={18} />
          </Link>
          <span className="wa-avatar" aria-hidden="true">
            {customerName.charAt(0).toUpperCase()}
          </span>
          <div className="stack" style={{ gap: 2, minWidth: 0 }}>
            <strong style={{ fontSize: "var(--text-md)" }}>
              {customerName}
            </strong>
            <span className="label fig" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {customerPhone ?? "WhatsApp"}
              {conversation.account_phone ? ` · ke ${conversation.account_phone}` : ""}
            </span>
          </div>
        </div>

        <div className="row" style={{ gap: "var(--space-sm)" }}>
          <span className="tag" data-tone={conversation.status === "open" ? "live" : undefined}>
            {STATUS_LABEL[conversation.status] ?? conversation.status}
          </span>
          <span className="label hide-sm">{messages.length} pesan</span>
          <PlainForm
            action={deleteConversationAction.bind(null, businessId, conversation.id)}
            submitLabel="Hapus"
            variant="danger"
            confirm="Hapus percakapan ini beserta seluruh pesannya? Tindakan ini tidak bisa dibatalkan."
          />
        </div>
      </div>

      <div className="inbox__messages" ref={scrollRef}>
        {messages.length === 0 ? (
          <p className="label">Belum ada pesan di percakapan ini.</p>
        ) : (
          messages.map(message => (
            <div
              key={message.id}
              className="bubble"
              data-direction={message.direction === "outbound" ? "outbound" : "inbound"}
            >
              {message.media_url ? (
                message.message_type === "video" ? (
                  <video
                    src={message.media_url}
                    controls
                    style={{ maxWidth: "100%", maxHeight: 260, borderRadius: 6, display: "block", marginBottom: 6 }}
                  />
                ) : (
                  <img
                    src={message.media_url}
                    alt="Lampiran media"
                    style={{ maxWidth: "100%", maxHeight: 260, borderRadius: 6, display: "block", marginBottom: 6, objectFit: "contain" }}
                  />
                )
              ) : null}
              {message.content ? <div>{message.content}</div> : null}
              <span className="bubble__meta fig">
                {waktu(message.created_at)}
                {message.message_type && message.message_type !== "text"
                  ? ` · ${message.message_type}`
                  : ""}
              </span>
            </div>
          ))
        )}
      </div>

      <ChatReplyBox
        businessId={businessId}
        conversationId={conversation.id}
        onSent={refresh}
      />
    </>
  );
}
