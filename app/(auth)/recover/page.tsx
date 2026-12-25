import Link from "next/link";
import { ActionButton } from "@/components/shared/ActionButton";

export default function RecoverPage() {
  return (
    <main className="min-h-dvh bg-background flex items-center justify-center p-4">
      <section className="w-full max-w-md rounded-[24px] border border-border bg-card p-6 sm:p-8 shadow-sm">
        <h1 className="text-[1.75rem] font-bold text-foreground">Recover account</h1>
        <p className="mt-2 text-base text-muted-foreground">
          For your security, password resets are issued by your Center Owner or administrator as a short-lived one-time code.
        </p>
        <p className="mt-3 text-base text-muted-foreground">
          Once you receive your code, open Activate account to choose a new password.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <ActionButton intent="primary" asChild fullWidth>
            <Link href="/activate">Enter setup code</Link>
          </ActionButton>
          <ActionButton intent="neutral" asChild fullWidth>
            <Link href="/login">Back to sign in</Link>
          </ActionButton>
        </div>
      </section>
    </main>
  );
}
