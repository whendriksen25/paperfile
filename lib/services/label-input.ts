import { LABEL_COLORS } from "@/lib/labels-shared";

/** Validate the body of a label create/update. */
export function cleanLabelInput(body: Record<string, unknown>, partial = false) {
  const out: Record<string, unknown> = {};
  if (body.name !== undefined || !partial) {
    const name = String(body.name ?? "").trim().replace(/\s+/g, " ");
    if (!name) return { error: "Give the label a name." };
    if (name.length > 60) return { error: "Keep the name under 60 characters." };
    out.name = name;
  }
  if (body.color !== undefined) {
    const c = String(body.color);
    if (!LABEL_COLORS[c]) return { error: "Unknown colour." };
    out.color = c;
  }
  for (const k of ["date_from", "date_to"]) {
    if (body[k] === undefined) continue;
    const v = body[k] ? String(body[k]) : null;
    if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { error: "Dates must look like 2026-08-01." };
    out[k] = v;
  }
  if (out.date_from && out.date_to && String(out.date_from) > String(out.date_to))
    return { error: "The start date is after the end date." };
  if (body.proposed === false) out.proposed = false;
  return out;
}
