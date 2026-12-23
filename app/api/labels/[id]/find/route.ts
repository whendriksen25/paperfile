import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/**
 * GET /api/labels/[id]/find — likely documents for this label, for ticking:
 * dated inside the label's date range, or whose text matches the label name.
 * No AI. Documents already confirmed for the label are left out.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  console.log("[api/labels/find] GET start");
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: label } = await supabase
    .from("labels")
    .select("id, name, date_from, date_to")
    .eq("id", id)
    .maybeSingle();
  if (!label) return NextResponse.json({ error: "Label not found" }, { status: 404 });

  const fields = "id, title, sender, document_date, amount, currency, document_type";
  const found = new Map<string, Record<string, unknown> & { reason: string }>();

  if (label.date_from || label.date_to) {
    let q = supabase
      .from("documents")
      .select(fields)
      .neq("status", "deleted")
      .not("document_type", "in", "(bank_statement,multi_doc_scan)")
      .order("document_date", { ascending: true })
      .limit(200);
    if (label.date_from) q = q.gte("document_date", label.date_from);
    if (label.date_to) q = q.lte("document_date", label.date_to);
    const { data } = await q;
    for (const d of data || []) found.set(d.id, { ...d, reason: "date" });
  }
  const { data: textHits } = await supabase
    .from("documents")
    .select(fields)
    .neq("status", "deleted")
    .textSearch("fts", label.name, { type: "websearch", config: "simple" })
    .limit(100);
  for (const d of textHits || []) if (!found.has(d.id)) found.set(d.id, { ...d, reason: "text" });

  const { data: links } = await supabase
    .from("document_labels")
    .select("document_id, status")
    .eq("label_id", id);
  const status = new Map(
    ((links || []) as { document_id: string; status: string }[]).map((l) => [l.document_id, l.status])
  );
  const documents = Array.from(found.values())
    .filter((d) => status.get(String(d.id)) !== "confirmed")
    .map((d) => ({ ...d, suggested: status.get(String(d.id)) === "suggested" }));

  console.log("[api/labels/find] GET end", documents.length);
  return NextResponse.json({ documents });
}

/** POST /api/labels/[id]/find — confirm the label on the ticked documents. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  console.log("[api/labels/find] POST start");
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const ids = (Array.isArray(body.document_ids) ? body.document_ids : [])
    .map(String)
    .slice(0, 500);
  if (ids.length === 0) return NextResponse.json({ ok: true, count: 0 });
  const { error } = await supabase.from("document_labels").upsert(
    ids.map((document_id: string) => ({
      document_id,
      label_id: id,
      user_id: user.id,
      status: "confirmed",
      source: "find",
    })),
    { onConflict: "document_id,label_id" }
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await supabase.from("labels").update({ proposed: false }).eq("id", id);
  console.log("[api/labels/find] POST end", ids.length);
  return NextResponse.json({ ok: true, count: ids.length });
}
