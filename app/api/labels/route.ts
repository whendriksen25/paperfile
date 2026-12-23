import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { syncDateSuggestions, type LabelRow } from "@/lib/services/labels";
import { cleanLabelInput } from "@/lib/services/label-input";

export const runtime = "nodejs";

/** GET /api/labels — the user's labels with confirmed/suggested counts. */
export async function GET() {
  console.log("[api/labels] GET start");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [{ data: labels, error }, { data: links }] = await Promise.all([
    supabase.from("labels").select("id, name, color, date_from, date_to, proposed").order("name"),
    supabase.from("document_labels").select("label_id, status").limit(20000),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const counts = new Map<string, { confirmed: number; suggested: number }>();
  for (const l of (links || []) as { label_id: string; status: string }[]) {
    const c = counts.get(l.label_id) || { confirmed: 0, suggested: 0 };
    if (l.status === "confirmed") c.confirmed++;
    else c.suggested++;
    counts.set(l.label_id, c);
  }
  console.log("[api/labels] GET end");
  return NextResponse.json({
    labels: (labels || []).map((l) => ({ ...l, ...(counts.get(l.id) || { confirmed: 0, suggested: 0 }) })),
  });
}

/** POST /api/labels — create a label. */
export async function POST(request: Request) {
  console.log("[api/labels] POST start");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const input = cleanLabelInput(await request.json().catch(() => ({})));
  if ("error" in input) return NextResponse.json({ error: input.error }, { status: 400 });
  const { data, error } = await supabase
    .from("labels")
    .insert({ ...input, user_id: user.id })
    .select("id, name, color, date_from, date_to, proposed")
    .single();
  if (error) {
    const msg = error.code === "23505" ? "You already have a label with this name." : error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  // A label with dates is suggested on matching older documents right away.
  let suggestFailed = false;
  if (data.date_from || data.date_to) {
    try {
      await syncDateSuggestions(supabase, user.id, data as LabelRow);
    } catch (e) {
      console.error("[api/labels] date suggestions failed", e);
      suggestFailed = true;
    }
  }
  console.log("[api/labels] POST end");
  return NextResponse.json({ label: data, suggest_failed: suggestFailed });
}
