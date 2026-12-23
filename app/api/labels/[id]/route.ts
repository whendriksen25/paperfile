import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { syncDateSuggestions, type LabelRow } from "@/lib/services/labels";
import { cleanLabelInput } from "@/lib/services/label-input";

export const runtime = "nodejs";

/** PATCH /api/labels/[id] — rename, recolour, set dates, or keep a proposed label. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  console.log("[api/labels/id] PATCH start");
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const input = cleanLabelInput(await request.json().catch(() => ({})), true);
  if ("error" in input) return NextResponse.json({ error: input.error }, { status: 400 });
  const { data: before } = await supabase
    .from("labels")
    .select("date_from, date_to")
    .eq("id", id)
    .maybeSingle();
  const { data, error } = await supabase
    .from("labels")
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, name, color, date_from, date_to, proposed")
    .single();
  if (error) {
    const msg = error.code === "23505" ? "You already have a label with this name." : error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  // Refresh date suggestions when the dates changed, or when this label never
  // had any (made before this existed). A plain rename leaves them alone, so
  // suggestions the user removed don't come back.
  let suggestFailed = false;
  try {
    let refresh = before?.date_from !== data.date_from || before?.date_to !== data.date_to;
    if (!refresh && (data.date_from || data.date_to)) {
      const { data: any } = await supabase
        .from("document_labels")
        .select("document_id")
        .eq("label_id", id)
        .eq("source", "date")
        .limit(1);
      refresh = !any || any.length === 0;
    }
    if (refresh) await syncDateSuggestions(supabase, user.id, data as LabelRow);
  } catch (e) {
    console.error("[api/labels/id] date suggestions failed", e);
    suggestFailed = true;
  }
  console.log("[api/labels/id] PATCH end");
  return NextResponse.json({ label: data, suggest_failed: suggestFailed });
}

/** DELETE /api/labels/[id] — remove the label from every document and delete it. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  console.log("[api/labels/id] DELETE start");
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { error } = await supabase.from("labels").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  console.log("[api/labels/id] DELETE end");
  return NextResponse.json({ ok: true });
}
