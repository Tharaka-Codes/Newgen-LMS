"use client";

import { createContext, useContext, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ShellUser } from "./WorkspaceShell";

type Updates = { announcements: string[] };
const endpoint = "/api/v1/student-updates";
export const UpdatesContext = createContext<Updates | undefined>(undefined);

export function useStudentUpdates(user: ShellUser) {
  const client = useQueryClient();
  const student = user.activeRole === "student";
  const queryKey = ["student-updates", user.userId, user.centerId];
  const query = useQuery({
    queryKey,
    enabled: student,
    refetchInterval: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      const response = await fetch(endpoint, { signal });
      if (!response.ok) throw new Error("Could not load new items");
      const data: Updates = (await response.json()).data;
      const previous = client.getQueryData<Updates>(queryKey);
      const old = new Set(previous?.announcements);
      if (data.announcements.some(id => !old.has(id))) {
        void client.invalidateQueries({ queryKey: ["announcements"] });
      }
      return data;
    },
  });
  return student ? query.data : undefined;
}

// Acknowledge only rendered records, even on filtered and paginated pages.
export function useSeenNotices(rows?: readonly { id: string }[]) {
  const updates = useContext(UpdatesContext);
  const client = useQueryClient();
  const visible = new Set(rows?.map(row => row.id));
  const ids = updates?.announcements.filter(id => visible.has(id)).slice(0, 200);
  const body = ids?.length ? JSON.stringify({ section: "announcements", ids }) : null;
  useEffect(() => {
    if (!body) return;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(endpoint, {
          method: "POST", headers: { "content-type": "application/json" }, body,
        });
        if (response.ok) await client.invalidateQueries({ queryKey: ["student-updates"] });
      } catch {
        // Keep the count until the server confirms it.
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [body, client]);
}

export function NoticeBadge({ updates }: { updates?: Updates }) {
  const count = updates?.announcements.length;
  if (!count) return null;
  return (
    <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-xs font-bold text-destructive-foreground">
      {count}<span className="sr-only"> new</span>
    </span>
  );
}
