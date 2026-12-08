"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { api, SESSION_COOKIE } from "@/lib/api";
import { listBusinesses } from "@/lib/session";

export type AuthState = { error: string | null; notice: string | null };

/*
 * Semua action auth menerima FormData dan mengembalikan satu state.
 * Cookie sesi httpOnly + Secure (kecuali dev over http) + SameSite=Lax.
 */

const MAX_AGE = 60 * 60; // token API berlaku 1 jam

async function setSession(token: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE
  });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

function field(data: FormData, key: string): string {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function loginAction(_prev: AuthState, data: FormData): Promise<AuthState> {
  const email = field(data, "email");
  const password = typeof data.get("password") === "string" ? String(data.get("password")) : "";

  if (!email || !password) {
    return { error: "Email dan password wajib diisi", notice: null };
  }

  const result = await api<{ token: string }>({
    path: "/auth/login",
    method: "POST",
    body: { email, password },
    forwardSession: false
  });

  if (!result.ok) {
    if (result.status === 403) {
      return {
        error: null,
        notice: "Email belum diverifikasi. Periksa kotak masuk, atau kirim ulang verifikasi di bawah."
      };
    }
    return { error: result.message, notice: null };
  }

  await setSession(result.data.token);

  const businesses = await listBusinesses();
  redirect(businesses.length === 0 ? "/onboarding" : "/dashboard");
}

export async function registerAction(_prev: AuthState, data: FormData): Promise<AuthState> {
  const email = field(data, "email");
  const password = typeof data.get("password") === "string" ? String(data.get("password")) : "";
  const confirm = typeof data.get("confirm") === "string" ? String(data.get("confirm")) : "";

  if (!email || !password) {
    return { error: "Email dan password wajib diisi", notice: null };
  }
  if (password.length < 8) {
    return { error: "Password minimal 8 karakter", notice: null };
  }
  if (password !== confirm) {
    return { error: "Konfirmasi password tidak cocok", notice: null };
  }

  const result = await api<{ message?: string }>({
    path: "/auth/register",
    method: "POST",
    body: { email, password },
    forwardSession: false
  });

  if (!result.ok && result.status !== 503) {
    return { error: result.message, notice: null };
  }

  return {
    error: null,
    notice:
      result.ok
        ? `Akun dibuat. Tautan verifikasi dikirim ke ${email}.`
        : "Akun dibuat, tetapi email verifikasi gagal dikirim. Gunakan tautan kirim ulang di halaman masuk."
  };
}

export async function resendVerificationAction(
  _prev: AuthState,
  data: FormData
): Promise<AuthState> {
  const email = field(data, "email");
  if (!email) return { error: "Masukkan email", notice: null };

  const result = await api<{ message?: string }>({
    path: "/auth/resend-verification",
    method: "POST",
    body: { email },
    forwardSession: false
  });

  if (!result.ok) {
    return { error: result.message, notice: null };
  }

  return {
    error: null,
    notice: "Jika akun membutuhkan verifikasi, email akan dikirim."
  };
}

export async function googleLoginAction(credential: string): Promise<{
  error: string | null;
  redirectTo: string | null;
}> {
  const result = await api<{ token: string; onboarding_required: boolean }>({
    path: "/auth/google",
    method: "POST",
    body: { credential },
    forwardSession: false
  });

  if (!result.ok) {
    return { error: result.message, redirectTo: null };
  }

  await setSession(result.data.token);

  if (result.data.onboarding_required) {
    return { error: null, redirectTo: "/onboarding" };
  }

  const businesses = await listBusinesses();
  return { error: null, redirectTo: businesses.length === 0 ? "/onboarding" : "/dashboard" };
}

export async function logoutAction() {
  await clearSession();
  redirect("/masuk");
}
