"use client";

import { useSyncExternalStore } from "react";

/**
 * Label text typed on the document page but not added yet, per document.
 * Shared so "Add", "Save & re-file" and "File it" can all save it, although
 * they are separate components on a server-rendered page.
 *
 * It lives outside React on purpose: router.refresh() rebuilds the whole page
 * here (root loading.tsx), which would otherwise wipe text being typed and the
 * "Saved" message.
 */
const pending = new Map<string, string>();
const listeners = new Set<() => void>();

export function setPendingLabel(documentId: string, name: string) {
  if (name) pending.set(documentId, name);
  else pending.delete(documentId);
  listeners.forEach((l) => l());
}

export function usePendingLabel(documentId: string): string {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => pending.get(documentId) || "",
    () => ""
  );
}

/**
 * Save the typed label on the document, confirmed. Returns false when nothing
 * was typed. Throws when saving fails; the text then stays in the box.
 */
export async function savePendingLabel(documentId: string): Promise<boolean> {
  const name = (pending.get(documentId) || "").trim();
  if (!name) return false;
  const res = await fetch(`/api/documents/${documentId}/labels`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, action: "add" }),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(`Label not saved: ${json.error || `HTTP ${res.status}`}`);
  }
  setPendingLabel(documentId, "");
  return true;
}

const notices = new Map<string, { text: string; at: number }>();

/** Remember a "Saved" message across the page rebuild after a save. */
export function rememberNotice(documentId: string, text: string) {
  notices.set(documentId, { text, at: Date.now() });
}

/** The message of a save in the last 8 seconds, if any. */
export function recentNotice(documentId: string): string | null {
  const n = notices.get(documentId);
  return n && Date.now() - n.at < 8000 ? n.text : null;
}
