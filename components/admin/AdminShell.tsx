"use client";

import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BookOpen, Building2, ClipboardList, Ellipsis, House, Settings, ShieldCheck, Users } from "lucide-react";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { adminItem, adminSections } from "./admin-navigation";

const shared = [{ href: "/dashboard", label: "Home", icon: House }];
const adminTabs = [
  ...shared,
  { href: "/more?section=people", label: "People", icon: Users },
  { href: "/classes", label: "Classes", icon: BookOpen },
  { href: "/exams", label: "Tests", icon: ClipboardList },
  { href: "/more", label: "More", icon: Ellipsis },
];
const superTabs = [
  ...shared,
  { href: "/centers", label: "Centers", icon: Building2 },
  { href: "/admins", label: "Admins", icon: ShieldCheck },
  { href: "/more?section=system", label: "System", icon: Settings },
];
const restrictedRoutes = new Set(["/admins", "/permissions", "/audit-trail", "/security"]);

function AdminSidebar() {
  const path = usePathname();
  const { user, hasPermission } = useAuth();
  const isSuper = user?.role === "super_admin";
  const base = `/${path.split("/")[1]}`;
  const groups = adminSections(isSuper ? "system" : "");

  return (
    <nav aria-label={isSuper ? "Super Admin pages" : "Admin pages"} className="space-y-5 pb-4">
      <Link
        href="/dashboard"
        aria-current={base === "/dashboard" ? "page" : undefined}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition-colors",
          base === "/dashboard"
            ? "bg-secondary text-primary"
            : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
        )}
      >
        <House aria-hidden="true" className="size-4.5 shrink-0" />
        <span>Home</span>
      </Link>

      {groups.map((group) => {
        const links = group.hrefs
          .map((href) => adminItem(href))
          .filter((item): item is NonNullable<typeof item> => Boolean(item && hasPermission(item.permission)));
        if (!links.length) return null;

        return (
          <div key={group.title} className="space-y-1">
            <p className="px-3.5 pb-1 text-xs font-semibold text-muted-foreground">{group.title}</p>
            {links.map(({ href, title, icon: Icon }) => {
              const isCurrent = base === href;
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
                  <span className="truncate">{title}</span>
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

function AdminNav({ mobile = false }: { mobile?: boolean }) {
  const path = usePathname();
  const section = useSearchParams().get("section");
  const { user, hasPermission } = useAuth();
  const isSuper = user?.role === "super_admin";
  const base = `/${path.split("/")[1]}`;
  let active = base;
  if (isSuper) {
    if (!["/dashboard", "/centers", "/admins"].includes(base)) active = "/more?section=system";
  } else if (["/students", "/teachers", "/staff"].includes(base) || (base === "/more" && section === "people")) {
    active = "/more?section=people";
  } else if (base === "/evaluate-marks") {
    active = "/exams";
  } else if (!["/dashboard", "/classes", "/exams"].includes(base)) {
    active = "/more";
  }
  const tabs = (isSuper ? superTabs : adminTabs).filter(({ href }) => {
    if (href === "/more?section=people") return ["/students", "/teachers", "/staff"].some((item) => {
      const entry = adminItem(item);
      return entry && hasPermission(entry.permission);
    });
    const entry = adminItem(href);
    return !entry || hasPermission(entry.permission);
  });

  return (
    <nav aria-label={isSuper ? "Super Admin pages" : "Admin pages"} className={mobile ? "mx-auto flex max-w-lg gap-1" : "space-y-2"}>
      {tabs.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} aria-current={href === active ? "page" : undefined} className={cn(
          "flex min-h-12 items-center justify-center gap-1 rounded-xl font-semibold transition-colors lg:justify-start lg:gap-3 lg:px-4",
          mobile ? "min-w-0 flex-1 flex-col py-2 text-xs" : "text-sm",
          href === active ? "bg-secondary text-primary" : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
        )}>
          <Icon aria-hidden="true" className="size-5 shrink-0" />
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { hasPermission } = useAuth();
  const entry = adminItem(path);

  return (
    <WorkspaceShell sidebar={<Suspense><AdminSidebar /></Suspense>} dock={<Suspense><AdminNav mobile /></Suspense>}>
      {entry && restrictedRoutes.has(path) && !hasPermission(entry.permission)
        ? <p className="text-sm text-muted-foreground">You don’t have access to this page.</p>
        : children}
    </WorkspaceShell>
  );
}
