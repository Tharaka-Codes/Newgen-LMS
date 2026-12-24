"use client";

import { useState } from "react";
import { MarkDetailSheet, type StudentMarkItem } from "./MarkDetailSheet";
import { StudentLink, StudentStatus, studentDate, studentInput } from "./StudentUI";
import { useStudentMarks } from "./student-queries";

export function StudentMarksView() {
  const marks = useStudentMarks();
  const [subject, setSubject] = useState("");
  const [search, setSearch] = useState("");
  const [activeMark, setActiveMark] = useState<StudentMarkItem | null>(null);
  const allMarks = marks.data ?? [];
  const subjects = [...new Set(allMarks.map((mark) => mark.subject).filter(Boolean))].sort();
  const term = search.trim().toLowerCase();
  const visible = allMarks.filter((mark) =>
    (!subject || mark.subject === subject) && `${mark.title} ${mark.subject} ${mark.class || ""}`.toLowerCase().includes(term),
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 sm:mb-7">
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight break-words sm:text-4xl">Marks</h1>
        <StudentLink href="/analysis">Progress &amp; attendance</StudentLink>
      </div>
      {marks.isPending ? <StudentStatus text="Loading marks…" /> : marks.isError ? (
        <StudentStatus text="Couldn’t load your marks." retry={() => void marks.refetch()} />
      ) : allMarks.length === 0 ? <StudentStatus text="No marks yet." /> : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
            <label className="block">
              <span className="sr-only">Search tests</span>
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search test or subject" className={studentInput} />
            </label>
            {subjects.length > 1 && (
              <label className="block">
                <span className="sr-only">Filter by subject</span>
                <select aria-label="Filter by subject" value={subject} onChange={(event) => setSubject(event.target.value)} className={studentInput}>
                  <option value="">All subjects</option>
                  {subjects.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
            )}
          </div>
          {visible.length === 0 ? <StudentStatus text="No marks match your search." /> : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {visible.map((mark) => {
                const isAbsent = mark.attendanceStatus === "absent";
                const meta = [mark.subject, mark.class, studentDate(mark.date)].filter(Boolean).join(" · ");
                return (
                  <li key={mark.id} className="flex flex-col justify-between gap-3 rounded-2xl border bg-background p-4 sm:p-5">
                    <div>
                      <h2 className="text-base font-bold break-words">{mark.title}</h2>
                      {meta && <p className="mt-1 text-xs text-muted-foreground break-words sm:text-sm">{meta}</p>}
                      <p className="mt-2.5 text-sm font-semibold tabular-nums">
                        {isAbsent ? (
                          <span className="text-destructive">Absent</span>
                        ) : (
                          <>
                            <span className="text-foreground">{mark.score} / {mark.totalMarks}</span>
                            {Number.isFinite(mark.percentage) && (
                              <span className="text-muted-foreground"> · {mark.percentage}%</span>
                            )}
                            {mark.grade && (
                              <span className="text-success"> · Grade {mark.grade}</span>
                            )}
                          </>
                        )}
                      </p>
                    </div>
                    <div className="border-t pt-3 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setActiveMark(mark)}
                        className="inline-flex min-h-9 items-center text-sm font-semibold text-foreground hover:text-primary hover:underline cursor-pointer"
                      >
                        View details
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      <MarkDetailSheet mark={activeMark} open={!!activeMark} onOpenChange={(open) => { if (!open) setActiveMark(null); }} />
    </>
  );
}
