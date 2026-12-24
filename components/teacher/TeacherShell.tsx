"use client";

import { type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookMarked,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardCheck,
  ClipboardList,
  Ellipsis,
  Settings,
  Trophy,
  UserRoundCheck,
  Users,
} from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import type { Permission } from "@/core/rbac/permissions";

const mobileTabs = [
  { label: "Today", href: "/dashboard", icon: CalendarDays },
  { label: "Classes", href: "/classes", icon: BookOpen },
  { label: "Tests", href: "/exams", icon: ClipboardList },
  { label: "More", href: "/more", icon: Ellipsis },
];

const desktopGroups: Array<{
  title: string;
  links: Array<{ label: string; href: string; icon: typeof CalendarDays; permission?: Permission }>;
}> = [
  {
    title: "School work",
    links: [
      { label: "Classes", href: "/classes", icon: BookOpen, permission: "classes.view" },
      { label: "Tests", href: "/exams", icon: ClipboardList, permission: "exams.view" },
      { label: "Marks", href: "/marks", icon: ClipboardCheck, permission: "marks.view" },
      { label: "Attendance", href: "/attendance", icon: CalendarCheck, permission: "attendance.view" },
      { label: "Reports", href: "/analysis", icon: ChartNoAxesCombined, permission: "analysis.viewStudents" },
      { label: "Notices", href: "/announcements", icon: Bell, permission: "announcements.view" },
      { label: "Subjects", href: "/subjects", icon: BookMarked, permission: "subjects.view" },
    ],
  },
  {
    title: "People",
    links: [
      { label: "Students", href: "/students", icon: Users, permission: "students.view" },
      { label: "Staff", href: "/staff", icon: UserRoundCheck, permission: "staff.view" },
      { label: "Leaderboard", href: "/leaderboard", icon: Trophy, permission: "leaderboard.view" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "My profile", href: "/settings", icon: Settings, permission: "account.update" },
    ],
  },
];

function TeacherSidebar({ pathname }: { pathname: string }) {
  const { hasPermission } = useAuth();
  const segment = `/${pathname.split("/")[1]}`;
  const active = segment === "/evaluate-marks" ? "/exams" : segment;

  return (
    <nav aria-label="Teacher pages" className="space-y-5 pb-4">
      <Link
        href="/dashboard"
        aria-current={active === "/dashboard" ? "page" : undefined}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition-colors",
          active === "/dashboard"
            ? "bg-secondary text-primary"
            : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
        )}
      >
        <CalendarDays aria-hidden="true" className="size-4.5 shrink-0" />
        <span>Today</span>
      </Link>

      {desktopGroups.map((group) => {
        const links = group.links.filter((link) => !link.permission || hasPermission(link.permission));
        if (!links.length) return null;
        return (
          <div key={group.title} className="space-y-1">
            <p className="px-3.5 pb-1 text-xs font-semibold text-muted-foreground">{group.title}</p>
            {links.map(({ label, href, icon: Icon }) => {
              const isCurrent = active === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={isCurrent ? "page" : undefined}
                  className={cn(
                    "flex min-h-10 items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors",
                    isCurrent
                      ? "bg-secondary text-primary font-semibold"
                      : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                  )}
                >
                  <Icon aria-hidden="true" className="size-4.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

function TeacherDock({ pathname }: { pathname: string }) {
  const segment = `/${pathname.split("/")[1]}`;
  const active = segment === "/attendance" ? "/classes"
    : segment === "/evaluate-marks" ? "/exams"
    : mobileTabs.some((tab) => tab.href === segment) ? segment : "/more";

  return (
    <nav aria-label="Teacher pages" className="mx-auto grid max-w-lg grid-cols-4 gap-1">
      {mobileTabs.map(({ label, href, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className={cn(
            "flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors",
            active === href ? "bg-secondary text-primary" : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
          )}
        >
          <Icon aria-hidden="true" className="size-5" />
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function TeacherShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <WorkspaceShell sidebar={<TeacherSidebar pathname={pathname} />} dock={<TeacherDock pathname={pathname} />}>
      {children}
    </WorkspaceShell>
  );
}
