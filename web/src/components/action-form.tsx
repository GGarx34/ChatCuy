"use client";

import { useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/app/dashboard-actions";
import { FormButton } from "@/components/form-button";
import { Alert } from "@/components/alert";
import { useToast } from "@/components/toast-provider";

const initial: ActionState = { error: null, notice: null };

type Wrapper = (
  prev: ActionState,
  data: FormData
) => Promise<ActionState>;

/** Form aksi dashboard/platform dengan pesan galat, sukses, dan toast otomatis. */
export function ActionForm({
  action,
  children,
  submitLabel,
  variant = "primary",
  size,
  className,
  confirm
}: {
  action: Wrapper;
  children: React.ReactNode;
  submitLabel: string;
  variant?: "primary" | "default" | "quiet" | "danger";
  size?: "sm";
  className?: string;
  confirm?: string;
}) {
  const [state, formAction] = useActionState(action, initial);
  const { push } = useToast();
  const lastShown = useRef<string | null>(null);

  useEffect(() => {
    const msg = state.error || state.notice;
    if (!msg) return;
    const key = `${state.error ? "e" : "n"}:${msg}`;
    if (lastShown.current === key) return;
    lastShown.current = key;
    push(msg, state.error ? "danger" : "success");
  }, [state, push]);

  return (
    <form action={formAction} className={className ?? "stack"} style={{ gap: "var(--space-lg)" }} noValidate>
      {state.error ? <Alert tone="danger">{state.error}</Alert> : null}
      {state.notice ? <Alert tone="success">{state.notice}</Alert> : null}

      {children}

      <div>
        <FormButton variant={variant} size={size} confirm={confirm}>
          {submitLabel}
        </FormButton>
      </div>
    </form>
  );
}

/** Form aksi tanpa state: dipakai tombol sekali klik dengan konfirmasi modal modern. */
export function PlainForm({
  action,
  children,
  submitLabel,
  variant = "default",
  size = "sm",
  confirm,
  className
}: {
  action: (data: FormData) => Promise<void> | void;
  children?: React.ReactNode;
  submitLabel: string;
  variant?: "primary" | "default" | "quiet" | "danger";
  size?: "sm";
  confirm?: string;
  className?: string;
}) {
  return (
    <form action={action} className={className}>
      {children}
      <FormButton variant={variant} size={size} confirm={confirm}>
        {submitLabel}
      </FormButton>
    </form>
  );
}

export { initial };
