"use client";

import { useEffect } from "react";
import { AlertTriangle } from "@/components/icons";

type ConfirmDialogProps = {
  open: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  open,
  title = "Konfirmasi tindakan",
  message,
  confirmLabel = "Lanjutkan",
  cancelLabel = "Batal",
  danger = true,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={e => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="modal-card stack" style={{ gap: "var(--space-lg)" }}>
        <div className="row" style={{ gap: "var(--space-md)", alignItems: "flex-start" }}>
          <span
            className="modal-icon"
            data-tone={danger ? "danger" : "notice"}
            aria-hidden="true"
          >
            <AlertTriangle size={20} />
          </span>
          <div className="stack" style={{ gap: "var(--space-xs)" }}>
            <h3 id="confirm-dialog-title" style={{ fontSize: "var(--text-lg)", margin: 0 }}>
              {title}
            </h3>
            <p className="label" style={{ margin: 0, lineHeight: 1.55, color: "var(--color-ink-2)" }}>
              {message}
            </p>
          </div>
        </div>

        <div className="row" style={{ justifyContent: "flex-end", gap: "var(--space-sm)" }}>
          <button
            type="button"
            className="btn"
            data-variant="outline"
            data-size="sm"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="btn"
            data-variant={danger ? "destructive" : "primary"}
            data-size="sm"
            onClick={onConfirm}
            autoFocus
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
