import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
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
  console.log("[api/labels/id] PATCH end");
  return NextResponse.json({ label: data });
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
