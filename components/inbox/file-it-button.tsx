"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { savePendingLabel } from "@/lib/pending-label";

/**
 * Document page: "Needs review" label plus a File it button. One click
 * confirms the AI's filing (clears needs_review) and the suggested labels,
 * and saves a label that was typed but not added. Nothing is moved.
 */
export function FileItButton({ documentId }: { documentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fileIt() {
    if (busy || done) return;
    setBusy(true);
    setError(null);
    try {
      await savePendingLabel(documentId);
      const res = await fetch(`/api/documents/${documentId}/confirm-profile?labels=1`, {
        method: "POST",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setDone(true);
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error && e.message.startsWith("Label")
          ? e.message
          : "Couldn't save. Try again."
      );
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <span className="pill bg-brand-green/15 text-brand-green">
        <Check className="h-3 w-3" /> Filed
      </span>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {error && <span className="text-xs text-destructive">{error}</span>}
      <span className="pill bg-amber-500/10 text-amber-600">Needs review</span>
      <button
        onClick={fileIt}
        disabled={busy}
        className="pill bg-amber-100 text-amber-800 hover:bg-amber-200 transition-colors cursor-pointer"
      >
        {busy ? <Spinner className="h-3 w-3" /> : "File it"}
      </button>
    </div>
  );
}
