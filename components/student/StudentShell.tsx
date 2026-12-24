"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ClipboardList, House } from "lucide-react";
import { toast } from "sonner";
import { StudentHeader, StudentBrand } from "./StudentHeader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const links = [
  { label: "Home", href: "/dashboard", icon: House },
  { label: "Marks", href: "/marks", icon: ClipboardList },
  { label: "Notices", href: "/announcements", icon: Bell },
];

function StudentNav({ mobile, pathname }: { mobile?: boolean; pathname: string }) {
  return (
    <nav aria-label="Student pages" className={mobile ? "mx-auto grid max-w-lg grid-cols-3 gap-2" : "space-y-2"}>
      {links.map(({ label, href, icon: Icon }) => {
        const active = pathname === href || (href === "/marks" && pathname === "/analysis");
        return (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={`flex min-h-12 items-center justify-center gap-1.5 rounded-xl font-semibold transition-colors lg:justify-start lg:gap-3 lg:px-4 ${mobile ? "flex-col py-2 text-xs" : "text-sm"} ${active ? "bg-secondary text-primary" : "text-muted-foreground hover:bg-card hover:text-foreground"}`}
          >
            <Icon aria-hidden="true" className="size-5" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function StudentShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    try {
      const response = await fetch("/api/v1/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      try {
        localStorage.removeItem("newgen_last_active");
        localStorage.setItem("newgen_logout_event", String(Date.now()));
      } catch {
        // Sign-out still succeeds when browser storage is unavailable.
      }
      window.location.replace("/login");
    } catch {
      toast.error("Couldn’t sign out. Try again.");
      setSigningOut(false);
    }
  }

  return (
    <div data-student-portal className="min-h-dvh bg-background text-foreground lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[16rem_minmax(0,1fr)]">
      <a href="#student-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-3 focus:text-primary-foreground">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col gap-10 self-start overflow-y-auto border-r bg-card px-5 py-7 lg:flex">
        <StudentBrand />
        <StudentNav pathname={pathname} />
      </aside>
      <div className="min-w-0">
        <StudentHeader onSignOut={() => setConfirmSignOut(true)} signingOut={signingOut} />
        <main id="student-content" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-7 sm:pt-9 lg:px-10 lg:pb-12">
          {children}
        </main>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] lg:hidden">
        <StudentNav mobile pathname={pathname} />
      </div>
      <AlertDialog open={confirmSignOut} onOpenChange={setConfirmSignOut}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sign out?</AlertDialogTitle>
          </AlertDialogHeader>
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
