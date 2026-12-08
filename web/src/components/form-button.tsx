"use client";

import { useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { ConfirmDialog } from "@/components/confirm-dialog";

/** Tombol submit dengan status pending dan modal konfirmasi modern (mengganti window.confirm). */

const VARIANT: Record<string, string> = {
  primary: "primary",
  default: "primary",
  quiet: "ghost",
  danger: "destructive"
};

export function FormButton({
  children,
  variant = "primary",
  size,
  confirm
}: {
  children: ReactNode;
  variant?: "primary" | "default" | "quiet" | "danger";
  size?: "sm";
  confirm?: string;
}) {
  const { pending } = useFormStatus();
  const [askOpen, setAskOpen] = useState(false);
  const confirmedRef = useRef(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={btnRef}
        type="submit"
        className="btn"
        data-variant={VARIANT[variant] ?? "primary"}
        data-size={size}
        disabled={pending}
        aria-busy={pending}
        onClick={
          confirm
            ? event => {
                if (confirmedRef.current) {
                  confirmedRef.current = false;
                  return;
                }
                event.preventDefault();
                setAskOpen(true);
              }
            : undefined
        }
      >
        {pending ? "Memproses..." : children}
      </button>

      {confirm ? (
        <ConfirmDialog
          open={askOpen}
          title={variant === "danger" ? "Konfirmasi penghapusan" : "Konfirmasi tindakan"}
          message={confirm}
          confirmLabel={typeof children === "string" ? children : "Ya, lanjutkan"}
          danger={variant === "danger"}
          onCancel={() => setAskOpen(false)}
          onConfirm={() => {
            setAskOpen(false);
            confirmedRef.current = true;
            btnRef.current?.form?.requestSubmit(btnRef.current);
          }}
        />
      ) : null}
    </>
  );
}
