"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { PasswordForm } from "@/components/settings/password-form";
import { Spinner } from "@/components/ui/spinner";
import { isRecoverySession } from "@/lib/supabase/recovery";

/** Landing page of the reset email: choose a new password. */
export default function UpdatePasswordPage() {
  const [state, setState] = useState<"checking" | "ready" | "invalid" | "done">(
    "checking"
  );

  useEffect(() => {
    // The Supabase client first swaps the ?code= in the link for a session.
    isRecoverySession(createClient()).then((ok) =>
      setState(ok ? "ready" : "invalid")
    );
  }, []);

  return (
    <div className="surface p-7 animate-fade-in">
      <header className="mb-6">
        <h1 className="text-xl font-extrabold">Choose a new password</h1>
      </header>

      {state === "checking" && <Spinner />}

      {state === "ready" && <PasswordForm onDone={() => setState("done")} />}

      {state === "done" && (
        <div className="space-y-4 text-sm">
          <p className="text-brand-green">
            Password changed. Use it the next time you sign in.
          </p>
          {/* Full page load, so the server sees the new login. */}
          <a href="/upload" className="font-bold underline">
            Continue to Paperfile
          </a>
        </div>
      )}

      {state === "invalid" && (
        <div className="space-y-4 text-sm">
          <p className="text-destructive">
            This reset link doesn&apos;t work. It has expired, was already used,
            or was opened in a different browser than the one you requested it
            in.
          </p>
          <Link href="/reset-password" className="font-bold underline">
            Request a new link
          </Link>
        </div>
      )}
    </div>
  );
}
