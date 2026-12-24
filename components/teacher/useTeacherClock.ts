"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { getCurrentDateTimeInZone } from "@/modules/marks/evaluation-window";

export function useTeacherClock() {
  const { user } = useAuth();
  const timeZone = user?.centerTimezone || "Asia/Colombo";
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const update = () => setNow(new Date());
    const start = window.setTimeout(update, 0);
    const refresh = window.setInterval(update, 30_000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(refresh);
    };
  }, []);

  return { now, timeZone, today: now ? getCurrentDateTimeInZone(now, timeZone).date : "" };
}
