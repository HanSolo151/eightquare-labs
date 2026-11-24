import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getPersonalRecords } from "@/lib/dashboard/getSignatureSignals";
import PersonalRecords from "@/components/dashboard/PersonalRecords";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";

export default function SignatureRecordsPage() {
  return <Suspense fallback={<DashboardPageFallback />}><SignatureRecordsContent /></Suspense>;
}

async function SignatureRecordsContent() {
  const userId = getSessionUserId(await auth());
  if (!userId) return <p className="text-sm text-neutral-400">Sign in to see your records.</p>;
  const records = await getPersonalRecords(userId);

  return <section className="space-y-5 pb-12">
    <PageHeader eyebrow="Personal records" title="Records" description="Your best results and milestones across saved games." />
    <PersonalRecords records={records} />
  </section>;
}
