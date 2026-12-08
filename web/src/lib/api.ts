import { cookies } from "next/headers";
import "server-only";

// Port dan URL tidak boleh hardcode: ambil dari .env.
// Sumber tunggal: file ini. Proxy route harus impor dari sini, jangan definisikan sendiri.
export const API_BASE = (
  process.env.API_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://127.0.0.1:3000"
).replace(/\/+$/, "");

export const SESSION_COOKIE = "chatcuy_session";

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string | null; message: string };

export type ApiRequest = {
  path: string;
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  token?: string | null;
  /** Teruskan cookie sesi browser apa adanya (dipakai dari server action). */
  forwardSession?: boolean;
};

/** Panggilan API dari server. Token diambil dari cookie httpOnly bila ada. */
export async function api<T>(request: ApiRequest): Promise<ApiResult<T>> {
  let token = request.token ?? null;

  if (token === null && request.forwardSession !== false) {
    const jar = await cookies();
    token = jar.get(SESSION_COOKIE)?.value ?? null;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${request.path}`, {
      method: request.method ?? "GET",
      headers: {
        accept: "application/json",
        ...(request.body === undefined ? {} : { "content-type": "application/json" }),
        ...(token ? { authorization: `Bearer ${token}` } : {})
      },
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
      cache: "no-store"
    });
  } catch {
    return { ok: false, status: 0, code: "NETWORK", message: "Tidak dapat menghubungi server ChatCuy" };
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const body = (payload ?? {}) as { message?: string; error?: string; code?: string };
    return {
      ok: false,
      status: response.status,
      code: body.code ?? null,
      message: body.message ?? body.error ?? `Permintaan gagal (${response.status})`
    };
  }

  return { ok: true, data: (payload ?? {}) as T };
}

/** Ambil token sesi di server action. */
export async function sessionToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? null;
}
