"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { NewsReaderSheet } from "./NewsReaderSheet";
import { StudentPageTitle, StudentStatus, studentDate, studentInput } from "./StudentUI";
import { useStudentNotices } from "./student-queries";

export function StudentAnnouncementsView() {
  const notices = useStudentNotices();
  const noticeId = useSearchParams().get("notice");
  const [search, setSearch] = useState("");
  const allNotices = notices.data ?? [];
  const activeNotice = allNotices.find((notice) => notice.id === noticeId) ?? null;
  const term = search.trim().toLowerCase();
  const visible = allNotices.filter((notice) => `${notice.title} ${notice.body}`.toLowerCase().includes(term));

  function selectNotice(id?: string) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("notice", id);
    else url.searchParams.delete("notice");
    window.history.replaceState(null, "", url);
  }

  return (
    <>
      <StudentPageTitle>Notices</StudentPageTitle>
      {notices.isPending ? <StudentStatus text="Loading notices…" /> : notices.isError ? (
        <StudentStatus text="Couldn’t load notices." retry={() => void notices.refetch()} />
      ) : (
        <div className="space-y-4">
          {noticeId && !activeNotice && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-2.5">
              <p className="text-sm text-muted-foreground">This notice is no longer available.</p>
              <button type="button" onClick={() => selectNotice()} className="min-h-9 text-sm font-semibold text-primary hover:underline cursor-pointer">Dismiss</button>
            </div>
          )}
          {allNotices.length > 0 && (
            <label className="block max-w-md">
              <span className="sr-only">Search notices</span>
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search notices" className={studentInput} />
            </label>
          )}
          {visible.length === 0 ? <StudentStatus text={allNotices.length ? "No notices match your search." : "No notices yet."} /> : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {visible.map((notice) => {
                const date = studentDate(notice.publishAt || notice.createdAt || notice.date);
                return (
                  <li key={notice.id} className="flex flex-col justify-between gap-3 rounded-2xl border bg-background p-4 sm:p-5">
                    <div>
                      <h2 className="text-base font-bold break-words">{notice.title}</h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {[notice.pinned ? "Pinned" : null, notice.authorName, date].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed break-words text-muted-foreground">{notice.body}</p>
                    </div>
                    <div className="border-t pt-3">
                      <button
                        type="button"
                        onClick={() => selectNotice(notice.id)}
                        className="inline-flex min-h-9 items-center text-sm font-semibold text-foreground hover:text-primary hover:underline cursor-pointer"
                      >
                        Read notice
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      <NewsReaderSheet announcement={activeNotice} open={!!activeNotice} onOpenChange={(open) => { if (!open) selectNotice(); }} />
    </>
  );
}
