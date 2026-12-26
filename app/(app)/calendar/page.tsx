import { WorkspaceOverview } from "@/components/dashboard/WorkspaceOverview";
import { PageHeader } from "@/components/shared/DataCard";

export default function CalendarPage() {
  return <div className="space-y-6">
    <PageHeader title="Calendar" />
    <WorkspaceOverview calendarOnly />
  </div>;
}
