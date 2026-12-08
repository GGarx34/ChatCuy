import { redirect } from "next/navigation";
import { listBusinesses } from "@/lib/session";

/* /dashboard tanpa id bisnis: kirim ke dashboard bisnis pertama. */
export default async function DashboardIndex() {
  const businesses = await listBusinesses();
  if (businesses.length === 0) redirect("/onboarding");
  redirect(`/dashboard/${businesses[0].id}`);
}
