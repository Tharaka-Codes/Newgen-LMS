"use client";

import * as React from "react";
import { NoticeBadge, UpdatesContext, useStudentUpdates } from "./StudentUpdates";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  FileSpreadsheet,
  GraduationCap,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  ShieldCheck,
  Tag,
  User,
  Users,
} from "lucide-react";
import { APP_NAME, APP_VERSION } from "@/core/version";
import type { ActiveRole, AuthorizedCenterOption } from "@/core/auth";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ActionButton } from "@/components/shared/ActionButton";
import { ConfirmAction } from "@/components/shared/FormSheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { useSessionTimeout } from "./useSessionTimeout";
import { useAnimationControls } from "./useAnimationControls";

export interface ShellUser {
  animationEnabled: boolean;
  loginMarker: string;
  userId: string;
  login: string;
  displayName: string;
  activeRole: ActiveRole;
  organizationId: string | null;
  organizationName: string | null;
  centerId: string | null;
  centerName: string | null;
  availableCenters: AuthorizedCenterOption[];
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  mobilePrimary?: boolean;
}

function getNavItems(role: ActiveRole): NavItem[] {
  if (role === "super_admin") {
    return [
      { label: "Home", href: "/dashboard", icon: Home, mobilePrimary: true },
      { label: "Centers", href: "/organizations", icon: Building2, mobilePrimary: true },
      { label: "Audit trail", href: "/audit-trail", icon: ShieldCheck, mobilePrimary: true },
      { label: "Announcements", href: "/announcements", icon: Bell },
      { label: "Releases", href: "/releases", icon: Tag },
      { label: "Profile", href: "/profile", icon: User },
    ];
  }
  if (role === "owner" || role === "branch_admin") {
    return [
      { label: "Home", href: "/dashboard", icon: Home, mobilePrimary: true },
      role === "owner" ? { label: "Centers", href: "/centers", icon: Building2, mobilePrimary: true } : { label: "Tests", href: "/exams", icon: FileSpreadsheet, mobilePrimary: true },
      { label: "Calendar", href: "/calendar", icon: CalendarDays },
      { label: "People", href: "/staff", icon: Users, mobilePrimary: true },
      { label: "Subjects", href: "/subjects", icon: BookOpen },
      { label: "Classes", href: "/classes", icon: LayoutGrid },
      { label: "Students", href: "/students", icon: GraduationCap },
      { label: "Announcements", href: "/announcements", icon: Bell },
      { label: "Audit trail", href: "/audit-trail", icon: ShieldCheck },
      { label: "Profile", href: "/profile", icon: User },
    ];
  }
  if (role === "teacher") {
    return [
      { label: "Today", href: "/dashboard", icon: Home, mobilePrimary: true },
      { label: "Classes", href: "/classes", icon: LayoutGrid, mobilePrimary: true },
      { label: "Tests", href: "/exams", icon: ClipboardList, mobilePrimary: true },
      { label: "Attendance", href: "/attendance", icon: CheckSquare },
      { label: "Marks", href: "/evaluate-marks", icon: FileSpreadsheet },
      { label: "Students", href: "/students", icon: GraduationCap },
      { label: "Calendar", href: "/calendar", icon: CalendarDays },
      { label: "Notices", href: "/announcements", icon: Bell },
      { label: "Profile", href: "/profile", icon: User },
    ];
  }
  if (role === "staff") {
    return [
      { label: "Home", href: "/dashboard", icon: Home, mobilePrimary: true },
      { label: "Classes", href: "/classes", icon: LayoutGrid, mobilePrimary: true },
      { label: "Attendance", href: "/attendance", icon: CheckSquare, mobilePrimary: true },
      { label: "Calendar", href: "/calendar", icon: CalendarDays },
      { label: "Tests", href: "/exams", icon: FileSpreadsheet },
      { label: "Marks", href: "/evaluate-marks", icon: FileSpreadsheet },
      { label: "Profile", href: "/profile", icon: User },
    ];
  }
  // student
  return [
    { label: "Home", href: "/dashboard", icon: Home, mobilePrimary: true },
    { label: "Classes", href: "/classes", icon: LayoutGrid, mobilePrimary: true },
    { label: "Marks", href: "/marks", icon: BarChart3, mobilePrimary: true },
    { label: "Calendar", href: "/calendar", icon: CalendarDays },
    { label: "Self studies", href: "/self-studies", icon: BookOpen },
    { label: "Progress", href: "/analysis", icon: ClipboardList },
    { label: "Notices", href: "/announcements", icon: Bell },
    { label: "Profile", href: "/profile", icon: User },
  ];
}

export function WorkspaceShell({
  user,
  children,
}: {
  user: ShellUser;
  children: React.ReactNode;
}) {
  const updates = useStudentUpdates(user);
  const animation = useAnimationControls(user);
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [switching, setSwitching] = React.useState(false);
  const [confirmSignOutOpen, setConfirmSignOutOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  useSessionTimeout(user.loginMarker, signingOut);
  const navItems = React.useMemo(() => getNavItems(user.activeRole), [user.activeRole]);
  const allowedPage = navItems.some(item => pathname === item.href || pathname.startsWith(item.href + "/"))
    || (pathname === "/analysis" && ["teacher", "owner", "branch_admin"].includes(user.activeRole))
    || (["/evaluate-marks", "/exams"].includes(pathname) && ["owner", "branch_admin"].includes(user.activeRole));
  const mobilePrimary = navItems.filter((i) => i.mobilePrimary).slice(0, 3);
  const roleLabel: Record<ActiveRole, string> = {
    super_admin: "Super Admin",
    owner: "Center Owner",
    branch_admin: "Branch Admin",
    teacher: "Teacher",
    staff: "Staff",
    student: "Student",
  };

  async function handleSwitchCenter(centerId: string) {
    const target = user.availableCenters.find((c) => c.centerId === centerId);
    if (!target || target.centerId === user.centerId) return;
    setSwitching(true);
    try {
      await queryClient.cancelQueries();
      const res = await fetch("/api/v1/auth/switch-context", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          organizationId: target.organizationId,
          centerId: target.centerId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error?.message || "Could not switch center.");
        return;
      }
      queryClient.clear();
      toast.success(`Switched to ${target.centerName}`);
      router.refresh();
    } catch {
      toast.error("Network error while switching center.");
    } finally {
      setSwitching(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    toast.info("Signing you out...");
    try {
      const response = await fetch("/api/v1/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Sign out failed");
      queryClient.clear();
      setConfirmSignOutOpen(false);
      setMoreOpen(false);
      window.location.replace("/login");
    } catch {
      toast.error("Could not sign out. Try again.");
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-dvh bg-background flex">
      {animation.overlay}
      {animation.prompt}
      {/* Desktop grouped sidebar */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 border-r border-border bg-sidebar">
        <div className="flex h-16 items-center justify-between border-b border-border px-5">
          <Link href="/dashboard" className="text-[1.25rem] font-bold text-primary tracking-tight">
            {APP_NAME}
          </Link>
          {animation.toggle}
        </div>

        {user.availableCenters.length > 1 && (
          <div className="border-b border-border p-4">
            <label className="mb-1.5 block text-sm font-medium text-muted-foreground">
              Active center
            </label>
            <Select
              value={user.centerId ?? ""}
              onValueChange={handleSwitchCenter}
              disabled={switching}
            >
              <SelectTrigger className="h-12 w-full rounded-2xl border-input bg-card px-3 text-base">
                <SelectValue placeholder="Choose center" />
              </SelectTrigger>
              <SelectContent>
                {user.availableCenters.map((c) => (
                  <SelectItem key={`${c.centerId}:${c.role}`} value={c.centerId} className="text-base">
                    {c.centerName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-12 items-center gap-3 rounded-full px-4 text-[1.0625rem] font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
                    : "text-sidebar-foreground hover:bg-secondary"
                )}
              >
                <Icon className="size-6 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
                {item.href === "/announcements" && <NoticeBadge updates={updates} />}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-4 space-y-3">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-foreground">{user.displayName}</p>
            <p className="truncate text-sm text-muted-foreground">
              {roleLabel[user.activeRole]}
              {user.centerName && user.activeRole !== "super_admin" ? ` • ${user.centerName}` : ""}
            </p>
          </div>
          <ActionButton
            intent="destructive"
            fullWidth
            loading={signingOut}
            onClick={() => setConfirmSignOutOpen(true)}
          >
            <LogOut className="size-5" aria-hidden="true" />
            Sign out
          </ActionButton>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex flex-1 flex-col lg:pl-68 min-w-0">
        {/* Compact mobile header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-border bg-card/95 px-4 backdrop-blur lg:hidden">
          <Link href="/dashboard" className="shrink-0 text-[1.125rem] font-bold text-primary">
            {APP_NAME}
          </Link>
          {user.availableCenters.length > 1 ? (
            <Select
              value={user.centerId ?? ""}
              onValueChange={handleSwitchCenter}
              disabled={switching}
            >
              <SelectTrigger className="h-10 min-w-0 max-w-44 rounded-full border-input bg-background px-3 text-sm">
                <SelectValue placeholder="Center" />
              </SelectTrigger>
              <SelectContent>
                {user.availableCenters.map((c) => (
                  <SelectItem key={`${c.centerId}:${c.role}`} value={c.centerId}>
                    {c.centerName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <span className="truncate max-w-44 text-sm font-medium text-muted-foreground">
              {user.centerName || roleLabel[user.activeRole]}
            </span>
          )}
          {animation.toggle}
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-5 pb-28 sm:px-6 lg:px-8 lg:py-8 lg:pb-10">
          {allowedPage ? <UpdatesContext.Provider value={updates}>{children}</UpdatesContext.Provider> : <section className="space-y-4">
            <h1>This page is unavailable for your account.</h1>
            <Link href="/dashboard" className="underline">Go home</Link>
          </section>}
        </main>

        {/* Desktop footer */}
        <footer className="hidden lg:flex items-center justify-between border-t border-border px-8 py-4 text-sm text-muted-foreground">
          <span>{APP_NAME}</span>
          <span>Version {APP_VERSION}</span>
        </footer>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-border bg-card px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        {mobilePrimary.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-h-12 min-w-16 flex-col items-center justify-center gap-0.5 rounded-2xl px-3 py-1 text-sm font-medium",
                active ? "bg-primary-soft text-primary font-semibold" : "text-muted-foreground"
              )}
            >
              <Icon className="size-6" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="flex min-h-12 min-w-16 flex-col items-center justify-center gap-0.5 rounded-2xl px-3 py-1 text-sm font-medium text-muted-foreground"
          aria-label={updates?.announcements.length
            ? `More navigation options, ${updates.announcements.length} unread ${updates.announcements.length === 1 ? "notice" : "notices"}`
            : "More navigation options"}
        >
          <span className="relative">
            <Menu className="size-6" aria-hidden="true" />
            <span className="absolute -top-2 left-4 flex pointer-events-none">
              <NoticeBadge updates={updates} />
            </span>
          </span>
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More sheet */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="rounded-t-[24px] p-5 bg-card max-h-[85dvh] overflow-y-auto">
          <SheetHeader className="text-left p-0 pb-4 border-b border-border">
            <SheetTitle className="text-[1.25rem] font-bold">{user.displayName}</SheetTitle>
            <p className="text-base text-muted-foreground">
              {roleLabel[user.activeRole]}
              {user.centerName && user.activeRole !== "super_admin" ? ` • ${user.centerName}` : ""}
            </p>
          </SheetHeader>
          <div className="py-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className="flex min-h-12 items-center gap-3 rounded-full px-4 text-[1.0625rem] font-medium text-foreground hover:bg-secondary"
                >
                  <Icon className="size-6 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.href === "/announcements" && <NoticeBadge updates={updates} />}
                </Link>
              );
            })}
          </div>
          <div className="pt-3 border-t border-border space-y-3">
            <ActionButton
              intent="destructive"
              fullWidth
              loading={signingOut}
              onClick={() => setConfirmSignOutOpen(true)}
            >
              <LogOut className="size-5" aria-hidden="true" />
              Sign out
            </ActionButton>
            <p className="text-center text-sm text-muted-foreground">
              {APP_NAME} v{APP_VERSION}
            </p>
          </div>
        </SheetContent>
      </Sheet>

      <ConfirmAction
        open={confirmSignOutOpen}
        onOpenChange={(v) => {
          if (!signingOut) setConfirmSignOutOpen(v);
        }}
        title={signingOut ? "Signing you out..." : "Sign out?"}
        description={
          signingOut
            ? "Please wait while we end your session safely."
            : "Are you sure you want to sign out of this device?"
        }
        confirmLabel={signingOut ? "Signing you out..." : "Yes, sign out"}
        intent="destructive"
        loading={signingOut}
        onConfirm={handleSignOut}
      />
    </div>
  );
}
