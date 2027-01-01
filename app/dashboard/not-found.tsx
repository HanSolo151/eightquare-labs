import Button from "@/components/ui/Button";

export default function DashboardNotFound() {
  return <div className="py-12">
    <h1 className="title">We could not find that.</h1>
    <p className="mt-3 max-w-lg text-base text-ink-2">The game or position may have been removed, or it belongs to another account.</p>
    <div className="mt-6 flex flex-wrap gap-2">
      <Button href="/dashboard/games" variant="primary" size="md">See your games</Button>
      <Button href="/dashboard/home" size="md">Go home</Button>
    </div>
  </div>;
}
