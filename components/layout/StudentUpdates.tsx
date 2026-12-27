"use client";

import { createContext, useContext } from "react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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

export function useNoticeRead(id: string, isRead?: boolean) {
  const updates = useContext(UpdatesContext);
  const client = useQueryClient();
  const unread = isRead === false || !!updates?.announcements.includes(id);
  const mutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!response.ok) throw new Error();
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["student-updates"] }),
        client.invalidateQueries({ queryKey: ["announcements"] }),
      ]);
    },
    onError: () => toast.error("Could not mark this notice as read. Try again."),
  });
  return {
    unread,
    markRead: () => {
      if (unread && !mutation.isPending) mutation.mutate();
    },
  };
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
