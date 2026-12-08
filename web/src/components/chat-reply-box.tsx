"use client";

import { useRef, useTransition, useState } from "react";
import { sendChatMessageAction } from "@/app/dashboard-actions";
import { Paperclip, Send } from "@/components/icons";

export function ChatReplyBox({
  businessId,
  conversationId,
  onSent
}: {
  businessId: string;
  conversationId: string;
  onSent?: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [mediaData, setMediaData] = useState<{ url: string; type: "image" | "video"; name: string } | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 16 * 1024 * 1024) {
      setError("Ukuran berkas maksimal 16 MB");
      return;
    }

    const isVid = file.type.startsWith("video/");
    const isImg = file.type.startsWith("image/");
    if (!isImg && !isVid) {
      setError("Format berkas harus berupa gambar atau video");
      return;
    }

    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      setMediaData({
        url: reader.result as string,
        type: isVid ? "video" : "image",
        name: file.name
      });
    };
    reader.onerror = () => setError("Gagal membaca berkas media");
    reader.readAsDataURL(file);
  }

  function removeMedia() {
    setMediaData(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = formRef.current;
    if (!form) return;
    const formData = new FormData(form);
    const content = String(formData.get("content") ?? "").trim();

    if (!content && !mediaData) {
      setError("Pesan atau berkas media tidak boleh kosong");
      return;
    }

    if (mediaData) {
      formData.set("media_url", mediaData.url);
      formData.set("message_type", mediaData.type);
    }

    setError(null);
    startTransition(async () => {
      try {
        const res = await sendChatMessageAction(businessId, conversationId, formData);
        if (res?.error) {
          setError(res.error);
        } else {
          form.reset();
          removeMedia();
          inputRef.current?.focus();
          onSent?.();
        }
      } finally {
        // nothing
      }
    });
  }

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      className="wa-compose"
    >
      {error ? (
        <span
          className="notice"
          data-tone="danger"
          role="alert"
          style={{ padding: "var(--space-xs) var(--space-sm)", fontSize: "var(--text-xs)" }}
        >
          {error}
        </span>
      ) : null}

      {mediaData ? (
        <div className="wa-compose__media">
          {mediaData.type === "image" ? (
            <img
              src={mediaData.url}
              alt="Pratinjau lampiran"
              style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 4 }}
            />
          ) : (
            <span
              style={{
                display: "grid",
                placeItems: "center",
                width: 44,
                height: 44,
                borderRadius: 4,
                background: "var(--color-rail-2)",
                color: "var(--color-ink-2)",
                fontSize: "var(--text-xs)",
                fontWeight: 600
              }}
            >
              MP4
            </span>
          )}
          <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {mediaData.name} ({mediaData.type === "image" ? "Gambar" : "Video"})
          </span>
          <button
            type="button"
            onClick={removeMedia}
            className="btn"
            data-variant="ghost"
            data-size="sm"
            style={{ padding: "2px 8px" }}
          >
            Hapus
          </button>
        </div>
      ) : null}

      <div className="wa-compose__row">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          onChange={handleFileChange}
          style={{ display: "none" }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="wa-compose__attach"
          title="Lampirkan gambar atau video"
          aria-label="Lampirkan gambar atau video"
          disabled={isPending}
        >
          <Paperclip size={19} />
        </button>

        <input
          ref={inputRef}
          name="content"
          type="text"
          className="wa-compose__input"
          placeholder={mediaData ? "Tambah keterangan media (opsional)..." : "Tulis balasan pesan untuk pelanggan..."}
          autoComplete="off"
          disabled={isPending}
        />
        <button
          type="submit"
          className="wa-send"
          disabled={isPending}
          aria-label="Kirim pesan"
          title="Kirim pesan"
        >
          <Send size={19} />
        </button>
      </div>
    </form>
  );
}
