"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";

/** Document page: add a label by hand — pick an existing one or type a new name. */
export function LabelAdder({
  documentId,
  existing,
}: {
  documentId: string;
  existing: string[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${documentId}/labels`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, action: "add" }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Failed");
      setName("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={add} className="flex items-center gap-2 mt-2">
      <input
        list={`labels-${documentId}`}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Add a label, e.g. Holiday Cádiz 2026"
        className="input text-sm flex-1"
        aria-label="Add a label"
      />
      <datalist id={`labels-${documentId}`}>
        {existing.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <button
        type="submit"
        disabled={busy || !name.trim()}
        className="pill bg-muted text-foreground hover:bg-muted/70 cursor-pointer"
      >
        {busy ? <Spinner className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
        Add
      </button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </form>
  );
}
