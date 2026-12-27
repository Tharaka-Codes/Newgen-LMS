import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getRawSessionTokenFromCookies } from "@/core/session";
import { getOptionalAuthContext } from "@/core/auth";

async function RootRedirect(): Promise<React.ReactNode> {
  await connection();
  const ctx = await getOptionalAuthContext();
  if (!ctx) redirect(await getRawSessionTokenFromCookies() ? "/login?reason=timeout" : "/login");
  if (ctx.mustChangePassword) redirect("/change-password");
  redirect("/dashboard");
  return null;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-background">
          <div className="h-10 w-40 animate-pulse rounded-full bg-muted" />
        </div>
      }
    >
      <RootRedirect />
    </Suspense>
  );
}
