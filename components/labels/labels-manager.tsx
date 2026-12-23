"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Search, Trash2, Pencil, Check, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { LABEL_COLORS, labelColor, type LabelRow } from "@/lib/labels-shared";
import { formatDate, formatMoney } from "@/lib/utils/format";

type Label = LabelRow & { confirmed: number; suggested: number };
type Draft = { name: string; color: string; date_from: string; date_to: string };
const SUGGEST_FAILED =
  "The label is saved, but suggesting it on older documents failed. Use Find documents, or save again.";
const EMPTY: Draft = { name: "", color: "purple", date_from: "", date_to: "" };

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return json;
}

function toBody(d: Draft) {
  return { name: d.name, color: d.color, date_from: d.date_from || null, date_to: d.date_to || null };
}

export function LabelsManager() {
  const [labels, setLabels] = useState<Label[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [findFor, setFindFor] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const j = await call("/api/labels", "GET");
      setLabels(j.labels);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load labels");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const j = await call("/api/labels", "POST", toBody(draft));
      setDraft(EMPTY);
      await load();
      setFindFor(j.label.id);
      if (j.suggest_failed) setError(SUGGEST_FAILED);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  const own = (labels || []).filter((l) => !l.proposed);
  const proposed = (labels || []).filter((l) => l.proposed);

  return (
    <>
      <Card>
        <div className="section-label mb-3">New label</div>
        <form onSubmit={create} className="space-y-3">
          <DraftFields draft={draft} setDraft={setDraft} />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={saving || !draft.name.trim()}>
            {saving ? <Spinner /> : "Add label"}
          </Button>
        </form>
      </Card>

      {proposed.length > 0 && (
        <Card>
          <div className="section-label mb-1">Proposed by the AI</div>
          <p className="text-xs text-muted-foreground mb-3">
            New labels the AI suggested on documents. Keep one to use it, or delete it.
          </p>
          <div className="space-y-2">
            {proposed.map((l) => (
              <LabelLine key={l.id} label={l} onChanged={load} findOpen={false} onFind={() => {}} proposed />
            ))}
          </div>
        </Card>
      )}

      <Card>
        <div className="section-label mb-3">Your labels</div>
        {labels === null ? (
          <Spinner />
        ) : own.length === 0 ? (
          <p className="text-sm text-muted-foreground">No labels yet. Add your first one above.</p>
        ) : (
          <div className="space-y-2">
            {own.map((l) => (
              <LabelLine
                key={l.id}
                label={l}
                onChanged={load}
                findOpen={findFor === l.id}
                onFind={() => setFindFor(findFor === l.id ? null : l.id)}
              />
            ))}
          </div>
        )}
      </Card>
    </>
  );
}

function DraftFields({ draft, setDraft }: { draft: Draft; setDraft: (d: Draft) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="space-y-1.5 sm:col-span-2">
        <span className="section-label">Name</span>
        <input
          className="input"
          value={draft.name}
          maxLength={60}
          placeholder="Holiday Cádiz 2026"
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </label>
      <label className="space-y-1.5">
        <span className="section-label">From (optional)</span>
        <input type="date" className="input" value={draft.date_from} onChange={(e) => setDraft({ ...draft, date_from: e.target.value })} />
      </label>
      <label className="space-y-1.5">
        <span className="section-label">To (optional)</span>
        <input type="date" className="input" value={draft.date_to} onChange={(e) => setDraft({ ...draft, date_to: e.target.value })} />
      </label>
      <div className="space-y-1.5 sm:col-span-2">
        <span className="section-label">Colour</span>
        <div className="flex gap-2">
          {Object.keys(LABEL_COLORS).map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => setDraft({ ...draft, color: c })}
              aria-label={`Colour ${c}`}
              className={`h-7 w-7 rounded-full ${LABEL_COLORS[c].dot} ${
                draft.color === c ? "ring-2 ring-offset-2 ring-brand-charcoal" : ""
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function LabelLine({
  label,
  onChanged,
  findOpen,
  onFind,
  proposed = false,
}: {
  label: Label;
  onChanged: () => void;
  findOpen: boolean;
  onFind: () => void;
  proposed?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>({
    name: label.name,
    color: label.color,
    date_from: label.date_from || "",
    date_to: label.date_to || "",
  });
  const [sureDelete, setSureDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setEditing(false);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  const dates =
    label.date_from || label.date_to
      ? `${label.date_from ? formatDate(label.date_from) : "…"} – ${label.date_to ? formatDate(label.date_to) : "…"}`
      : null;

  return (
    <div className="border border-border rounded-xl p-3">
      {editing ? (
        <div className="space-y-3">
          <DraftFields draft={draft} setDraft={setDraft} />
          <div className="flex gap-2">
            <Button onClick={() => run(async () => {
                const j = await call(`/api/labels/${label.id}`, "PATCH", toBody(draft));
                if (j.suggest_failed) throw new Error(SUGGEST_FAILED);
              })} disabled={busy}>
              {busy ? <Spinner /> : "Save"}
            </Button>
            <button className="pill bg-muted" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 flex-wrap">
          <span className={`h-3 w-3 rounded-full shrink-0 ${labelColor(label.color).dot}`} />
          <div className="min-w-0 flex-1">
            <div className="font-bold text-sm">{label.name}</div>
            <div className="text-xs text-muted-foreground">
              {dates ? `${dates} · ` : ""}
              <Link href={`/inbox?labels=${label.id}`} className="hover:underline">
                {label.confirmed} {label.confirmed === 1 ? "document" : "documents"}
              </Link>
              {label.suggested > 0 && ` · ${label.suggested} suggested`}
            </div>
          </div>
          {proposed ? (
            <button
              className="pill bg-brand-green/15 text-brand-green cursor-pointer"
              onClick={() => run(() => call(`/api/labels/${label.id}`, "PATCH", { proposed: false }))}
            >
              <Check className="h-3 w-3" /> Keep
            </button>
          ) : (
            <>
              <button className="pill bg-muted cursor-pointer" onClick={onFind}>
                <Search className="h-3 w-3" /> Find documents
              </button>
              <button className="pill bg-muted cursor-pointer" onClick={() => setEditing(true)} aria-label="Edit label">
                <Pencil className="h-3 w-3" /> Edit
              </button>
            </>
          )}
          {sureDelete ? (
            <>
              <button
                className="pill bg-destructive/10 text-destructive cursor-pointer"
                onClick={() => run(() => call(`/api/labels/${label.id}`, "DELETE"))}
              >
                Delete from all documents?
              </button>
              <button className="pill bg-muted cursor-pointer" onClick={() => setSureDelete(false)} aria-label="Cancel delete">
                <X className="h-3 w-3" />
              </button>
            </>
          ) : (
            <button className="pill bg-muted cursor-pointer" onClick={() => setSureDelete(true)} aria-label="Delete label">
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      )}
      {error && <p className="text-xs text-destructive mt-2">{error}</p>}
      {findOpen && !editing && <FindPanel label={label} onDone={onChanged} />}
    </div>
  );
}

interface Candidate {
  id: string;
  title: string | null;
  sender: string | null;
  document_date: string | null;
  amount: number | null;
  currency: string | null;
  reason: "date" | "text";
  suggested: boolean;
}

function FindPanel({ label, onDone }: { label: Label; onDone: () => void }) {
  const [docs, setDocs] = useState<Candidate[] | null>(null);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    call(`/api/labels/${label.id}/find`, "GET")
      .then((j) => {
        setDocs(j.documents);
        // Pre-tick documents dated inside the range or already suggested.
        setTicked(new Set(j.documents.filter((d: Candidate) => d.reason === "date" || d.suggested).map((d: Candidate) => d.id)));
      })
      .catch(() => setDocs([]));
  }, [label.id]);

  async function save() {
    setBusy(true);
    try {
      const j = await call(`/api/labels/${label.id}/find`, "POST", { document_ids: Array.from(ticked) });
      setResult(`Added "${label.name}" to ${j.count} ${j.count === 1 ? "document" : "documents"}.`);
      setDocs((d) => (d || []).filter((x) => !ticked.has(x.id)));
      setTicked(new Set());
      onDone();
    } catch (e) {
      setResult(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 border-t border-border pt-3">
      {docs === null ? (
        <Spinner />
      ) : docs.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {result || "No other likely documents found. Tip: give the label a date range."}
        </p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground mb-2">
            Tick the documents that belong to this label. Ticked: dated inside the range or already suggested.
          </p>
          <div className="max-h-80 overflow-auto space-y-1">
            {docs.map((d) => (
              <label key={d.id} className="flex items-center gap-2 text-sm py-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ticked.has(d.id)}
                  onChange={() =>
                    setTicked((s) => {
                      const n = new Set(s);
                      if (n.has(d.id)) n.delete(d.id);
                      else n.add(d.id);
                      return n;
                    })
                  }
                />
                <span className="truncate flex-1">{d.title || d.sender || "Untitled"}</span>
                <span className="text-xs text-muted-foreground shrink-0">
                  {d.document_date ? formatDate(d.document_date) : ""}
                  {d.amount != null ? ` · ${formatMoney(d.amount, d.currency)}` : ""}
                  {d.reason === "text" ? " · name match" : ""}
                </span>
              </label>
            ))}
          </div>
          <div className="flex items-center gap-3 mt-3">
            <Button onClick={save} disabled={busy || ticked.size === 0}>
              {busy ? <Spinner /> : `Add label to ${ticked.size} ${ticked.size === 1 ? "document" : "documents"}`}
            </Button>
            {result && <span className="text-xs text-brand-green">{result}</span>}
          </div>
        </>
      )}
    </div>
  );
}
