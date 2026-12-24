"use client";

import Image from "next/image";
import Link from "next/link";
import { Menu } from "@base-ui/react/menu";
import { BookOpen, ChevronDown, LogOut, UserRound } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

export function StudentBrand() {
  return (
    <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-2 font-bold tracking-tight text-foreground">
      <BookOpen aria-hidden="true" className="size-6 shrink-0 text-primary" />
      <span>Danuma LMS</span>
    </Link>
  );
}

export function StudentHeader({ onSignOut, signingOut }: { onSignOut: () => void; signingOut: boolean }) {
  const { user } = useAuth();
  const initials = user?.name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  const menuItem = "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none data-highlighted:bg-secondary";

  return (
    <header className="sticky top-0 z-20 border-b bg-background">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-7 lg:min-h-19 lg:px-10">
        <div className="lg:hidden"><StudentBrand /></div>
        <p className="hidden min-w-0 truncate text-sm font-semibold text-muted-foreground lg:block">{user?.centerName || "Danuma LMS"}</p>
        <Menu.Root modal={false}>
          <Menu.Trigger aria-label="My account" className="flex min-h-11 max-w-full shrink-0 items-center gap-2 rounded-full border bg-card py-1 pr-2 pl-1 hover:bg-secondary">
            <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-xs font-bold text-primary">
              {user?.avatarUrl ? <Image src={user.avatarUrl} alt="" width={32} height={32} className="size-full object-cover" /> : initials || "ST"}
            </span>
            <span className="hidden max-w-40 truncate text-sm font-semibold sm:block">{user?.name || "Student"}</span>
            <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner align="end" sideOffset={8} className="z-40">
              <Menu.Popup className="min-w-44 rounded-2xl border bg-popover p-1.5 shadow-lg">
                <Menu.LinkItem className={menuItem} render={<Link href="/settings" />}>
                  <UserRound aria-hidden="true" className="size-4" /> My profile
                </Menu.LinkItem>
                <Menu.Item className={`${menuItem} text-destructive data-highlighted:bg-destructive/10`} onClick={onSignOut} disabled={signingOut}>
                  <LogOut aria-hidden="true" className="size-4" /> {signingOut ? "Signing out…" : "Sign out"}
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </div>
    </header>
  );
}
