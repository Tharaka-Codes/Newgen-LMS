"use client";

import { useQuery } from "@tanstack/react-query";
import { formatLocalDate, formatLocalTime } from "@/lib/format";
import { PageHeader, StatusText } from "@/components/shared/DataCard";
import { EmptyState, LoadingState } from "@/components/shared/StateBlocks";

export default function AuditTrailPage() {
  const query = useQuery({
    queryKey: ["audit"],
    queryFn: async () => {
      const res = await fetch("/api/v1/audit");
      const json = await res.json();
      return (json.data?.events ?? []) as Array<{
        id: string;
        actorRole: string;
        action: string;
        resourceType: string;
        outcome: string;
        requestId: string;
        createdAt: string;
      }>;
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Audit trail" subtitle="Read-only security and activity log" />

      {query.isLoading && <LoadingState rows={3} />}
      {query.data && query.data.length === 0 && (
        <EmptyState title="No audit events yet" />
      )}
      {query.data && query.data.length > 0 && (
        <div className="overflow-x-auto rounded-[20px] border border-border bg-card">
          <table className="w-full min-w-[640px] text-left text-base">
            <thead className="border-b border-border bg-secondary/50">
              <tr>
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3 font-semibold">Resource</th>
                <th className="px-4 py-3 font-semibold">Outcome</th>
                <th className="px-4 py-3 font-semibold">Time</th>
              </tr>
            </thead>
            <tbody>
              {query.data.map((e) => (
                <tr key={e.id} className="min-h-14 border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">{e.action}</td>
                  <td className="px-4 py-3 text-muted-foreground">{e.actorRole}</td>
                  <td className="px-4 py-3 text-muted-foreground">{e.resourceType}</td>
                  <td className="px-4 py-3">
                    <StatusText
                      tone={
                        e.outcome === "success"
                          ? "success"
                          : e.outcome === "denied"
                          ? "danger"
                          : "warning"
                      }
                    >
                      {e.outcome}
                    </StatusText>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {formatLocalDate(e.createdAt)} {formatLocalTime(e.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
