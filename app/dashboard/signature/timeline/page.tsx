import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getJourneyEvents } from "@/lib/dashboard/getJourneyEvents";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";
import CardHeader from "@/components/ui/CardHeader";
import JourneyTimeline from "@/components/dashboard/JourneyTimeline";

export default function TimelinePage({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  return <Suspense fallback={<DashboardPageFallback />}><TimelineContent searchParams={searchParams} /></Suspense>;
}

async function TimelineContent({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  const [query, userId] = await Promise.all([searchParams, auth().then((s) => getSessionUserId(s))]);
  if (!userId) return <p className="text-sm text-mute">Sign in to see your timeline.</p>;
  const source = await resolveSourceFilter(query.source);
  const events = await getJourneyEvents(userId, source, { includeRecords: true });

  return <div className="space-y-7 pb-12">
    <PageHeader
      eyebrow="Progress / timeline"
      title="Your prep timeline"
      description="Dated milestones derived from your games, records, and practice. Every entry links back to the evidence behind it."
    />
    <Card>
      <CardHeader eyebrow={`${events.length} ${events.length === 1 ? "event" : "events"}`} title="Milestones, newest first" detail="Aggregate events are dated at the latest relevant activity — exact crossing dates get recorded as the archive grows." />
      <div className="mt-4"><JourneyTimeline events={events} /></div>
    </Card>
  </div>;
}
