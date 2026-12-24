"use client";

import Image from "next/image";
import { useAuth } from "@/hooks/useAuth";
import { StudentLink, StudentPageTitle, StudentStatus, studentDate, studentPanel } from "./StudentUI";
import { useStudentHome, useStudentMarks, useStudentNotices } from "./student-queries";

function scheduleTime(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  if (!time || !Number.isFinite(hours) || !Number.isFinite(minutes)) return "";
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}

export function StudentHomeView() {
  const { user } = useAuth();
  const schedule = useStudentHome();
  const marks = useStudentMarks();
  const notices = useStudentNotices();
  const latestMark = marks.data?.[0];
  const notice = notices.data?.[0];
  const [next, ...later] = schedule.data?.nextUp ?? [];
  const firstName = user?.name.trim().split(/\s+/)[0];

  return (
    <>
      <StudentPageTitle>{firstName ? `Hi, ${firstName}` : "Home"}</StudentPageTitle>
      <div className="space-y-4 sm:space-y-5">
        <section className="relative overflow-hidden rounded-3xl border bg-secondary px-5 py-6 sm:px-8 sm:py-7" aria-labelledby="next-up">
          <div className="relative z-10 min-w-0 sm:max-w-[65%]">
            <h2 id="next-up" className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary">
              {next?.kind === "class" ? "Next class" : next ? "Next test" : "Up next"}
            </h2>
            {schedule.isPending ? <StudentStatus text="Loading your schedule…" /> : schedule.isError ? (
              <StudentStatus text="Couldn’t load your schedule." retry={() => void schedule.refetch()} />
            ) : next ? (
              <>
                <p className="text-2xl font-bold tracking-tight break-words sm:text-3xl">{next.title}</p>
                <p className="mt-2 text-sm font-medium text-secondary-foreground">
                  {next.date === schedule.data?.today ? "Today" : studentDate(next.date)}
                  {next.time ? ` · ${scheduleTime(next.time)}` : ""}
                </p>
              </>
            ) : <p className="text-lg font-semibold">No classes or tests coming up.</p>}
          </div>
          <div className="pointer-events-none absolute inset-y-2 right-5 hidden w-[29%] sm:block">
            <Image src="/images/class.webp" alt="" fill sizes="240px" className="object-contain" />
          </div>
        </section>

        <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
          <section className={`${studentPanel} flex flex-col justify-between gap-3`} aria-labelledby="latest-mark">
            <div>
              <h2 id="latest-mark" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Latest mark</h2>
              {marks.isPending ? <StudentStatus text="Loading marks…" /> : marks.isError ? (
                <StudentStatus text="Couldn’t load your marks." retry={() => void marks.refetch()} />
              ) : latestMark ? (
                <>
                  <p className="text-base font-bold break-words">{latestMark.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{[latestMark.subject, studentDate(latestMark.date)].filter(Boolean).join(" · ")}</p>
                  <p className="mt-3 text-2xl font-bold tracking-tight text-success tabular-nums">
                    {latestMark.attendanceStatus === "absent"
                      ? "Absent"
                      : (
                        <>
                          {latestMark.score} <span className="text-base font-medium text-muted-foreground">/ {latestMark.totalMarks}</span>
                          {Number.isFinite(latestMark.percentage) ? <span className="ml-2 text-sm font-semibold text-foreground">({latestMark.percentage}%{latestMark.grade ? ` · ${latestMark.grade}` : ""})</span> : null}
                        </>
                      )}
                  </p>
                </>
              ) : <StudentStatus text="No marks yet." />}
            </div>
            {latestMark && (
              <div className="border-t pt-3">
                <StudentLink href="/marks">View marks</StudentLink>
              </div>
            )}
          </section>

          <section className={`${studentPanel} flex flex-col justify-between gap-3`} aria-labelledby="latest-notice">
            <div>
              <h2 id="latest-notice" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {notice?.pinned ? "Pinned notice" : "Latest notice"}
              </h2>
              {notices.isPending ? <StudentStatus text="Loading notices…" /> : notices.isError ? (
                <StudentStatus text="Couldn’t load notices." retry={() => void notices.refetch()} />
              ) : notice ? (
                <>
                  <p className="text-base font-bold break-words">{notice.title}</p>
                  <p className="mt-1 line-clamp-2 text-sm leading-relaxed break-words text-muted-foreground">{notice.body}</p>
                </>
              ) : <StudentStatus text="No notices yet." />}
            </div>
            {notice && (
              <div className="border-t pt-3">
                <StudentLink href={`/announcements?notice=${encodeURIComponent(notice.id)}`}>Read notice</StudentLink>
              </div>
            )}
          </section>
        </div>

        {later.length > 0 && (
          <details className={studentPanel}>
            <summary className="cursor-pointer py-1 font-semibold">Upcoming schedule ({later.length})</summary>
            <ul className="mt-2 divide-y">
              {later.map((item, index) => (
                <li key={`${item.id}-${index}`} className="grid gap-1 py-3 text-sm sm:grid-cols-[1fr_auto]">
                  <span className="font-medium break-words">{item.title}</span>
                  <span className="text-muted-foreground">{item.date === schedule.data?.today ? "Today" : studentDate(item.date)}{item.time && ` · ${scheduleTime(item.time)}`}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </>
  );
}
