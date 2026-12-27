"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

export function useSessionTimeout(marker?: string, signingOut = false) {
  const client = useQueryClient();
  useEffect(() => {
    if (signingOut) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number;
    let checking = false;
    const originalFetch = window.fetch;

    async function check() {
      if (checking || signal.aborted) return;
      checking = true;
      clearTimeout(timer);
      try {
        const response = await originalFetch("/api/v1/auth/session-status", { cache: "no-store", signal });
        if (signal.aborted) return;
        if (response.status === 401) {
          controller.abort();
          client.clear();
          window.location.replace("/login?reason=timeout");
          return;
        }
        if (!response.ok) throw new Error("Session check unavailable");
        const { data } = await response.json();
        if (signal.aborted) return;
        if (marker && data.marker !== marker) {
          // Another tab has signed in with a different session.
          window.location.reload();
          return;
        }
        timer = window.setTimeout(check, Math.max(250, Math.min(data.remainingMs, 2_147_483_647)));
      } catch {
        if (!signal.aborted) timer = window.setTimeout(check, 15_000);
      } finally {
        checking = false;
      }
    }

    // Verify API authentication failures with the server before leaving the page.
    const watchedFetch: typeof fetch = async (input, init) => {
      const response = await originalFetch(input, init);
      if (response.status === 401 && response.url.startsWith(location.origin + "/api/v1/")) void check();
      return response;
    };
    window.fetch = watchedFetch;
    function resume() {
      if (!document.hidden) void check();
    }
    window.addEventListener("pageshow", resume);
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    void check();
    return () => {
      controller.abort();
      clearTimeout(timer);
      if (window.fetch === watchedFetch) window.fetch = originalFetch;
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [client, marker, signingOut]);
}
