"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { SmartBackButton } from "@/components/shared/BackNavigation";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { teacherDate } from "@/components/teacher/TeacherUI";

interface StaffProfile {
  name: string;
  username: string;
  title?: string;
  position?: string;
  email?: string;
  phone?: string;
  joinedAt?: string;
  status: string;
  permissions?: string[];
  assignedClasses?: Array<{ id: string; name: string; slug?: string; grade?: string; status: string }>;
  assignedAssessments?: Array<{ id: string; title: string; slug?: string; scheduledAt?: string; date?: string; status: string }>;
}

const tabs = [
  { id: "overview", label: "Profile" },
  { id: "classes", label: "Classes" },
  { id: "exams", label: "Tests" },
];

export default function StaffDetailsPage() {
  return <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading staff profile…</p>}><StaffDetails /></Suspense>;
}

function StaffDetails() {
  const { username } = useParams<{ username: string }>();
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuth();
  const tab = tabs.find(({ id }) => id === params.get("tab"))?.id || "overview";
  const query = useQuery<{ data: StaffProfile }>({
    queryKey: ["staff-details", username, user?.centerId],
    enabled: !!username && !!user,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/v1/staff/${encodeURIComponent(username)}`, { signal });
      if (!response.ok) throw new Error(response.status === 404 ? "Staff profile not found." : "Couldn’t open this staff profile.");
      return response.json();
    },
  });
  const staff = query.data?.data;
  useEffect(() => {
    if (staff?.username && staff.username !== username) {
      const queryString = params.toString();
      router.replace(`/staff/${encodeURIComponent(staff.username)}${queryString ? `?${queryString}` : ""}`);
    }
  }, [staff?.username, username, params, router]);

  const assignments = tab === "classes"
    ? (staff?.assignedClasses ?? []).map((item) => ({ id: item.id, label: item.name, href: `/classes/${item.slug || item.id}`, detail: item.grade, status: item.status }))
    : (staff?.assignedAssessments ?? []).map((item) => ({ id: item.id, label: item.title, href: `/exams/${item.slug || item.id}`, detail: teacherDate(item.date || item.scheduledAt), status: item.status }));

  return (
    <div className="space-y-4">
      <SmartBackButton fallbackHref="/staff" fallbackLabel="Back to staff" />
      {query.isPending ? <p role="status" className="text-sm text-muted-foreground">Loading staff profile…</p> : query.isError ? (
        <div role="alert" className="rounded-2xl border p-4 text-sm">
          <p>{query.error.message}</p><button type="button" onClick={() => void query.refetch()} className="min-h-11 font-semibold text-primary">Try again</button>
        </div>
      ) : staff && (
        <>
          <section className="rounded-3xl border bg-secondary p-5 sm:p-6">
            <h1 className="text-2xl font-bold break-words sm:text-3xl">{staff.name}</h1>
            <p className="mt-1 text-sm break-words text-muted-foreground">{[staff.position || staff.title, `@${staff.username}`, staff.status].filter(Boolean).join(" · ")}</p>
          </section>
          <nav aria-label="Staff profile sections" className="flex flex-wrap gap-1 rounded-xl border bg-card p-1.5">
            {tabs.map(({ id, label }) => {
              const next = new URLSearchParams(params.toString());
              next.set("tab", id);
              return <Link key={id} href={`?${next}`} scroll={false} aria-current={tab === id ? "page" : undefined} className={cn("inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold hover:bg-secondary", tab === id && "bg-secondary text-primary")}>{label}</Link>;
            })}
          </nav>
          {tab === "overview" ? (
            <div className="grid items-start gap-3 md:grid-cols-2">
              <section className="rounded-2xl border p-4 sm:p-5">
                <h2 className="font-semibold">Contact and account</h2>
                <dl className="mt-2 divide-y">
                  {[["Email", staff.email], ["Phone", staff.phone], ["Status", staff.status], ["Joined", teacherDate(staff.joinedAt)]].map(([label, value]) => value && (
                    <div key={label} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 py-2.5 text-sm">
                      <dt className="text-muted-foreground">{label}</dt><dd className="text-right font-medium break-words">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
              <details className="rounded-2xl border p-4 sm:p-5">
                <summary className="cursor-pointer py-1 font-semibold">Extra permissions</summary>
                {staff.permissions?.length ? <ul className="mt-2 grid gap-2 text-sm text-muted-foreground">
                  {staff.permissions.map((permission) => <li key={permission} className="break-words capitalize">{permission.replace(".", " · ")}</li>)}
                </ul> : <p className="mt-2 text-sm text-muted-foreground">Default staff access.</p>}
              </details>
            </div>
          ) : (
            <section className="rounded-2xl border p-4 sm:p-5">
              <h2 className="mb-2 font-semibold">{tab === "classes" ? "Assigned classes" : "Assigned tests"}</h2>
              {assignments.length ? <ul className="divide-y">
                {assignments.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold break-words">{item.label}</p>
                    <p className="text-xs break-words text-muted-foreground">{[item.detail, item.status?.replace(/_/g, " ")].filter(Boolean).join(" · ")}</p>
                  </div>
                  <Link href={item.href} className="text-sm font-semibold text-foreground hover:text-primary hover:underline">View</Link>
                </li>)}
              </ul> : <p className="text-sm text-muted-foreground">{tab === "classes" ? "No classes assigned." : "No tests assigned."}</p>}
            </section>
          )}
        </>
      )}
    </div>
  );
}
