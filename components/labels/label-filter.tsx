"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tag, X } from "lucide-react";
import { labelColor, type LabelRow } from "@/lib/labels-shared";

/**
 * Filter by labels (all of these / any of these) and by a receipt item
 * category such as "fruit". Reads and writes ?labels=, ?match= and ?item=,
 * keeping every other query param.
 */
export function LabelFilter({ labels, items }: { labels: LabelRow[]; items: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selected = (params.get("labels") || "").split(",").filter(Boolean);
  const match = params.get("match") === "any" ? "any" : "all";
  const item = params.get("item") || "";

  function go(update: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(update)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function toggle(id: string) {
    const set = new Set(selected);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    go({ labels: Array.from(set).join(",") || null });
  }

  if (labels.length === 0 && items.length === 0) return null;

  return (
    <div className="surface p-4 mb-5 space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="section-label">Labels</div>
        {selected.length > 1 && (
          <div className="flex gap-1" role="group" aria-label="Label match">
            {(["all", "any"] as const).map((m) => (
              <button
                key={m}
                onClick={() => go({ match: m === "all" ? null : "any" })}
                className={`pill border cursor-pointer ${
                  match === m
                    ? "bg-brand-charcoal text-white border-brand-charcoal"
                    : "bg-white text-foreground border-border hover:bg-muted"
                }`}
              >
                {m === "all" ? "All of these" : "Any of these"}
              </button>
            ))}
          </div>
        )}
      </div>
      {labels.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No labels yet. Make them under <a href="/labels" className="underline">Labels</a>.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {labels.map((l) => {
            const on = selected.includes(l.id);
            return (
              <button
                key={l.id}
                onClick={() => toggle(l.id)}
                aria-pressed={on}
                className={`pill border cursor-pointer transition-colors ${
                  on ? `${labelColor(l.color).pill} border-current` : "bg-white text-foreground border-border hover:bg-muted"
                }`}
              >
                <Tag className="h-3 w-3" />
                {l.name}
              </button>
            );
          })}
        </div>
      )}
      {items.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <label htmlFor="item-filter" className="section-label">Receipt item</label>
          <select
            id="item-filter"
            className="input w-auto text-sm py-1"
            value={item}
            onChange={(e) => go({ item: e.target.value || null })}
          >
            <option value="">Any item</option>
            {items.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          {(selected.length > 0 || item) && (
            <button
              onClick={() => go({ labels: null, match: null, item: null })}
              className="pill bg-muted cursor-pointer"
            >
              <X className="h-3 w-3" /> Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}
