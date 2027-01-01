import { redirect } from "next/navigation";

export default async function LegacyFormRedirect({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  const query = await searchParams;
  const source = Array.isArray(query.source) ? query.source[0] : query.source;
  redirect(source ? `/dashboard/signature/trends?source=${encodeURIComponent(source)}` : "/dashboard/signature/trends");
}
