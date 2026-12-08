"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { registerAction, type AuthState } from "@/app/auth-actions";
import { FormButton } from "@/components/form-button";
import { validateEmail, validateMatch, validatePassword } from "@/lib/validate";

const initial: AuthState = { error: null, notice: null };

export function RegisterForm() {
  const [state, action] = useActionState(registerAction, initial);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (state.notice) {
    return (
      <div className="stack">
        <p className="notice" data-tone="notice" role="status">
          {state.notice}
        </p>
        <p>
          Setelah email diverifikasi, masuk untuk memulai onboarding bisnis.
        </p>
        <a className="btn" data-variant="primary" href="/masuk">
          Ke halaman masuk
        </a>
      </div>
    );
  }

  return (
    <form
      action={action}
      className="stack"
      noValidate
      onSubmit={event => {
        const emailProblem = validateEmail(email);
        const passwordProblem = validatePassword(password);
        const confirmProblem = validateMatch(confirm, password);
        setEmailError(emailProblem);
        setPasswordError(passwordProblem);
        setConfirmError(confirmProblem);
        setSubmitted(true);
        if (emailProblem || passwordProblem || confirmProblem) event.preventDefault();
      }}
    >
      {state.error ? (
        <p className="notice" data-tone="danger" role="alert">
          {state.error}
        </p>
      ) : null}

      <div className="field">
        <label htmlFor="email">Email</label>
        <input
          className="input"
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-invalid={submitted && emailError ? true : undefined}
          value={email}
          onChange={event => {
            setEmail(event.target.value);
            if (emailError) setEmailError(validateEmail(event.target.value));
          }}
        />
        <p className="hint">Tautan verifikasi dikirim ke alamat ini.</p>
        <p className="error" role="alert">
          {submitted && emailError ? emailError : ""}
        </p>
      </div>

      <div className="field">
        <label htmlFor="password">Password</label>
        <input
          className="input"
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          aria-invalid={submitted && passwordError ? true : undefined}
          value={password}
          onChange={event => {
            setPassword(event.target.value);
            if (passwordError) setPasswordError(validatePassword(event.target.value));
          }}
        />
        <p className="hint">Minimal 8 karakter.</p>
        <p className="error" role="alert">
          {submitted && passwordError ? passwordError : ""}
        </p>
      </div>

      <div className="field">
        <label htmlFor="confirm">Ulangi password</label>
        <input
          className="input"
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          aria-invalid={submitted && confirmError ? true : undefined}
          value={confirm}
          onChange={event => {
            setConfirm(event.target.value);
            if (confirmError) setConfirmError(validateMatch(event.target.value, password));
          }}
        />
        <p className="error" role="alert">
          {submitted && confirmError ? confirmError : ""}
        </p>
      </div>

      <div>
        <FormButton>Buat akun</FormButton>
      </div>

      <p className="label">
        Dengan mendaftar, Anda menyetujui{" "}
        <a className="link-underline" href="/syarat">Syarat Layanan</a> dan{" "}
        <a className="link-underline" href="/privasi">Kebijakan Privasi</a> ChatCuy.
      </p>
    </form>
  );
}

/** Tombol Google: memakai Google Identity Services bila client ID tersedia. */
export function GoogleButton({ clientId }: { clientId: string | null }) {
  const holder = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!clientId || !holder.current) return;

    let cancelled = false;

    const submit = async (credential: string) => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch("/api/auth/google", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ credential })
        });
        const result = (await res.json().catch(() => null)) as
          | { ok?: boolean; error?: string; redirectTo?: string }
          | null;

        if (!res.ok || !result?.ok) {
          setError(result?.error ?? "Login Google gagal. Silakan coba lagi.");
          setBusy(false);
          return;
        }
        window.location.assign(result.redirectTo || "/dashboard");
      } catch {
        setError("Koneksi terputus saat menghubungi server. Silakan coba lagi.");
        setBusy(false);
      }
    };

    const init = () => {
      const google = (window as unknown as { google?: any }).google;
      if (!google?.accounts?.id || cancelled) return;
      google.accounts.id.initialize({ client_id: clientId, callback: (r: { credential: string }) => submit(r.credential) });
      google.accounts.id.renderButton(holder.current, {
        theme: "outline",
        size: "large",
        text: "continue_with",
        width: 320
      });
    };

    const existing = document.getElementById("gsi-script");
    if (existing) {
      init();
    } else {
      const script = document.createElement("script");
      script.id = "gsi-script";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = init;
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
    };
  }, [clientId]);

  if (!clientId) {
    return null;
  }

  return (
    <div className="stack" style={{ gap: "var(--space-sm)" }}>
      <div ref={holder} aria-busy={busy} />
      {error ? (
        <p className="notice" data-tone="danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
