"use client";

import { StudentDetail } from "./StudentDetail";
import { studentDate } from "./StudentUI";

export interface StudentAnnouncement {
  id: string;
  title: string;
  body: string;
  publishAt?: string;
  createdAt?: string;
  date?: string;
  authorName?: string;
  authorRole?: string;
  audience?: string;
  pinned?: boolean;
}

export function NewsReaderSheet({ announcement, open, onOpenChange }: {
  announcement: StudentAnnouncement | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!announcement) return null;
  const date = studentDate(announcement.publishAt || announcement.createdAt || announcement.date);
  return (
    <StudentDetail title={announcement.title} description={[announcement.authorName, date].filter(Boolean).join(" · ")} open={open} onOpenChange={onOpenChange}>
      <p className="text-sm leading-7 break-words whitespace-pre-wrap sm:text-base">{announcement.body}</p>
    </StudentDetail>
  );
}
