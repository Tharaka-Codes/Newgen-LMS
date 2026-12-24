"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { adminItem, adminSections } from "@/components/admin/admin-navigation";
import { Bell, BookMarked, ChartNoAxesCombined, ChevronRight, ClipboardCheck, Settings, Trophy, UserRoundCheck, Users } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { TeacherHeading, TeacherLink, teacherPanel } from "@/components/teacher/TeacherUI";
import type { Permission } from "@/core/rbac/permissions";

const groups = [
  {
    title: "School work",
    links: [
      { title: "Marks", href: "/marks", icon: ClipboardCheck, permission: "marks.view" },
      { title: "Reports", href: "/analysis", icon: ChartNoAxesCombined, permission: "analysis.viewStudents" },
      { title: "Notices", href: "/announcements", icon: Bell, permission: "announcements.view" },
      { title: "Subjects", href: "/subjects", icon: BookMarked, permission: "subjects.view" },
    ],
  },
  {
    title: "People and settings",
    links: [
      { title: "Students", href: "/students", icon: Users, permission: "students.view" },
      { title: "Staff", href: "/staff", icon: UserRoundCheck, permission: "staff.view" },
      { title: "Leaderboard", href: "/leaderboard", icon: Trophy, permission: "leaderboard.view" },
      { title: "My profile", href: "/settings", icon: Settings, permission: "account.update" },
    ],
  },
] satisfies Array<{ title: string; links: Array<{ title: string; href: string; icon: typeof Bell; permission: Permission }> }>;

function MoreContent() {
  const section = useSearchParams().get("section") || "";
  const { user, hasPermission } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;
  const isAdmin = user.role === "admin" || user.role === "super_admin";
  if (user.role !== "teacher" && !isAdmin) return <TeacherLink href="/dashboard">Back to home</TeacherLink>;
  const allowedSection = section === "people" ? "people" : section === "system" && user.role === "super_admin" ? "system" : "";
  const menuGroups = isAdmin ? adminSections(allowedSection).map(({ title, hrefs }) => ({
    title,
    links: hrefs.flatMap((href) => {
      const item = adminItem(href);
      return item ? [item] : [];
    }),
  })) : groups;
  const title = isAdmin && allowedSection ? (allowedSection === "people" ? "People" : "System") : "More";

  return (
    <div className="space-y-5">
      <TeacherHeading title={title} />
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {menuGroups.map((group) => {
          const links = group.links.filter(({ permission }) => hasPermission(permission));
          if (!links.length) return null;
          return (
            <section key={group.title} className={teacherPanel}>
              <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{group.title === title ? "Manage people" : group.title}</h2>
              <ul className="divide-y">
                {links.map(({ title, href, icon: Icon }) => (
                  <li key={href}>
                    <Link href={href} className="flex min-h-13 items-center gap-3 rounded-lg px-1 py-2 text-sm font-semibold hover:bg-card">
                      <Icon aria-hidden="true" className="size-4.5 shrink-0 text-primary" />
                      <span className="flex-1">{title}</span>
                      <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default function MorePage() {
  return <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading…</p>}><MoreContent /></Suspense>;
}
