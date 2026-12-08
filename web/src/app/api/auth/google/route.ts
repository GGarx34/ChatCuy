import { NextResponse } from "next/server";
import { api, SESSION_COOKIE } from "@/lib/api";

const MAX_AGE = 60 * 60; // token API berlaku 1 jam

/**
 * Route Handler untuk login/daftar Google Identity Services (GIS).
 * Memakai Route Handler (JSON biasa) alih-alih Server Action agar tidak memicu
 * bentrok RSC Flight stream ("Error in input stream") saat cookie sesi disetel
 * sebelum navigasi ke /dashboard atau /onboarding.
 */
export async function POST(request: Request) {
  let credential = "";
  try {
    const body = (await request.json()) as { credential?: unknown };
    credential = typeof body?.credential === "string" ? body.credential.trim() : "";
  } catch {
    return NextResponse.json(
      { ok: false, error: "Payload tidak valid" },
      { status: 400 }
    );
  }

  if (!credential) {
    return NextResponse.json(
      { ok: false, error: "Kredensial Google kosong" },
      { status: 400 }
    );
  }

  const result = await api<{ token: string; onboarding_required: boolean }>({
    path: "/auth/google",
    method: "POST",
    body: { credential },
    forwardSession: false
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.message },
      { status: result.status || 401 }
    );
  }

  let redirectTo = "/dashboard";
  if (result.data.onboarding_required) {
    redirectTo = "/onboarding";
  } else {
    // Cek apakah akun sudah memiliki bisnis aktif
    const bizRes = await api<{ businesses: Array<{ id: string }> }>({
      path: "/businesses",
      forwardSession: false,
      token: result.data.token
    });
    if (bizRes.ok && (!bizRes.data.businesses || bizRes.data.businesses.length === 0)) {
      redirectTo = "/onboarding";
    }
  }

  const response = NextResponse.json({ ok: true, redirectTo });
  response.cookies.set(SESSION_COOKIE, result.data.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE
  });
  return response;
}
