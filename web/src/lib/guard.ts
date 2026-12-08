import { redirect } from "next/navigation";
import { listBusinesses } from "./session";
import type { Business } from "./types";

/** Pastikan user anggota bisnis ini; kalau tidak, kembali ke dashboard. */
export async function requireBusiness(businessId: string): Promise<Business> {
  const businesses = await listBusinesses();
  const found = businesses.find(item => item.id === businessId);
  if (!found) redirect("/dashboard");
  return found;
}

export function isManager(business: Business): boolean {
  return business.role === "owner" || business.role === "admin";
}

export function isOwner(business: Business): boolean {
  return business.role === "owner";
}
