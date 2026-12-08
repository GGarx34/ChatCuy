import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, API_BASE } from "@/lib/api";

/** Proxy GET variants — dipanggil dari client component CreateOrderForm. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ businessId: string; productId: string }> }
) {
  const { businessId, productId } = await params;
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value ?? null;
  if (!token) return NextResponse.json({ status: "error", message: "Belum masuk" }, { status: 401 });

  const res = await fetch(`${API_BASE}/businesses/${businessId}/products/${productId}/variants`, {
    headers: { authorization: `Bearer ${token}` }
  });
  const json = await res.json();
  return NextResponse.json(json, { status: res.status });
}
