"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu } from "@base-ui/react/menu";
import { BookOpen, Building2, Check, ChevronDown, LogOut, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

function WorkspaceBrand() {
  return (
    <Link href="/dashboard" aria-label="Danuma LMS" className="inline-flex min-h-11 shrink-0 items-center gap-2 font-bold tracking-tight text-foreground">
      <BookOpen aria-hidden="true" className="size-6 shrink-0 text-primary" />
      <span className="hidden sm:inline">Danuma LMS</span>
    </Link>
  );
}

const menuItem = "flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium outline-none data-highlighted:bg-secondary";

export function WorkspaceShell({ children, sidebar, dock }: { children: ReactNode; sidebar: ReactNode; dock: ReactNode }) {
  const { user, switchCenter, isSwitchingCenter } = useAuth();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const name = user?.name || "My account";
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  const centers = user?.assignedCenters ?? [];
  const centerName = user?.centerName || "Danuma LMS";
  const shortCenterName = centerName.split(" - ").at(-1) || centerName;

  async function signOut() {
    setSigningOut(true);
    try {
      const response = await fetch("/api/v1/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      try {
        localStorage.removeItem("newgen_last_active");
        localStorage.setItem("newgen_logout_event", String(Date.now()));
      } catch {
        // Browser storage is optional.
      }
      window.location.replace("/login");
    } catch {
      toast.error("Couldn’t sign out. Try again.");
      setSigningOut(false);
    }
  }

  return (
    <div data-workspace-portal className="min-h-dvh bg-background text-foreground lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[16rem_minmax(0,1fr)]">
      <a href="#workspace-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-3 focus:text-primary-foreground">Skip to content</a>
      <aside className="sticky top-0 hidden h-dvh flex-col gap-9 self-start overflow-y-auto border-r bg-card px-5 py-7 lg:flex">
        <WorkspaceBrand />
        {sidebar}
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 border-b bg-background">
          <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-2 px-4 sm:gap-4 sm:px-7 lg:min-h-19 lg:px-10">
            <div className="lg:hidden"><WorkspaceBrand /></div>
            <div className="min-w-0 flex-1">
              {centers.length > 1 ? (
                <Menu.Root modal={false}>
                  <Menu.Trigger disabled={isSwitchingCenter} aria-label={`Switch center. Current center: ${centerName}`} className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl border bg-card px-2.5 text-sm font-semibold hover:bg-secondary sm:px-3">
                    <Building2 aria-hidden="true" className="hidden size-4 shrink-0 text-primary sm:block" />
                    <span className="truncate sm:hidden">{shortCenterName}</span>
                    <span className="hidden truncate sm:block">{centerName}</span>
                    <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  </Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Positioner sideOffset={8} align="start" className="z-40">
                      <Menu.Popup className="max-h-[60dvh] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border bg-popover p-1.5 shadow-lg">
                        {centers.map((center) => (
                          <Menu.Item key={center.id} className={menuItem} disabled={center.id === user?.centerId} onClick={() => void switchCenter(center.id, center.name)}>
                            <span className="min-w-0 flex-1 break-words">{center.name}</span>
                            {center.id === user?.centerId && <Check aria-label="Current center" className="size-4 shrink-0 text-primary" />}
                          </Menu.Item>
                        ))}
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.Root>
              ) : (
                <p className="truncate text-sm font-semibold text-muted-foreground" title={centerName}>
                  <span className="sm:hidden">{shortCenterName}</span><span className="hidden sm:inline">{centerName}</span>
                </p>
              )}
            </div>
            <Menu.Root modal={false}>
              <Menu.Trigger aria-label="My account" className="flex min-h-11 shrink-0 items-center gap-2 rounded-full border bg-card py-1 pr-2 pl-1 hover:bg-secondary">
                <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-xs font-bold text-primary">
                  {user?.avatarUrl ? <Image src={user.avatarUrl} alt="" width={32} height={32} className="size-full object-cover" /> : initials}
                </span>
                <span className="hidden max-w-40 truncate text-sm font-semibold md:block">{name}</span>
                <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground" />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner sideOffset={8} align="end" className="z-40">
                  <Menu.Popup className="min-w-44 rounded-2xl border bg-popover p-1.5 shadow-lg">
                    <Menu.LinkItem className={menuItem} render={<Link href="/settings" />}>
                      <UserRound aria-hidden="true" className="size-4" /> My profile
                    </Menu.LinkItem>
                    <Menu.Item
                      className={`${menuItem} text-destructive data-highlighted:bg-destructive/10`}
                      disabled={signingOut}
                      onClick={() => setConfirmSignOut(true)}
                    >
                      <LogOut aria-hidden="true" className="size-4" /> {signingOut ? "Signing out…" : "Sign out"}
                    </Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </div>
        </header>
        <main id="workspace-content" tabIndex={-1} className="mx-auto w-full max-w-7xl px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-7 sm:pt-9 lg:px-10 lg:pb-12">
          {children}
        </main>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] lg:hidden">
        {dock}
      </div>
      <AlertDialog open={confirmSignOut} onOpenChange={setConfirmSignOut}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Sign out?</AlertDialogTitle></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={signingOut}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={signOut}
              disabled={signingOut}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
