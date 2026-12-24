"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { AdminAssetTiles, AdminSectionHeader, AdminSurface } from "./AdminUI";
import { adminItem } from "./admin-navigation";

interface Dashboard {
  stats: { totalStudents: number; totalTeachers: number; classesToday: number; marksWaiting: number; centersCount: number };
  assessmentBreakdown: Array<{ id: string; slug: string; title: string; status: string; date: string }>;
  recentActivities: Array<{ id: string; actorName: string; summary: string; time: string }>;
}

export function AdminDashboardView() {
  const { user, hasPermission } = useAuth();
  const isSuper = user?.role === "super_admin";
  const dashboard = useQuery<{ data: Dashboard }>({
    queryKey: ["dashboard", user?.role, user?.centerId],
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/v1/dashboard", { signal });
      if (!response.ok) throw new Error("Couldn’t load your home page.");
      return response.json();
    },
  });
  const content = dashboard.data?.data;
  const stats = content?.stats;
  const metrics = isSuper ? [
    { label: "Centers", value: stats?.centersCount ?? "—", href: "/centers" },
    { label: "Students in this center", value: stats?.totalStudents ?? "—", href: "/students" },
    { label: "Teachers in this center", value: stats?.totalTeachers ?? "—", href: "/teachers" },
  ] : [
    { label: "Students", value: stats?.totalStudents ?? "—", href: "/students" },
    { label: "Active classes", value: stats?.classesToday ?? "—", href: "/classes" },
    { label: "Draft marks", value: stats?.marksWaiting ?? "—", href: "/evaluate-marks" },
  ];
  const shortcuts = isSuper
    ? ["/centers", "/admins", "/permissions", "/audit-trail", "/security", "/system-settings"]
    : ["/students", "/teachers", "/classes", "/exams", "/attendance", "/announcements"];

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border bg-secondary p-5 sm:p-7">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary">
          {isSuper ? "Super Admin" : "Center Admin"}
        </p>
        <h1 className="text-[1.75rem] font-bold tracking-tight sm:text-4xl">Home</h1>
        {user?.centerName && <p className="mt-1 text-sm break-words text-muted-foreground">{user.centerName}</p>}
      </div>

      <section aria-labelledby="admin-shortcuts">
        <h2 id="admin-shortcuts" className="mb-2 font-semibold">{isSuper ? "Manage the system" : "Manage your center"}</h2>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
          {shortcuts.flatMap((href) => {
            const item = adminItem(href);
            if (!item || !hasPermission(item.permission)) return [];
            return (
              <Link
                key={href}
                href={href}
                className="flex min-h-13 min-w-0 items-center justify-between rounded-xl border bg-background px-3.5 py-2.5 text-xs font-semibold hover:bg-card sm:text-sm"
              >
                <span className="min-w-0 break-words">{item.title}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {dashboard.isError ? (
        <div role="alert" className="rounded-xl border p-4 text-sm">
          Couldn’t load the summary.{" "}
          <button type="button" className="min-h-10 font-semibold text-primary hover:underline cursor-pointer" onClick={() => void dashboard.refetch()}>
            Try again
          </button>
        </div>
      ) : dashboard.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">Loading summary…</p>
      ) : (
        <>
          <AdminAssetTiles
            items={metrics.filter(({ href }) => {
              const item = adminItem(href);
              return item && hasPermission(item.permission);
            })}
          />
          <div className="grid items-start gap-4 md:grid-cols-2">
            {hasPermission("exams.view") && (
              <AdminSurface className="p-4 sm:p-5">
                <AdminSectionHeader
                  title="Recent tests"
                  action={<Link href="/exams" className="text-sm font-semibold text-primary hover:underline">All tests</Link>}
                />
                {content?.assessmentBreakdown.length ? (
                  <ul className="divide-y">
                    {content.assessmentBreakdown.slice(0, 4).map((test) => (
                      <li key={test.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                        <span className="min-w-0 flex-1 font-medium break-words">{test.title}</span>
                        <Link href={`/exams/${test.slug || test.id}`} className="font-semibold text-foreground hover:text-primary hover:underline">
                          View
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No tests yet.</p>
                )}
              </AdminSurface>
            )}
            {hasPermission("audit.view") && (
              <AdminSurface className="p-4 sm:p-5">
                <AdminSectionHeader
                  title="Recent activity"
                  action={<Link href="/audit-trail" className="text-sm font-semibold text-primary hover:underline">Activity log</Link>}
                />
                {content?.recentActivities.length ? (
                  <ul className="divide-y">
                    {content.recentActivities.slice(0, 4).map((item) => (
                      <li key={item.id} className="py-2.5 text-sm break-words">
                        <p>{item.summary}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{item.actorName}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No activity yet.</p>
                )}
              </AdminSurface>
            )}
          </div>
        </>
      )}
    </div>
  );
}
