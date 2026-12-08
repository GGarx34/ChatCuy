"use server";

import { redirect } from "next/navigation";
import { api, sessionToken } from "@/lib/api";
import { listBusinesses } from "@/lib/session";

export type OnboardingState = { error: string | null };

export async function onboardingAction(
  _prev: OnboardingState,
  data: FormData
): Promise<OnboardingState> {
  const full_name = String(data.get("full_name") ?? "").trim();
  const phone = String(data.get("phone") ?? "").trim();
  const business_name = String(data.get("business_name") ?? "").trim();
  const plan_code = String(data.get("plan_code") ?? "").trim();

  if (full_name.length < 2) return { error: "Nama lengkap minimal 2 karakter" };
  if (!/^\+[1-9][0-9]{7,14}$/.test(phone)) {
    return { error: "Nomor WhatsApp harus format internasional, contoh +6281234567890" };
  }
  if (business_name.length < 2) return { error: "Nama bisnis minimal 2 karakter" };
  if (!plan_code) return { error: "Pilih paket dulu" };
  if (data.get("terms") !== "on") {
    return { error: "Centang persetujuan Syarat dan Kebijakan Privasi" };
  }

  const token = await sessionToken();
  if (!token) redirect("/masuk");

  const result = await api<{ business: { id: string } }>({
    path: "/auth/onboarding",
    method: "POST",
    token,
    body: { full_name, phone, business_name, plan_code }
  });

  if (!result.ok) {
    return { error: result.message };
  }

  redirect(`/dashboard/${result.data.business.id}`);
}

export async function createBusinessAction(
  _prev: OnboardingState,
  data: FormData
): Promise<OnboardingState> {
  const name = String(data.get("business_name") ?? "").trim();
  if (name.length < 2) return { error: "Nama bisnis minimal 2 karakter" };

  const result = await api<{ business: { id: string } }>({
    path: "/businesses",
    method: "POST",
    body: { name }
  });

  if (!result.ok) return { error: result.message };

  redirect(`/dashboard/${result.data.business.id}/langganan`);
}

export async function ensureBusinessOrRedirect(): Promise<string> {
  const businesses = await listBusinesses();
  if (businesses.length === 0) redirect("/onboarding");
  return businesses[0].id;
}
