/**
 * A file name the user typed when combining photos. It is stored on the row as
 * extracted_fields._custom_filename and wins over the automatic
 * YYYYMMDD_{sender} name every time the file is moved in storage.
 */
export const CUSTOM_NAME_KEY = "_custom_filename";

/** Clean what the user typed: no extension, no characters a path can't have. */
export function cleanFilenameBase(input: string): string {
  return input
    .trim()
    .replace(/\.[a-zA-Z0-9]{1,8}$/, "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/^[._]+|[._]+$/g, "")
    .slice(0, 120);
}

/**
 * The user's own name for a document row, if there is one. The row needs either
 * extracted_fields or `custom_filename:extracted_fields->>_custom_filename`.
 */
export function customFilename(row: {
  custom_filename?: string | null;
  extracted_fields?: unknown;
}): string | null {
  if (row.custom_filename) return row.custom_filename;
  const ef = row.extracted_fields as Record<string, unknown> | null | undefined;
  const v = ef?.[CUSTOM_NAME_KEY];
  return typeof v === "string" && v ? v : null;
}
