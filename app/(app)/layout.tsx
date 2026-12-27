import { createHash } from "node:crypto";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getRawSessionTokenFromCookies } from "@/core/session";
import { getOptionalAuthContext } from "@/core/auth";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { LoadingState } from "@/components/shared/StateBlocks";

async function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const ctx = await getOptionalAuthContext();
  if (!ctx) {
    redirect(await getRawSessionTokenFromCookies() ? "/login?reason=timeout" : "/login");
  }
  if (ctx.mustChangePassword) {
    redirect("/change-password");
  }

  return (
    <WorkspaceShell
      key={`${ctx.userId}:${ctx.centerId}:${ctx.activeRole}`}
      user={{
        userId: ctx.userId,
        animationEnabled: ctx.preferences.seasonalAnimation ?? false,
        loginMarker: createHash("sha256").update(ctx.sessionId).digest("hex"),
        login: ctx.login,
        displayName: ctx.displayName,
        activeRole: ctx.activeRole,
        organizationId: ctx.organizationId,
        organizationName: ctx.organizationName,
        centerId: ctx.centerId,
        centerName: ctx.centerName,
        availableCenters: ctx.availableCenters,
      }}
    >
      {children}
    </WorkspaceShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-background p-6">
          <LoadingState rows={4} />
        </div>
      }
    >
      <AuthenticatedLayout>{children}</AuthenticatedLayout>
    </Suspense>
  );
}
