"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Circle, Tag, X } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { labelColor, type DocLabel } from "@/lib/labels-shared";

/**
 * A document's labels. Suggested ones are amber "○ Name?" (AI-proposed new
 * ones read "○ new: Name?"): click to confirm (turns green "✓ Name"), × to
 * remove. Confirmed ones show in the label's colour. Safe inside the card's
 * Link: clicks don't navigate.
 */
export function LabelPills({
  documentId,
  labels,
  removable = false,
}: {
  documentId: string;
  labels: DocLabel[];
  /** also show × on confirmed labels (document page) */
  removable?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  // Fresh labels from the server replace what was only assumed locally.
  const [seen, setSeen] = useState(labels);
  if (seen !== labels) {
    setSeen(labels);
    setConfirmed(new Set());
    setRemoved(new Set());
  }

  async function act(e: React.MouseEvent, labelId: string, action: "confirm" | "remove") {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(labelId + action);
    try {
      const res = await fetch(`/api/documents/${documentId}/labels`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ label_id: labelId, action }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (action === "confirm") {
        setConfirmed((s) => new Set(s).add(labelId));
        setTimeout(() => router.refresh(), 1200);
      } else {
        setRemoved((s) => new Set(s).add(labelId));
        router.refresh();
      }
    } catch {
      /* the pill stays as it was; the user can try again */
    } finally {
      setBusy(null);
    }
  }

  const visible = labels.filter((l) => l.label && !removed.has(l.label.id));
  if (visible.length === 0) return null;

  return (
    <>
      {visible.map(({ status, label }) => {
        const justConfirmed = confirmed.has(label.id);
        if (status === "suggested" && !justConfirmed) {
          return (
            <span key={label.id} className="inline-flex items-center gap-0.5">
              <button
                onClick={(e) => act(e, label.id, "confirm")}
                title={`Confirm label ${label.name}`}
                className="pill bg-amber-100 text-amber-800 hover:bg-amber-200 transition-colors cursor-pointer"
              >
                {busy === label.id + "confirm" ? (
                  <Spinner className="h-3 w-3" />
                ) : (
                  <Circle className="h-3 w-3" />
                )}
                {label.proposed ? `new: ${label.name}?` : `${label.name}?`}
              </button>
              <button
                onClick={(e) => act(e, label.id, "remove")}
                title="Not this label"
                aria-label={`Remove suggestion ${label.name}`}
                className="h-5 w-5 rounded-full flex items-center justify-center text-amber-800/70 hover:bg-amber-100"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          );
        }
        if (justConfirmed) {
          return (
            <span key={label.id} className="pill bg-brand-green/15 text-brand-green">
              <Check className="h-3 w-3" />
              {label.name}
            </span>
          );
        }
        return (
          <span key={label.id} className="inline-flex items-center gap-0.5">
            <span className={`pill ${labelColor(label.color).pill}`}>
              <Tag className="h-3 w-3" />
              {label.name}
            </span>
            {removable && (
              <button
                onClick={(e) => act(e, label.id, "remove")}
                title="Remove label"
                aria-label={`Remove label ${label.name}`}
                className="h-5 w-5 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </span>
        );
      })}
    </>
  );
}
