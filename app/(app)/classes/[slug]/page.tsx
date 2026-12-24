"use client";

import * as React from "react";
import Link from "next/link";
import { TeacherHeading, TeacherLink, teacherDate, teacherTime } from "@/components/teacher/TeacherUI";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import {
  BookOpen,
  Users,
  UserCheck,
  FileCheck,
  Bell,
  Plus,
  AlertCircle,
  Search,
} from "lucide-react";
import { SmartBackButton } from "@/components/shared/BackNavigation";
import { Button } from "@/components/ui/button";
import { DataLoader } from "@/components/ui/data-loader";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const TABS = [
  { id: "overview", label: "Overview", icon: BookOpen },
  { id: "students", label: "Students", icon: Users },
  { id: "staff", label: "Staff", icon: UserCheck },
  { id: "exams", label: "Tests", icon: FileCheck },
  { id: "announcements", label: "Announcements", icon: Bell },
] as const;

type TabType = (typeof TABS)[number]["id"];

export default function ClassDetailsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="space-y-6 animate-pulse">
          <div className="h-44 bg-muted/60 rounded-3xl" />
          <div className="h-12 bg-muted/40 rounded-2xl w-full max-w-96" />
          <div className="h-64 bg-card rounded-3xl border border-border" />
        </div>
      }
    >
      <ClassDetailsContent />
    </React.Suspense>
  );
}

function ClassDetailsContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user, hasPermission, hasAnyPermission } = useAuth();

  const slugParam = (params?.slug as string) || "";
  const currentTab = (searchParams?.get("tab") as TabType) || "overview";

  const setTab = (tab: TabType) => {
    const sp = new URLSearchParams(searchParams?.toString() || "");
    sp.set("tab", tab);
    router.replace(`/classes/${slugParam}?${sp.toString()}`);
  };

  // Fetch Class Details
  const { data: classData, isLoading, error } = useQuery({
    queryKey: ["class-details", slugParam],
    queryFn: async () => {
      const res = await fetch(`/api/v1/classes/${slugParam}`);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error?.message || "Failed to load class");
      }
      return res.json();
    },
    enabled: !!slugParam,
  });

  const rawData = classData?.data;
  const cls = rawData?.class || rawData;

  // If accessed by Mongo ID and document has a slug, redirect to canonical slug
  React.useEffect(() => {
    if (cls?.slug && slugParam !== cls.slug) {
      const sp = searchParams?.toString();
      router.replace(`/classes/${cls.slug}${sp ? `?${sp}` : ""}`);
    }
  }, [cls?.slug, slugParam, router, searchParams]);

  // Fetch Available Students to Enroll
  const [enrollModalOpen, setEnrollModalOpen] = React.useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = React.useState<string[]>([]);
  const [studentSearch, setStudentSearch] = React.useState("");

  const { data: allStudentsData, isLoading: allStudentsLoading } = useQuery({
    queryKey: ["all-students-picker", user?.centerId],
    queryFn: async () => {
      const res = await fetch("/api/v1/students?limit=200");
      if (!res.ok) return { data: [] };
      return res.json();
    },
    enabled: enrollModalOpen,
  });

  // Fetch Available Staff for Assignment
  const [staffModalOpen, setStaffModalOpen] = React.useState(false);
  const [selectedStaffId, setSelectedStaffId] = React.useState("");

  const { data: allStaffData, isLoading: allStaffLoading } = useQuery({
    queryKey: ["all-staff-picker", user?.centerId],
    queryFn: async () => {
      const res = await fetch("/api/v1/staff?limit=100");
      if (!res.ok) return { data: [] };
      return res.json();
    },
    enabled: staffModalOpen,
  });

  // Enroll Mutation
  const enrollMutation = useMutation({
    mutationFn: async (studentIds: string[]) => {
      const res = await fetch(`/api/v1/classes/${cls.id}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentIds }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message || "Failed to enroll students");
      }
      return res.json();
    },
    onSuccess: (data) => {
      toast.success(data.data?.message || "Students enrolled successfully");
      queryClient.invalidateQueries({ queryKey: ["class-details", slugParam] });
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      setEnrollModalOpen(false);
      setSelectedStudentIds([]);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  // Remove Student Mutation
  const [studentToRemove, setStudentToRemove] = React.useState<{ id: string; name: string } | null>(null);
  const removeStudentMutation = useMutation({
    mutationFn: async (studentId: string) => {
      const res = await fetch(`/api/v1/classes/${cls.id}/students`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentIds: [studentId] }),
      });
      if (!res.ok) throw new Error("Failed to remove student");
      return res.json();
    },
    onSuccess: () => {
      toast.success("Student removed from class");
      queryClient.invalidateQueries({ queryKey: ["class-details", slugParam] });
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      setStudentToRemove(null);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  // Assign Staff Mutation
  const assignStaffMutation = useMutation({
    mutationFn: async (staffId: string) => {
      const res = await fetch(`/api/v1/classes/${cls.id}/staff`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message || "Failed to assign staff");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success("Staff member assigned to class");
      queryClient.invalidateQueries({ queryKey: ["class-details", slugParam] });
      setStaffModalOpen(false);
      setSelectedStaffId("");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  // Unassign Staff Mutation
  const [staffToUnassign, setStaffToUnassign] = React.useState<{ id: string; name: string } | null>(null);
  const unassignStaffMutation = useMutation({
    mutationFn: async (staffId: string) => {
      const res = await fetch(`/api/v1/classes/${cls.id}/staff`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffId }),
      });
      if (!res.ok) throw new Error("Failed to unassign staff");
      return res.json();
    },
    onSuccess: () => {
      toast.success("Staff member unassigned");
      queryClient.invalidateQueries({ queryKey: ["class-details", slugParam] });
      setStaffToUnassign(null);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-44 bg-muted/60 rounded-3xl" />
        <div className="h-12 bg-muted/40 rounded-2xl w-full max-w-96" />
        <div className="h-64 bg-card rounded-3xl border border-border" />
      </div>
    );
  }

  if (error || !cls) {
    return (
      <div className="bg-card border border-border rounded-3xl p-5 sm:p-8 text-center space-y-4">
        <AlertCircle className="size-12 text-destructive mx-auto" />
        <h2 className="text-xl font-black text-foreground">Class Not Found</h2>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          {error instanceof Error ? error.message : "The class you are looking for does not exist or you do not have permission to view it."}
        </p>
        <SmartBackButton
          fallbackHref="/classes"
          fallbackLabel="Back to Classes"
          variant="button"
        />
      </div>
    );
  }

  const enrolledStudents = rawData?.students || [];
  const assignedStaff = rawData?.staff || cls?.assignedStaff || [];
  const assessments = rawData?.assessments || cls?.assessments || [];
  const announcements = rawData?.announcements || cls?.announcements || [];

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      {/* Back Link */}
      <div>
        <SmartBackButton
          fallbackHref="/classes"
          fallbackLabel="Back to Classes"
          className="text-muted-foreground hover:text-foreground"
        />
      </div>

        <section className="space-y-2 rounded-3xl border bg-secondary p-5 sm:p-7">
          <TeacherHeading title={cls.name} subtitle={[cls.subject || cls.subjectName, `${cls.enrolledCount ?? enrolledStudents.length} students`].filter(Boolean).join(" · ")} />
          <div className="flex flex-wrap items-center gap-x-4">
            {hasAnyPermission(["attendance.view", "attendance.mark", "attendance.create"]) && <TeacherLink href={`/attendance?classId=${cls.id || rawData?.id || slugParam}`}>Attendance</TeacherLink>}
            {hasPermission("marks.view") && <TeacherLink href={`/marks?classId=${cls.id || rawData?.id || slugParam}`}>Marks</TeacherLink>}
          </div>
        </section>


      {/* Tabs Navigation */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border bg-card p-1.5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setTab(tab.id)}
              aria-pressed={isActive}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0",
                isActive
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/60"
              )}
            >
              <Icon className="size-4" />
              <span>{tab.id === "exams" ? "Tests" : tab.id === "announcements" ? "Notices" : tab.label}</span>
              {tab.id === "students" && (
                <span className={cn("px-1.5 py-0.5 rounded-full text-[10px]", isActive ? "bg-primary-foreground/20 text-primary-foreground" : "bg-secondary text-muted-foreground")}>
                  {enrolledStudents.length}
                </span>
              )}
              {tab.id === "staff" && (
                <span className={cn("px-1.5 py-0.5 rounded-full text-[10px]", isActive ? "bg-primary-foreground/20 text-primary-foreground" : "bg-secondary text-muted-foreground")}>
                  {assignedStaff.length}
                </span>
              )}
              {tab.id === "exams" && (
                <span className={cn("px-1.5 py-0.5 rounded-full text-[10px]", isActive ? "bg-primary-foreground/20 text-primary-foreground" : "bg-secondary text-muted-foreground")}>
                  {assessments.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Overview */}
      {currentTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-xs space-y-4">
              <h3 className="text-base font-extrabold text-foreground">Schedule</h3>
              {cls.schedule?.type === "regular" && cls.schedule.regular ? (
                <div className="p-4 rounded-2xl bg-secondary/50 border border-border space-y-1.5">
                  <div className="text-sm font-bold text-foreground">
                    {cls.schedule.regular.daysOfWeek?.map((day: number) => WEEKDAYS[day]).join(", ") || "No days set"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {teacherTime(cls.schedule.regular.startTime)} – {teacherTime(cls.schedule.regular.endTime)}
                  </div>
                </div>
              ) : cls.schedule?.type === "special" && cls.schedule.special?.sessions ? (
                <div className="space-y-2">
                  {cls.schedule.special.sessions.map((sess: { date: string; startTime: string; endTime: string }, idx: number) => (
                    <div key={idx} className="p-3 rounded-xl bg-secondary/40 border border-border flex items-center justify-between text-xs">
                      <span className="font-bold text-foreground">{teacherDate(sess.date)}</span>
                      <span className="text-muted-foreground">{teacherTime(sess.startTime)} – {teacherTime(sess.endTime)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No timetable details specified.</p>
              )}
            </div>

            <div className="bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-foreground">Recent tests</h3>
                <Button variant="ghost" size="sm" onClick={() => setTab("exams")} className="text-xs font-bold text-primary">
                  View All
                </Button>
              </div>
              {assessments.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4">No tests yet.</p>
              ) : (
                <div className="divide-y divide-border/60">
                  {assessments.slice(0, 3).map((a: { id: string; title: string; slug?: string; scheduledAt?: string; date?: string; status: string }) => (
                    <div key={a.id} className="py-3 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold text-foreground">{a.title}</p>
                        <p className="text-xs text-muted-foreground">{teacherDate(a.date || a.scheduledAt) || "Date pending"}</p>
                      </div>
                      <Link
                        href={`/exams/${a.slug || a.id}`}
                        className="text-xs font-bold text-primary hover:underline"
                      >
                        View
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-card border border-border rounded-3xl p-6 shadow-xs space-y-4">
              <h3 className="text-base font-extrabold text-foreground">Class Statistics</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 rounded-2xl bg-secondary/40">
                  <span className="text-xs font-semibold text-muted-foreground">Capacity</span>
                  <span className="text-sm font-black text-foreground">{cls.capacity} seats</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-2xl bg-secondary/40">
                  <span className="text-xs font-semibold text-muted-foreground">Enrolled Students</span>
                  <span className="text-sm font-black text-primary">{enrolledStudents.length}</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-2xl bg-secondary/40">
                  <span className="text-xs font-semibold text-muted-foreground">Assigned Staff</span>
                  <span className="text-sm font-black text-foreground">{assignedStaff.length}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Students */}
      {currentTab === "students" && (
        <div className="bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border/60">
            <div>
              <h3 className="text-base font-extrabold text-foreground">Enrolled Students</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Manage student enrollment for this class.
              </p>
            </div>
            <Button
              variant="success"
              onClick={() => setEnrollModalOpen(true)}
              className="rounded-full font-semibold text-xs"
            >
              <Plus className="size-3.5 mr-1.5" />
              Enrol students
            </Button>
          </div>

          {isLoading ? (
            <DataLoader text="Loading enrolled students..." minHeight="min-h-[180px]" />
          ) : enrolledStudents.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground space-y-3">
              <Users className="size-10 mx-auto opacity-30 text-primary" />
              <p className="text-sm font-bold text-foreground">No students enrolled yet</p>
              <p className="text-xs">Click the Enroll Students button to add students to this class.</p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {enrolledStudents.map((st: { id: string; studentId: string; name: string; username: string; grade?: string; admissionNo?: string; enrolledAt: string }) => (
                <div key={st.id || st.studentId} className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <Link
                      href={`/students/${st.username}`}
                      className="text-sm font-bold text-foreground hover:text-primary hover:underline"
                    >
                      {st.name}
                    </Link>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      @{st.username} • Adm: {st.admissionNo || "-"} • Grade: {st.grade || "-"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStudentToRemove({ id: st.studentId || st.id, name: st.name })}
                      className="text-xs font-semibold text-destructive hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Staff */}
      {currentTab === "staff" && (
        <div className="bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border/60">
            <div>
              <h3 className="text-base font-extrabold text-foreground">Assigned Staff Members</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Staff members assigned to assist with evaluation and coordination for this class.
              </p>
            </div>
            <Button
              variant="success"
              onClick={() => setStaffModalOpen(true)}
              className="rounded-full font-semibold text-xs"
            >
              <Plus className="size-3.5 mr-1.5" />
              Assign staff
            </Button>
          </div>

          {assignedStaff.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground space-y-3">
              <UserCheck className="size-10 mx-auto opacity-30 text-primary" />
              <p className="text-sm font-bold text-foreground">No staff members assigned</p>
              <p className="text-xs">Assign coordinators or evaluators to help manage this class.</p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {assignedStaff.map((st: { id: string; name: string; username: string; title?: string; position?: string }) => (
                <div key={st.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <Link
                      href={`/staff/${st.username}`}
                      className="text-sm font-bold text-foreground hover:text-primary hover:underline"
                    >
                      {st.name}
                    </Link>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      @{st.username} • {st.title || "Staff"} • {st.position || "Coordinator"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStaffToUnassign({ id: st.id, name: st.name })}
                    className="text-xs font-semibold text-destructive hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Tests */}
      {currentTab === "exams" && (
        <div className="bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border/60">
            <div>
              <h3 className="text-base font-extrabold text-foreground">Class Tests</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                All term exams and weekly assessments conducted for this class.
              </p>
            </div>
            <Link
              href="/exams"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-success text-primary-foreground font-semibold text-xs hover:bg-success/90"
            >
              <Plus className="size-3.5" />
              <span>Add test</span>
            </Link>
          </div>

          {assessments.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground space-y-3">
              <FileCheck className="size-10 mx-auto opacity-30 text-primary" />
              <p className="text-sm font-bold text-foreground">No assessments scheduled yet</p>
              <p className="text-xs">Schedule an assessment to track marks for this class.</p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {assessments.map((a: { id: string; title: string; slug?: string; scheduledAt?: string; date?: string; status: string; totalMarks?: number; passMark?: number; type?: string }) => (
                <div key={a.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-secondary text-primary border border-border">
                        {a.type || "exam"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {teacherDate(a.date || a.scheduledAt) || "Date pending"}
                      </span>
                    </div>
                    <Link
                      href={`/exams/${a.slug || a.id}`}
                      className="text-base font-bold text-foreground hover:text-primary hover:underline"
                    >
                      {a.title}
                    </Link>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Total Marks: {a.totalMarks || 100} • Pass: {a.passMark || 40}
                    </p>
                  </div>
                  <Link
                    href={`/exams/${a.slug || a.id}?tab=results`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-secondary text-foreground hover:bg-primary hover:text-primary-foreground transition-colors text-xs font-bold"
                  >
                    <span>Results</span>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 5: Announcements */}
      {currentTab === "announcements" && (
        <div className="bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-xs space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-border/60">
            <div>
              <h3 className="text-base font-extrabold text-foreground">Class Announcements</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Announcements broadcast to students in this class.
              </p>
            </div>
            <Link
              href="/announcements"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-success text-primary-foreground font-semibold text-xs hover:bg-success/90"
            >
              <Plus className="size-3.5" />
              <span>Post notice</span>
            </Link>
          </div>

          {announcements.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground space-y-3">
              <Bell className="size-10 mx-auto opacity-30 text-primary" />
              <p className="text-sm font-bold text-foreground">No announcements posted for this class yet</p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {announcements.map((an: { id: string; title: string; content: string; createdAt: string }) => (
                <div key={an.id} className="py-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-foreground">{an.title}</h4>
                    <span className="text-xs text-muted-foreground">{new Date(an.createdAt).toLocaleDateString()}</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{an.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Enroll Student Dialog (Multi-select picker) */}
      <Dialog open={enrollModalOpen} onOpenChange={setEnrollModalOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-foreground">Enroll Students</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="relative">
              <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search students..."
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="max-h-60 overflow-y-auto divide-y divide-border/50 border border-border rounded-2xl p-2">
              {allStudentsLoading ? (
                <DataLoader text="Loading students..." minHeight="min-h-[140px]" />
              ) : (() => {
                const available = ((allStudentsData?.data || []) as Array<{ id: string; name: string; username: string; grade?: string }>)
                  .filter((s) => !enrolledStudents.some((es: { studentId: string }) => es.studentId === s.id))
                  .filter((s) => !studentSearch || s.name.toLowerCase().includes(studentSearch.toLowerCase()) || s.username.toLowerCase().includes(studentSearch.toLowerCase()));
                if (available.length === 0) {
                  return (
                    <p className="text-xs text-muted-foreground py-6 text-center">
                      No eligible students found to enroll.
                    </p>
                  );
                }
                return available.map((s) => {
                  const isChecked = selectedStudentIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className="flex items-center gap-3 p-2 hover:bg-secondary/40 rounded-xl cursor-pointer text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {
                          setSelectedStudentIds((prev) =>
                            prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                          );
                        }}
                        className="rounded text-primary focus:ring-primary"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-foreground truncate">{s.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">@{s.username} • {s.grade || "Grade -"}</p>
                      </div>
                    </label>
                  );
                });
              })()}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setEnrollModalOpen(false)} className="rounded-full text-xs">
              Cancel
            </Button>
            <Button
              variant="success"
              onClick={() => enrollMutation.mutate(selectedStudentIds)}
              disabled={selectedStudentIds.length === 0 || enrollMutation.isPending}
              className="rounded-full text-xs font-semibold"
            >
              Enrol ({selectedStudentIds.length})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Assign Staff Dialog */}
      <Dialog open={staffModalOpen} onOpenChange={setStaffModalOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-foreground">Assign Staff Member</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="max-h-60 overflow-y-auto divide-y divide-border/50 border border-border rounded-2xl p-2">
              {allStaffLoading ? (
                <DataLoader text="Loading staff members..." minHeight="min-h-[140px]" />
              ) : (() => {
                const available = ((allStaffData?.data || []) as Array<{ id: string; name: string; username: string; title?: string }>)
                  .filter((s) => !assignedStaff.some((as: { id: string }) => as.id === s.id));
                if (available.length === 0) {
                  return (
                    <p className="text-xs text-muted-foreground py-6 text-center">
                      No additional staff members available to assign.
                    </p>
                  );
                }
                return available.map((s) => (
                  <label
                    key={s.id}
                    className="flex items-center gap-3 p-2 hover:bg-secondary/40 rounded-xl cursor-pointer text-xs"
                  >
                    <input
                      type="radio"
                      name="staffSelection"
                      checked={selectedStaffId === s.id}
                      onChange={() => setSelectedStaffId(s.id)}
                      className="text-primary focus:ring-primary"
                    />
                    <div>
                      <p className="font-bold text-foreground">{s.name}</p>
                      <p className="text-[10px] text-muted-foreground">@{s.username} • {s.title || "Staff"}</p>
                    </div>
                  </label>
                ));
              })()}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setStaffModalOpen(false)} className="rounded-full text-xs">
              Cancel
            </Button>
            <Button
              variant="success"
              onClick={() => assignStaffMutation.mutate(selectedStaffId)}
              disabled={!selectedStaffId || assignStaffMutation.isPending}
              className="rounded-full text-xs font-semibold"
            >
              Assign staff
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove Student Confirmation */}
      <ConfirmDialog
        open={!!studentToRemove}
        onOpenChange={(open) => { if (!open) setStudentToRemove(null); }}
        title="Remove Student from Class"
        description={`Are you sure you want to remove ${studentToRemove?.name} from this class? Their enrollment will be marked as left.`}
        confirmLabel="Remove Student"
        isDestructive={true}
        onConfirm={() => {
          if (studentToRemove) removeStudentMutation.mutate(studentToRemove.id);
        }}
      />

      {/* Unassign Staff Confirmation */}
      <ConfirmDialog
        open={!!staffToUnassign}
        onOpenChange={(open) => { if (!open) setStaffToUnassign(null); }}
        title="Unassign Staff Member"
        description={`Are you sure you want to unassign ${staffToUnassign?.name} from this class?`}
        confirmLabel="Unassign Staff"
        isDestructive={true}
        onConfirm={() => {
          if (staffToUnassign) unassignStaffMutation.mutate(staffToUnassign.id);
        }}
      />
    </div>
  );
}
