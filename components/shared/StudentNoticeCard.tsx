"use client";

import Link from "next/link";
import { useState } from "react";
import { useNoticeRead } from "@/components/layout/StudentUpdates";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatLocalDate } from "@/lib/format";
import { ActionButton } from "./ActionButton";
import { DataCard, StatusText } from "./DataCard";

interface StudentNotice {
  id: string;
  title: string;
  body: string;
  scope: string;
  publishedAt?: string;
  isRead?: boolean;
  resultAssessmentId?: string;
}

export function StudentNoticeCard({ notice }: { notice: StudentNotice }) {
  const [open, setOpen] = useState(false);
  const { unread, markRead } = useNoticeRead(notice.id, notice.isRead);
  const marksLink = notice.resultAssessmentId && (
    <ActionButton asChild intent="primary">
      <Link href={`/marks?assessmentId=${notice.resultAssessmentId}`} onClick={markRead}>
        View marks
      </Link>
    </ActionButton>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DataCard
        className="relative"
        title={notice.title}
        meta={<span className="line-clamp-2">{notice.body}</span>}
        highlight={notice.publishedAt && formatLocalDate(notice.publishedAt)}
        status={<>
          {unread && <span className="rounded-full bg-destructive px-3 py-1 text-sm font-semibold text-destructive-foreground">New</span>}
          <StatusText tone="info">{notice.scope}</StatusText>
        </>}
        actions={marksLink && <div className="relative">{marksLink}</div>}
      >
        <button type="button" aria-label={`Open notice: ${notice.title}`} aria-haspopup="dialog"
          className="absolute inset-0 cursor-pointer rounded-[20px] focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => { setOpen(true); markRead(); }} />
      </DataCard>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogTitle className="break-words pr-10 text-xl">{notice.title}</DialogTitle>
        <DialogDescription className="whitespace-pre-wrap break-words text-base">{notice.body}</DialogDescription>
        {marksLink}
      </DialogContent>
    </Dialog>
  );
}
