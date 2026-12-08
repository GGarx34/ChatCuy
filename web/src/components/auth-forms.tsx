"use client";

import { useActionState, useState } from "react";
import { loginAction, resendVerificationAction, type AuthState } from "@/app/auth-actions";
import { FormButton } from "@/components/form-button";
import { Alert } from "@/components/alert";
import { validateEmail, validatePassword } from "@/lib/validate";

const initial: AuthState = { error: null, notice: null };

/** Tanda galat inline: aria-invalid + teks merah di bawah field. */
function FieldError({ message }: { message: string | null }) {
  if (!message) return <p className="error" />;
  return (
    <p className="error" role="alert">
      {message}
    </p>
  );
}

export function LoginForm() {
  const [state, action] = useActionState(loginAction, initial);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  return (
    <form
      action={action}
      className="stack"
      noValidate
      onSubmit={event => {
        const emailProblem = validateEmail(email);
        const passwordProblem = validatePassword(password);
        setEmailError(emailProblem);
        setPasswordError(passwordProblem);
        setSubmitted(true);
        if (emailProblem || passwordProblem) event.preventDefault();
      }}
    >
      {state.error ? (
        <Alert tone="danger">{state.error}</Alert>
      ) : null}
      {state.notice ? (
        <Alert tone="success">{state.notice}</Alert>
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
          aria-describedby="email-error"
          value={email}
          onChange={event => {
            setEmail(event.target.value);
            if (emailError) setEmailError(validateEmail(event.target.value));
          }}
        />
        <span id="email-error">
          <FieldError message={submitted ? emailError : null} />
        </span>
      </div>

      <div className="field">
        <label htmlFor="password">Password</label>
        <input
          className="input"
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={submitted && passwordError ? true : undefined}
          aria-describedby="password-error"
          value={password}
          onChange={event => {
            setPassword(event.target.value);
            if (passwordError) setPasswordError(validatePassword(event.target.value));
          }}
        />
        <span id="password-error">
          <FieldError message={submitted ? passwordError : null} />
        </span>
      </div>

      <div className="row" style={{ justifyContent: "space-between" }}>
        <a href="/lupa-password" className="link-underline" style={{ fontSize: "var(--text-sm)" }}>
          Lupa password
        </a>
        <FormButton>Masuk</FormButton>
      </div>
    </form>
  );
}

export function ResendForm() {
  const [state, action] = useActionState(resendVerificationAction, initial);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  return (
    <form
      action={action}
      className="stack"
      noValidate
      onSubmit={event => {
        const problem = validateEmail(email);
        setEmailError(problem);
        setSubmitted(true);
        if (problem) event.preventDefault();
      }}
    >
      {state.error ? (
        <Alert tone="danger">{state.error}</Alert>
      ) : null}
      {state.notice ? (
        <Alert tone="success">{state.notice}</Alert>
      ) : null}
      <div className="field">
        <label htmlFor="resend-email">Kirim ulang verifikasi ke email</label>
        <input
          className="input"
          id="resend-email"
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
        <FieldError message={submitted ? emailError : null} />
      </div>
      <div>
        <FormButton variant="default" size="sm">
          Kirim ulang verifikasi
        </FormButton>
      </div>
    </form>
  );
}
