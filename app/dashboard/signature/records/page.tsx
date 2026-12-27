import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getPersonalRecords } from "@/lib/dashboard/getSignatureSignals";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import PersonalRecords from "@/components/dashboard/PersonalRecords";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";

export default function SignatureRecordsPage({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  return <Suspense fallback={<DashboardPageFallback />}><SignatureRecordsContent searchParams={searchParams} /></Suspense>;
}

async function SignatureRecordsContent({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  const [query, userId] = await Promise.all([searchParams, auth().then((s) => getSessionUserId(s))]);
  if (!userId) return <p className="text-sm text-neutral-400">Sign in to see your records.</p>;
  const source = await resolveSourceFilter(query.source);
  const records = await getPersonalRecords(userId, source);

  return <section className="space-y-5 pb-12">
    <PageHeader eyebrow="Progress / milestones" title="Moments to remember" description="Standout results and milestones from the games you have played." />
    <PersonalRecords records={records} />
  </section>;
}
