import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensureLabel, setDocumentLabel } from "@/lib/services/labels";

export const runtime = "nodejs";

/**
 * POST /api/documents/[id]/labels
 * { label_id, action: "confirm" | "remove" }  — handle a suggestion
 * { label_id | name, action: "add" }          — add a label by hand (a new name creates it)
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  console.log("[api/documents/labels] POST start");
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const action = body.action as "confirm" | "remove" | "add";
  if (!["confirm", "remove", "add"].includes(action))
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });

  let labelId = typeof body.label_id === "string" ? body.label_id : "";
  if (!labelId && action === "add" && typeof body.name === "string") {
    const label = await ensureLabel(supabase, user.id, body.name);
    if (!label) return NextResponse.json({ error: "Could not create the label" }, { status: 400 });
    labelId = label.id;
  }
  if (!labelId) return NextResponse.json({ error: "No label given" }, { status: 400 });

  try {
    await setDocumentLabel(supabase, user.id, id, labelId, action);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 });
  }
  console.log("[api/documents/labels] POST end");
  return NextResponse.json({ ok: true, label_id: labelId });
}
