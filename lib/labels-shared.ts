/** Label types and colours, safe to use in browser components. */

export interface LabelRow {
  id: string;
  name: string;
  color: string;
  date_from: string | null;
  date_to: string | null;
  proposed: boolean;
}

export interface DocLabel {
  status: "suggested" | "confirmed";
  label: LabelRow;
}

/** Tailwind classes per label colour (confirmed pills, dots). */
export const LABEL_COLORS: Record<string, { pill: string; dot: string }> = {
  purple: { pill: "bg-brand-purple/10 text-brand-purple", dot: "bg-brand-purple" },
  green: { pill: "bg-brand-green/15 text-brand-green", dot: "bg-brand-green" },
  blue: { pill: "bg-sky-100 text-sky-800", dot: "bg-sky-500" },
  orange: { pill: "bg-orange-100 text-orange-800", dot: "bg-orange-500" },
  pink: { pill: "bg-pink-100 text-pink-800", dot: "bg-pink-500" },
  gray: { pill: "bg-muted text-foreground", dot: "bg-gray-400" },
};

export function labelColor(color: string | null | undefined) {
  return LABEL_COLORS[color || ""] || LABEL_COLORS.purple;
}

