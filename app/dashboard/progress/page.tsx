import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getSkillMapTimeline } from "@/lib/skillmap/timeline";
import SkillMapClient from "@/components/skillmap/SkillMapClient";
import PageHeader from "@/components/ui/PageHeader";

export default async function ProgressPage() {
  const userId = getSessionUserId(await auth());
  if (!userId) redirect("/login");
  const timeline = await getSkillMapTimeline(userId);
  return <div className="space-y-6 pb-12">
    <PageHeader eyebrow="Progress" title="Your skill map" description="Six signals from your saved games. Scrub through your history to see how each part of your play changes." />
    <SkillMapClient timeline={timeline} />
  </div>;
}
