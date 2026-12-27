"use client";

import { useListFilters } from "@/components/shared/useListFilters";
import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { formatScheduleSummary } from "@/lib/format";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader } from "@/components/shared/DataCard";
import { FormSheet } from "@/components/shared/FormSheet";
import { TextField } from "@/components/shared/TextField";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StateBlocks";

interface RosterStudent {
  enrollmentId: string;
  joinedAt: string;
  studentId: string;
  displayName: string;
  admissionNumber: string;
  grade: number;
}

interface CandidateStudent {
  id: string;
  displayName: string;
  admissionNumber: string;
  grade: number;
}

export default function ClassDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const assessmentId = useSearchParams().get("assessmentId");
  const qc = useQueryClient();

  const [enrollOpen, setEnrollOpen] = React.useState(false);
  const [admissionLookup, setAdmissionLookup] = React.useState("");
  const [lookupResults, setLookupResults] = React.useState<CandidateStudent[]>([]);
  const [studentSearch, setStudentSearch] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [enrolling, setEnrolling] = React.useState(false);

  const query = useQuery({
    queryKey: ["class-detail", slug],
    queryFn: async () => {
      const res = await fetch(`/api/v1/classes/${encodeURIComponent(slug)}`);
      if (!res.ok) throw new Error("Class not found");
      const json = await res.json();
      return json.data as {
        class: {
          id: string;
          slug: string;
          title: string;
          teacherName: string;
          term: string;
          subjectName: string;
          grade: number;
          room: string;
          schedule: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
        };
        roster: RosterStudent[];
      };
    },
  });

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/v1/auth/me");
      const json = await res.json();
      return json.data as { activeRole: string };
    },
  });

  const role = meQuery.data?.activeRole ?? null;
  const canManage =
    meQuery.isSuccess &&
    role !== null &&
    role === "teacher";

  const tests = useQuery({
    queryKey: ["class-tests", query.data?.class.id],
    enabled: role === "student" && !!query.data,
    queryFn: async () => {
      const res = await fetch(`/api/v1/assessments?classId=${query.data?.class.id}`);
      if (!res.ok) throw new Error("Could not load tests");
      return (await res.json()).data.assessments as Array<{ id: string; title: string; type: string; maxMarks: number; localDate: string; localTime: string; state: string }>;
    },
  });
  const candidatesQuery = useQuery({
    queryKey: ["students", "enroll-candidates"],
    enabled: enrollOpen && canManage,
    queryFn: async () => {
      const res = await fetch("/api/v1/students");
      if (!res.ok) return [] as CandidateStudent[];
      const json = await res.json();
      return (json.data?.students ?? []) as CandidateStudent[];
    },
  });

  const rosterList = useListFilters(query.data?.roster, "students", s => s.displayName + " " + s.admissionNumber, {
    grades: s => "Grade " + s.grade,
    "join months": s => s.joinedAt ? new Date(s.joinedAt).toLocaleDateString("en", { month: "short", year: "numeric" }) : "",
  });
  const testList = useListFilters(tests.data, "tests", t => t.title + " " + t.localDate + " " + t.localTime, {
    statuses: t => t.state,
  });
  const enrolledSet = React.useMemo(
    () => new Set((query.data?.roster ?? []).map((r) => r.studentId)),
    [query.data?.roster]
  );

  // Merge authorized list + exact admission lookups, excluding already-enrolled students
  const availableStudents = React.useMemo(() => {
    const byId = new Map<string, CandidateStudent>();
    for (const s of [...lookupResults, ...(candidatesQuery.data ?? [])]) {
      if (s.grade === query.data?.class.grade && !enrolledSet.has(s.id) && !byId.has(s.id)) {
        byId.set(s.id, s);
      }
    }
    const q = studentSearch.trim().toLowerCase();
    return Array.from(byId.values())
      .filter(
        (s) =>
          !q ||
          s.displayName.toLowerCase().includes(q) ||
          s.admissionNumber.toLowerCase().includes(q)
      );
  }, [lookupResults, candidatesQuery.data, enrolledSet, studentSearch, query.data?.class.grade]);

  function toggleStudent(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function selectAllVisible() {
    setSelectedIds((prev) =>
      Array.from(new Set([...prev, ...availableStudents.map((s) => s.id)]))
    );
  }

  function clearSelection() {
    setSelectedIds([]);
  }

  async function lookupByAdmission() {
    const trimmed = admissionLookup.trim();
    if (!trimmed) return;
    const res = await fetch(
      `/api/v1/students/lookup?classId=${query.data?.class.id}&admissionNumber=${encodeURIComponent(trimmed)}`
    );
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.error?.message || "Student not found.");
      return;
    }
    const found = json.data.student as CandidateStudent;
    if (enrolledSet.has(found.id)) {
      toast.info(`${found.displayName} is already enrolled in this class.`);
      return;
    }
    setLookupResults((prev) =>
      prev.some((x) => x.id === found.id) ? prev : [found, ...prev]
    );
    setSelectedIds((prev) => (prev.includes(found.id) ? prev : [...prev, found.id]));
    setAdmissionLookup("");
    toast.success(`Added ${found.displayName} to selection`);
  }

  async function enrollSelected() {
    if (selectedIds.length === 0 || !query.data) return;
    setEnrolling(true);
    try {
      const res = await fetch(`/api/v1/classes/${query.data.class.id}/enroll`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ studentIds: selectedIds }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message || "Could not enroll students.");
        return;
      }
      const count = json.data?.enrolledCount ?? selectedIds.length;
      toast.success(
        count === 1 ? "1 student enrolled" : `${count} students enrolled`
      );
      setSelectedIds([]);
      setLookupResults([]);
      setStudentSearch("");
      setAdmissionLookup("");
      setEnrollOpen(false);
      await qc.invalidateQueries({ queryKey: ["attendance"] });
      await qc.invalidateQueries({ queryKey: ["students"] });
      await qc.invalidateQueries({ queryKey: ["class-detail", slug] });
      await qc.invalidateQueries({ queryKey: ["classes"] });
    } finally {
      setEnrolling(false);
    }
  }

  if (query.isLoading) return <LoadingState rows={3} />;
  if (query.isError || !query.data) {
    return (
      <ErrorState
        title="Class not found"
        message="This class does not exist or you do not have access to it."
        onRetry={() => query.refetch()}
      />
    );
  }

  const cls = query.data.class;
  const roster = query.data.roster;

  if (assessmentId) {
    if (meQuery.isPending || tests.isLoading) return <LoadingState rows={2} />;
    if (meQuery.isError) return <ErrorState onRetry={() => meQuery.refetch()} />;
    if (role === "student") {
      if (tests.isError) return <ErrorState onRetry={() => tests.refetch()} />;
      const test = tests.data?.find(item => item.id === assessmentId);
      return (
        <div className="space-y-5">
          <PageHeader title={test?.title ?? "Test unavailable"} subtitle={cls.title} />
          {test && (
            <DataCard title={test.type.charAt(0).toUpperCase() + test.type.slice(1)}
              meta={test.localDate + " · " + test.localTime}
              highlight={test.maxMarks + " marks"}
              actions={test.state === "published" && (
                <ActionButton asChild intent="primary">
                  <Link href={`/marks?assessmentId=${test.id}`}>My marks</Link>
                </ActionButton>
              )}>
              <p>{cls.teacherName}</p>
            </DataCard>
          )}
          <ActionButton asChild><Link href={`/classes/${cls.slug}`}>View class</Link></ActionButton>
        </div>
      );
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={cls.title}
        subtitle={cls.subjectName}
        action={
          canManage ? (
            <>
              <ActionButton intent="neutral" asChild>
                <Link href={`/attendance?classId=${cls.id}`}>Take attendance</Link>
              </ActionButton>
              <ActionButton intent="primary" onClick={() => setEnrollOpen(true)}>
                Enroll students
              </ActionButton>
            </>
          ) : undefined
        }
      />

      <DataCard title={cls.teacherName} meta={["Grade " + cls.grade, cls.term, cls.room && "Room " + cls.room].filter(Boolean).join(" · ")}
        actions={role === "staff" && <ActionButton asChild intent="primary"><Link href={`/attendance?classId=${cls.id}`}>Take attendance</Link></ActionButton>}>
        {cls.schedule.map(slot => <p key={slot.dayOfWeek + slot.startTime}>{formatScheduleSummary([slot])}</p>)}
      </DataCard>
      {role === "student" && <section className="space-y-3">
        <h2 className="text-xl font-semibold">Tests and exams</h2>
        {tests.isLoading && <LoadingState />}
        {tests.isError && <ErrorState onRetry={() => tests.refetch()} />}
        {tests.data?.length === 0 && <EmptyState title="No tests scheduled" />}
        {testList.controls}
        {testList.items.map(test => <DataCard key={test.id} title={test.title} meta={test.localDate + " · " + test.localTime}
          actions={test.state === "published" && <ActionButton asChild intent="neutral"><Link href={`/marks?assessmentId=${test.id}`}>My marks</Link></ActionButton>} />)}
      </section>}
      {canManage && (
        <section className="space-y-3">
          <h2 className="text-[1.25rem] font-semibold text-foreground">
            Roster ({roster.length})
          </h2>
          {rosterList.controls}
          {roster.length === 0 ? (
            <EmptyState
              title="No students enrolled yet"
              description="Select one or more students to enroll them in this class."
              action={
                <ActionButton intent="primary" onClick={() => setEnrollOpen(true)}>
                  Enroll students
                </ActionButton>
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rosterList.items.map((s) => (
                <DataCard
                  key={s.enrollmentId}
                  title={s.displayName}
                  meta={`Admission #${s.admissionNumber} • Grade ${s.grade}`}
                  actions={
                    <ActionButton intent="neutral" asChild>
                      <Link href={`/analysis?studentId=${s.studentId}`}>Report</Link>
                    </ActionButton>
                  }
                />
              ))}
            </div>
          )}
        </section>
      )}

      <FormSheet
        open={canManage && enrollOpen}
        onOpenChange={(v) => {
          setEnrollOpen(v);
          if (!v) {
            setSelectedIds([]);
            setStudentSearch("");
            setAdmissionLookup("");
          }
        }}
        title="Enroll students"
        description="Select one or multiple students, or add by exact admission number."
        footer={
          <>
            <ActionButton intent="neutral" onClick={() => setEnrollOpen(false)}>
              Cancel
            </ActionButton>
            <ActionButton
              intent="primary"
              loading={enrolling}
              disabled={selectedIds.length === 0}
              onClick={enrollSelected}
            >
              {selectedIds.length > 0
                ? `Enroll selected (${selectedIds.length})`
                : "Enroll selected"}
            </ActionButton>
          </>
        }
      >
        <div className="space-y-5">
          {/* Exact admission number lookup */}
          <div className="space-y-2 rounded-2xl border border-border bg-background p-4">
            <TextField
              id="admission-lookup"
              label="Add by admission number"
              placeholder="e.g. ADM-1005"
              value={admissionLookup}
              onChange={(e) => setAdmissionLookup(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  lookupByAdmission();
                }
              }}
            />
            <ActionButton intent="neutral" onClick={lookupByAdmission}>
              Find and select
            </ActionButton>
          </div>

          {/* Searchable multi-select list */}
          <div className="space-y-3">
            <TextField
              id="enroll-search"
              label="Select from your students"
              placeholder="Search name or admission number"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
            />

            {availableStudents.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-medium text-muted-foreground">
                  {selectedIds.length} selected
                </span>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={selectAllVisible}
                    className="font-semibold text-primary hover:underline"
                  >
                    Select all
                  </button>
                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={clearSelection}
                      className="font-semibold text-muted-foreground hover:text-foreground"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}

            {candidatesQuery.isLoading ? (
              <p className="py-4 text-base text-muted-foreground">Loading students...</p>
            ) : availableStudents.length === 0 ? (
              <p className="py-4 text-base text-muted-foreground">
                No more available students to select. Use admission number above or add a new student.
              </p>
            ) : (
              <ul className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {availableStudents.map((s) => {
                  const checked = selectedIds.includes(s.id);
                  return (
                    <li key={s.id}>
                      <label
                        className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 transition-colors ${
                          checked
                            ? "border-primary bg-primary-soft/60"
                            : "border-border bg-card hover:bg-secondary/50"
                        }`}
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleStudent(s.id)}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-base font-semibold text-foreground truncate">
                            {s.displayName}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            #{s.admissionNumber} • Grade {s.grade}
                          </p>
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-border pt-4">
            <p className="text-base text-muted-foreground mb-2">Need to add a brand-new student?</p>
            <ActionButton intent="neutral" asChild>
              <Link href={`/students?classId=${query.data?.class.id}`}>Open Students</Link>
            </ActionButton>
          </div>
        </div>
      </FormSheet>
    </div>
  );
}
