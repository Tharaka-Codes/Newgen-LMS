"use client";

import { type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookOpen,
  CalendarCheck,
  FileCheck2,
  House,
  Settings,
  Users,
} from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import type { Permission } from "@/core/rbac/permissions";

interface StaffNavItem {
  label: string;
  href: string;
  icon: typeof House;
  permission?: Permission;
  altPermission?: Permission;
}

const staffWorkItems: StaffNavItem[] = [
  { label: "Enter marks", href: "/evaluate-marks", icon: FileCheck2, permission: "marks.evaluate" },
  {
    label: "Attendance",
    href: "/attendance",
    icon: CalendarCheck,
    permission: "attendance.view",
    altPermission: "attendance.mark",
  },
  { label: "Classes", href: "/classes", icon: BookOpen, permission: "classes.view" },
  { label: "Notices", href: "/announcements", icon: Bell, permission: "announcements.view" },
];

const staffPeopleItems: StaffNavItem[] = [
  { label: "Students", href: "/students", icon: Users, permission: "students.view" },
];

const staffAccountItems: StaffNavItem[] = [
  { label: "My profile", href: "/settings", icon: Settings, permission: "account.update" },
];

function useAllowedStaffItems(items: StaffNavItem[]) {
  const { hasPermission } = useAuth();
  return items.filter(
    (item) =>
      (!item.permission && !item.altPermission) ||
      (item.permission && hasPermission(item.permission)) ||
      (item.altPermission && hasPermission(item.altPermission))
  );
}

function StaffSidebar({ pathname }: { pathname: string }) {
  const work = useAllowedStaffItems(staffWorkItems);
  const people = useAllowedStaffItems(staffPeopleItems);
  const account = useAllowedStaffItems(staffAccountItems);
  const segment = `/${pathname.split("/")[1]}`;

  const renderGroup = (title: string, items: StaffNavItem[]) => {
    if (!items.length) return null;
    return (
      <div className="space-y-1">
        <p className="px-3.5 pb-1 text-xs font-semibold text-muted-foreground">{title}</p>
        {items.map(({ label, href, icon: Icon }) => {
          const isCurrent = segment === href;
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
  };

  return (
    <nav aria-label="Staff pages" className="space-y-5 pb-4">
      <Link
        href="/dashboard"
        aria-current={segment === "/dashboard" ? "page" : undefined}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition-colors",
          segment === "/dashboard"
            ? "bg-secondary text-primary"
            : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
        )}
      >
        <House aria-hidden="true" className="size-4.5 shrink-0" />
        <span>Home</span>
      </Link>
      {renderGroup("School work", work)}
      {renderGroup("People", people)}
      {renderGroup("Account", account)}
    </nav>
  );
}

function StaffDock({ pathname }: { pathname: string }) {
  const work = useAllowedStaffItems(staffWorkItems);
  const people = useAllowedStaffItems(staffPeopleItems);
  const segment = `/${pathname.split("/")[1]}`;

  const dockItems: StaffNavItem[] = [
    { label: "Home", href: "/dashboard", icon: House },
    ...work.filter((i) => i.href === "/evaluate-marks" || i.href === "/attendance" || i.href === "/announcements"),
    ...people,
  ].slice(0, 5);

  return (
    <nav
      aria-label="Staff pages"
      className="mx-auto flex max-w-lg items-center justify-around gap-1"
    >
      {dockItems.map(({ label, href, icon: Icon }) => {
        const isCurrent = segment === href;
        const shortLabel = label === "Enter marks" ? "Marks" : label;
        return (
          <Link
            key={href}
            href={href}
            aria-current={isCurrent ? "page" : undefined}
            className={cn(
              "flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] font-semibold transition-colors",
              isCurrent
                ? "bg-secondary text-primary"
                : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
            )}
          >
            <Icon aria-hidden="true" className="size-5 shrink-0" />
            <span className="truncate max-w-full">{shortLabel}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function StaffShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <WorkspaceShell
      sidebar={<StaffSidebar pathname={pathname} />}
      dock={<StaffDock pathname={pathname} />}
    >
      {children}
    </WorkspaceShell>
  );
}
