import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Labels (topics) — spec "Labels (topics) with suggestions", 2026-12-23.
 * A document has one profile but can carry several labels. A label link is
 * either "suggested" (AI, date range) or "confirmed" (the user clicked).
 * Only confirmed links count for filters, reports and search.
 */

type Db = SupabaseClient;

import type { LabelRow } from "@/lib/labels-shared";
export type { LabelRow, DocLabel } from "@/lib/labels-shared";
export { LABEL_COLORS, labelColor } from "@/lib/labels-shared";

/** PostgREST embed for a document's labels: use inside a documents select. */
export const DOC_LABELS_EMBED =
  "doc_labels:document_labels(status, label:labels(id, name, color, date_from, date_to, proposed))";

/** Parse "?labels=a,b" into label ids. */
export function parseLabelIds(raw: string | null | undefined): string[] {
  return (raw || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[0-9a-f-]{36}$/i.test(s));
}

/**
 * Document ids that carry the given labels (confirmed only).
 * match "all" = every label must be on the document, "any" = at least one.
 */
export async function documentIdsForLabels(
  db: Db,
  labelIds: string[],
  match: "all" | "any"
): Promise<string[]> {
  if (labelIds.length === 0) return [];
  const { data } = await db
    .from("document_labels")
    .select("document_id, label_id")
    .eq("status", "confirmed")
    .in("label_id", labelIds)
    .limit(10000);
  const counts = new Map<string, Set<string>>();
  for (const r of (data || []) as { document_id: string; label_id: string }[]) {
    const s = counts.get(r.document_id) || new Set<string>();
    s.add(r.label_id);
    counts.set(r.document_id, s);
  }
  return Array.from(counts.entries())
    .filter(([, s]) => (match === "all" ? s.size === labelIds.length : s.size > 0))
    .map(([id]) => id);
}

/** Documents whose confirmed labels have a name containing `text`. */
export async function documentIdsForLabelText(db: Db, text: string): Promise<string[]> {
  const t = text.trim().replace(/[%_,()"]/g, "");
  if (t.length < 2) return [];
  const { data: labels } = await db
    .from("labels")
    .select("id")
    .ilike("name", `%${t}%`)
    .limit(50);
  const ids = ((labels || []) as { id: string }[]).map((l) => l.id);
  return documentIdsForLabels(db, ids, "any");
}

/**
 * Search filter used by the library and /api/documents: full-text match
 * OR a confirmed label whose name matches. Returns the PostgREST `or`
 * string, or null when plain textSearch is enough.
 */
export async function labelAwareSearch(db: Db, text: string): Promise<string | null> {
  const ids = await documentIdsForLabelText(db, text);
  if (ids.length === 0) return null;
  const quoted = `"${text.replace(/["\\]/g, " ")}"`;
  return `fts.wfts(simple).${quoted},id.in.(${ids.slice(0, 500).join(",")})`;
}

/** jsonb containment filter value for one receipt item category, e.g. "fruit". */
export function itemCategoryFilter(token: string) {
  return { line_items: [{ category_path: [token.trim().toLowerCase()] }] };
}

/**
 * Confirm or remove a label on a document, or add one by hand.
 * Confirming an AI-proposed label also keeps the label itself.
 * Removing the last link of a still-proposed label deletes that label.
 */
export async function setDocumentLabel(
  db: Db,
  userId: string,
  documentId: string,
  labelId: string,
  action: "confirm" | "remove" | "add"
) {
  if (action === "remove") {
    const { error } = await db
      .from("document_labels")
      .delete()
      .eq("document_id", documentId)
      .eq("label_id", labelId);
    if (error) throw error;
    const { data: label } = await db
      .from("labels")
      .select("proposed")
      .eq("id", labelId)
      .maybeSingle();
    if (label?.proposed) {
      const { count } = await db
        .from("document_labels")
        .select("label_id", { count: "exact", head: true })
        .eq("label_id", labelId);
      if (!count) await db.from("labels").delete().eq("id", labelId);
    }
    return;
  }
  const { error } = await db.from("document_labels").upsert(
    {
      document_id: documentId,
      label_id: labelId,
      user_id: userId,
      status: "confirmed",
      source: action === "add" ? "manual" : undefined,
    },
    { onConflict: "document_id,label_id" }
  );
  if (error) throw error;
  await db.from("labels").update({ proposed: false }).eq("id", labelId).eq("proposed", true);
}

/** Confirm every suggested label on a document (used by "File it"). */
export async function confirmSuggestedLabels(db: Db, documentId: string) {
  const { data } = await db
    .from("document_labels")
    .update({ status: "confirmed" })
    .eq("document_id", documentId)
    .eq("status", "suggested")
    .select("label_id");
  const ids = ((data || []) as { label_id: string }[]).map((r) => r.label_id);
  if (ids.length) {
    await db.from("labels").update({ proposed: false }).in("id", ids).eq("proposed", true);
  }
}

/** Find or create a label by name (case-insensitive). */
export async function ensureLabel(
  db: Db,
  userId: string,
  name: string,
  opts: { proposed?: boolean } = {}
): Promise<LabelRow | null> {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!clean) return null;
  const { data: existing } = await db
    .from("labels")
    .select("id, name, color, date_from, date_to, proposed")
    .ilike("name", clean.replace(/[%_]/g, "\\$&"))
    .limit(1);
  if (existing && existing.length) return existing[0] as LabelRow;
  const { data, error } = await db
    .from("labels")
    .insert({ user_id: userId, name: clean, proposed: !!opts.proposed })
    .select("id, name, color, date_from, date_to, proposed")
    .single();
  if (error) {
    console.warn("[labels] create failed", error.message);
    return null;
  }
  return data as LabelRow;
}

const NO_LABEL_TYPES = new Set(["bank_statement", "multi_doc_scan"]);

/**
 * Add label SUGGESTIONS to a freshly analysed document:
 *   1. date range: the document date falls inside a label's from–to
 *   2. AI: the fast model picks from the user's labels, or proposes one new
 * Never confirms anything and never throws — a failure only means no
 * suggestion. Called with the service-role client after analysis.
 */
export async function suggestLabelsForDocument(admin: Db, documentId: string) {
  try {
    const { data: doc } = await admin
      .from("documents")
      .select(
        "id, user_id, document_type, document_date, title, summary, sender, tags, purchase_category, extracted_fields"
      )
      .eq("id", documentId)
      .maybeSingle();
    if (!doc || NO_LABEL_TYPES.has(doc.document_type || "")) return;

    const { data: labelData } = await admin
      .from("labels")
      .select("id, name, color, date_from, date_to, proposed")
      .eq("user_id", doc.user_id)
      .limit(300);
    const labels = (labelData || []) as LabelRow[];
    const { data: linked } = await admin
      .from("document_labels")
      .select("label_id")
      .eq("document_id", documentId);
    const already = new Set(((linked || []) as { label_id: string }[]).map((r) => r.label_id));

    const suggestions = new Map<string, "date" | "ai">();
    if (doc.document_date) {
      for (const l of labels) {
        if (l.proposed || (!l.date_from && !l.date_to)) continue;
        if (l.date_from && doc.document_date < l.date_from) continue;
        if (l.date_to && doc.document_date > l.date_to) continue;
        suggestions.set(l.id, "date");
      }
    }

    const ef = (doc.extracted_fields || {}) as Record<string, unknown>;
    const items = Array.isArray(ef.line_items)
      ? (ef.line_items as Record<string, unknown>[])
          .slice(0, 25)
          .map((li) => `${li.description ?? ""} [${Array.isArray(li.category_path) ? li.category_path.join(">") : ""}]`)
      : [];
    const block = [
      `Title: ${doc.title ?? ""}`,
      `Type: ${doc.document_type ?? ""}`,
      `Date: ${doc.document_date ?? ""}`,
      `Sender: ${doc.sender ?? ""}`,
      `Summary: ${doc.summary ?? ""}`,
      `Tags: ${(doc.tags || []).join(", ")}`,
      items.length ? `Items:\n${items.join("\n")}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const { suggestLabels } = await import("@/lib/ai/suggest-labels");
    const accepted = labels.filter((l) => !l.proposed);
    const ai = await suggestLabels(block, accepted.map((l) => l.name));
    if (ai) {
      for (const name of ai.existing) {
        const l = accepted.find((x) => x.name.toLowerCase() === name.toLowerCase());
        if (l && !suggestions.has(l.id)) suggestions.set(l.id, "ai");
      }
      if (ai.new_label && !accepted.some((l) => l.name.toLowerCase() === ai.new_label!.toLowerCase())) {
        const created = await ensureLabel(admin, doc.user_id, ai.new_label, { proposed: true });
        if (created && !suggestions.has(created.id)) suggestions.set(created.id, "ai");
      }
    }

    const rows = Array.from(suggestions.entries())
      .filter(([id]) => !already.has(id))
      .map(([label_id, source]) => ({
        document_id: documentId,
        label_id,
        user_id: doc.user_id,
        status: "suggested",
        source,
      }));
    if (rows.length) {
      const { error } = await admin
        .from("document_labels")
        .upsert(rows, { onConflict: "document_id,label_id", ignoreDuplicates: true });
      if (error) console.warn("[labels] suggestion insert failed", error.message);
    }
  } catch (e) {
    console.warn("[labels] suggestLabelsForDocument failed", e);
  }
}

/**
 * Suggest a label on documents that are already archived: every document
 * dated inside the label's range gets an unconfirmed "date" suggestion, and
 * unconfirmed date suggestions that no longer match are removed. Confirmed
 * labels and AI suggestions are never touched. Returns how many documents
 * match. Throws on a database error.
 */
export async function syncDateSuggestions(
  db: Db,
  userId: string,
  label: LabelRow
): Promise<number> {
  const matching = new Set<string>();
  if (!label.proposed && (label.date_from || label.date_to)) {
    const PAGE = 1000;
    for (let offset = 0; ; offset += PAGE) {
      let q = db
        .from("documents")
        .select("id, document_type")
        .eq("user_id", userId)
        .neq("status", "deleted")
        .order("id")
        .range(offset, offset + PAGE - 1);
      if (label.date_from) q = q.gte("document_date", label.date_from);
      if (label.date_to) q = q.lte("document_date", label.date_to);
      const { data, error } = await q;
      if (error) throw error;
      const rows = (data || []) as { id: string; document_type: string | null }[];
      for (const d of rows) {
        if (!NO_LABEL_TYPES.has(d.document_type || "")) matching.add(d.id);
      }
      if (rows.length < PAGE) break;
    }
  }

  const { data: old, error: oldErr } = await db
    .from("document_labels")
    .select("document_id")
    .eq("label_id", label.id)
    .eq("status", "suggested")
    .eq("source", "date");
  if (oldErr) throw oldErr;
  const stale = ((old || []) as { document_id: string }[])
    .map((r) => r.document_id)
    .filter((id) => !matching.has(id));
  for (let i = 0; i < stale.length; i += 100) {
    const { error } = await db
      .from("document_labels")
      .delete()
      .eq("label_id", label.id)
      .eq("status", "suggested")
      .eq("source", "date")
      .in("document_id", stale.slice(i, i + 100));
    if (error) throw error;
  }

  const rows = Array.from(matching).map((document_id) => ({
    document_id,
    label_id: label.id,
    user_id: userId,
    status: "suggested",
    source: "date",
  }));
  for (let i = 0; i < rows.length; i += 500) {
    // Existing links (confirmed, AI) win: duplicates are left as they are.
    const { error } = await db
      .from("document_labels")
      .upsert(rows.slice(i, i + 500), {
        onConflict: "document_id,label_id",
        ignoreDuplicates: true,
      });
    if (error) throw error;
  }
  return matching.size;
}
