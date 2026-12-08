import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, API_BASE } from "@/lib/api";

/**
 * Proxy kode pindai: cookie sesi httpOnly tidak ikut ke host API,
 * jadi permintaan diproksikan lewat origin web yang sama.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ businessId: string; accountId: string }> }
) {
  const { businessId, accountId } = await params;
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value ?? null;
  if (!token) {
    return NextResponse.json({ status: "error", message: "Belum masuk" }, { status: 401 });
  }

  const upstream = await fetch(
    `${API_BASE}/businesses/${businessId}/whatsapp-accounts/${accountId}/qr`,
    { headers: { authorization: `Bearer ${token}` }, cache: "no-store" }
  );

  const text = await upstream.text();
  return new NextResponse(text, {
    status: upstream.status,
    headers: { "content-type": "application/json", "cache-control": "no-store" }
  });
}
