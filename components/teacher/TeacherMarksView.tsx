"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { DataLoader } from "@/components/ui/data-loader";
import { useSearchParams } from "next/navigation";
import {
  TeacherHeading,
  TeacherSearch,
  TeacherStatus,
  TeacherViewSwitch,
  teacherActionNeutral,
  teacherCard,
  teacherCardFooter,
  teacherDate,
  teacherField,
  teacherPanel,
} from "./TeacherUI";

interface MarkRecord {
  id: string;
  assessmentId?: string;
  assessmentSlug?: string;
  title: string;
  date: string;
  subject: string;
  class: string;
  studentName: string;
  studentUsername: string;
  type: string;
  score: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  attendanceStatus?: string;
}

interface StudentItem {
  id: string;
  name: string;
  username: string;
  grade?: string;
  performanceScore?: number;
}

export function TeacherMarksView() {
  const classId = useSearchParams().get("classId") || "";
  return <TeacherMarksContent key={classId} classId={classId} />;
}

function TeacherMarksContent({ classId }: { classId: string }) {
  const { user, hasPermission } = useAuth();
  const [search, setSearch] = React.useState("");
  const [selectedClassId, setSelectedClassId] = React.useState(classId);
  const [selectedStudentId, setSelectedStudentId] = React.useState<string>("");
  const [typeTab, setTypeTab] = React.useState<string>("all");
  const [viewMode, setViewMode] = React.useState<"cards" | "table">("cards");

  const { data: classesData } = useQuery({
    queryKey: ["classes", user?.role, user?.centerId],
    queryFn: async () => {
      const res = await fetch("/api/v1/classes");
      if (!res.ok) return { data: [] };
      return res.json();
    },
  });

  const classesList: Array<{ id: string; name: string }> = classesData?.data || [];

  const { data: studentsData } = useQuery({
    queryKey: ["students", user?.role, user?.centerId, selectedClassId],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: "150" });
      if (selectedClassId) params.append("classId", selectedClassId);
      const res = await fetch(`/api/v1/students?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load students");
      return res.json();
    },
  });

  const studentsList: StudentItem[] = studentsData?.data || [];
  const activeStudentId = selectedStudentId || (studentsList.length > 0 ? studentsList[0].id : "");

  const { data: marksData, isLoading: loadingMarks, isError: marksError, refetch: refetchMarks } = useQuery({
    queryKey: ["marks", activeStudentId, selectedClassId],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (activeStudentId) params.append("studentId", activeStudentId);
      if (selectedClassId) params.append("classId", selectedClassId);
      const res = await fetch(`/api/v1/marks?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load marks");
      return res.json();
    },
    enabled: !!activeStudentId,
  });

  const marks: MarkRecord[] = marksData?.data || [];

  const filteredMarks = marks.filter((m) => {
    if (typeTab !== "all" && m.type?.toLowerCase() !== typeTab.toLowerCase()) {
      return false;
    }
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      m.title.toLowerCase().includes(q) ||
      m.subject.toLowerCase().includes(q) ||
      (m.studentName && m.studentName.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-5">
      <TeacherHeading
        title="Marks"
        action={
          hasPermission("marks.export") && (
            <button
              type="button"
              onClick={() => window.open("/api/v1/marks/export", "_blank")}
              className="inline-flex min-h-11 items-center rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted cursor-pointer"
            >
              Export CSV
            </button>
          )
        }
      />

      <section className={`${teacherPanel} space-y-3`} aria-label="Filter marks">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-medium">
            Class
            <select
              value={selectedClassId}
              onChange={(event) => {
                setSelectedClassId(event.target.value);
                setSelectedStudentId("");
              }}
              className={teacherField}
            >
              <option value="">All classes</option>
              {classesList.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Student
            <select
              value={activeStudentId}
              onChange={(event) => setSelectedStudentId(event.target.value)}
              className={teacherField}
            >
              {!studentsList.length && <option value="">No students</option>}
              {studentsList.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap flex-1 items-center gap-3">
            <TeacherSearch label="Find a test" value={search} onChange={setSearch} />
            <select
              aria-label="Test type"
              value={typeTab}
              onChange={(event) => setTypeTab(event.target.value)}
              className={`${teacherField} sm:w-auto`}
            >
              <option value="all">All types</option>
              <option value="exam">Exam</option>
              <option value="test">Test</option>
              <option value="mcq_quiz">Quiz</option>
              <option value="paper">Paper</option>
              <option value="assignment">Assignment</option>
            </select>
          </div>
          <TeacherViewSwitch value={viewMode} onChange={setViewMode} />
        </div>
      </section>

      {loadingMarks ? (
        <DataLoader text="Loading marks…" minHeight="min-h-[220px]" />
      ) : marksError ? (
        <TeacherStatus retry={() => void refetchMarks()}>Couldn’t load marks.</TeacherStatus>
      ) : filteredMarks.length === 0 ? (
        <TeacherStatus>
          {marks.length ? "No marks match your filters." : "No marks recorded for this student yet."}
        </TeacherStatus>
      ) : viewMode === "cards" ? (
        <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredMarks.map((m) => {
            const isAbsent = m.attendanceStatus === "absent";
            const examHref = m.assessmentSlug || m.assessmentId ? `/exams/${m.assessmentSlug || m.assessmentId}` : "/exams";
            const meta = [m.subject, m.class, teacherDate(m.date) || m.date].filter(Boolean).join(" · ");
            return (
              <li key={m.id} className={teacherCard}>
                <div>
                  <h2 className="text-base font-bold text-foreground break-words">{m.title}</h2>
                  {meta && <p className="mt-1 text-sm text-muted-foreground break-words">{meta}</p>}
                  <p className="mt-2.5 text-sm font-semibold tabular-nums">
                    {isAbsent ? (
                      <span className="text-destructive">Absent</span>
                    ) : (
                      <>
                        <span className="text-foreground">{m.score} / {m.totalMarks}</span>
                        <span className="text-muted-foreground"> · {m.percentage}%</span>
                        {m.grade && <span className="text-success"> · Grade {m.grade}</span>}
                      </>
                    )}
                  </p>
                </div>

                <div className={teacherCardFooter}>
                  <Link href={examHref} className={teacherActionNeutral}>
                    View test
                  </Link>
                  {m.studentUsername && (
                    <Link href={`/students/${m.studentUsername}?tab=marks`} className={teacherActionNeutral}>
                      Student
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="bg-background border border-border rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-border bg-card text-muted-foreground font-semibold">
                <tr>
                  <th className="py-3 px-4">Test</th>
                  <th className="py-3 px-4">Subject &amp; Class</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Marks</th>
                  <th className="py-3 px-4 text-right">%</th>
                  <th className="py-3 px-4">Grade</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredMarks.map((m) => {
                  const examHref = m.assessmentSlug || m.assessmentId ? `/exams/${m.assessmentSlug || m.assessmentId}` : "/exams";
                  return (
                    <tr key={m.id} className="hover:bg-card transition-colors">
                      <td className="py-3 px-4 font-semibold text-foreground break-words">
                        {m.title}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {[m.subject, m.class].filter(Boolean).join(" · ")}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                        {teacherDate(m.date) || m.date}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap">
                        {m.attendanceStatus === "absent" ? "Absent" : `${m.score} / ${m.totalMarks}`}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-primary tabular-nums whitespace-nowrap">
                        {m.attendanceStatus === "absent" ? "—" : `${m.percentage}%`}
                      </td>
                      <td className="py-3 px-4 font-semibold">
                        {m.grade || "—"}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <Link href={examHref} className={teacherActionNeutral}>
                          View test
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
