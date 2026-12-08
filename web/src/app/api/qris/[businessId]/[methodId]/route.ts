import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, API_BASE } from "@/lib/api";

/**
 * Proxy berkas QRIS: browser tidak bisa mengirim cookie httpOnly ke host API,
 * jadi semuanya lewat origin web yang sama.
 *
 * ponytail: teruskan badan apa adanya, tanpa buffer. Cukup untuk 2 MB.
 */

async function target(params: Promise<{ businessId: string; methodId: string }>) {
  const { businessId, methodId } = await params;
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value ?? null;
  return {
    url: `${API_BASE}/businesses/${businessId}/payment-methods/${methodId}/qris-image`,
    token
  };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ businessId: string; methodId: string }> }
) {
  const { url, token } = await target(params);
  if (!token) return NextResponse.json({ status: "error", message: "Belum masuk" }, { status: 401 });

  const upstream = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store"
  });

  if (!upstream.ok || !upstream.body) {
    return NextResponse.json(
      { status: "error", message: "Gambar QRIS tidak ditemukan" },
      { status: upstream.status === 200 ? 404 : upstream.status }
    );
  }

  return new NextResponse(upstream.body, {
    status: 200,
    headers: {
      "content-type": upstream.headers.get("content-type") ?? "image/png",
      "cache-control": "private, max-age=300"
    }
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ businessId: string; methodId: string }> }
) {
  const { url, token } = await target(params);
  if (!token) return NextResponse.json({ status: "error", message: "Belum masuk" }, { status: 401 });

  const contentType = request.headers.get("content-type") ?? "";
  const body = await request.arrayBuffer();
  if (body.byteLength === 0) {
    return NextResponse.json({ status: "error", message: "Berkas kosong" }, { status: 400 });
  }

  const upstream = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": contentType },
    body
  });

  const text = await upstream.text();
  return new NextResponse(text, {
    status: upstream.status,
    headers: { "content-type": "application/json" }
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ businessId: string; methodId: string }> }
) {
  const { url, token } = await target(params);
  if (!token) return NextResponse.json({ status: "error", message: "Belum masuk" }, { status: 401 });

  const upstream = await fetch(url, {
    method: "DELETE",
    headers: { authorization: `Bearer ${token}` }
  });

  const text = await upstream.text();
  return new NextResponse(text, {
    status: upstream.status,
    headers: { "content-type": "application/json" }
  });
}
