"use client";

import { useEffect, useRef, useState } from "react";
import { compressImageInBrowser } from "@/lib/utils/compress-image-client";

/**
 * Suggests a name for combined photos by letting the AI read page 1.
 * `firstPage` is the first photo while combining is on, otherwise null. Each
 * photo is read once; changing the first photo reads the new one. A failure
 * only means there is no suggestion.
 */
export function useFirstPageName(firstPage: { id: string; file: File } | null) {
  const [suggestion, setSuggestion] = useState<{ id: string; name: string | null } | null>(null);
  const known = useRef(new Map<string, string | null>());
  const id = firstPage?.id ?? null;
  // The file object is replaced by its compressed version while uploading;
  // only a different photo (id) may start a new request.
  const file = useRef<File | null>(null);
  file.current = firstPage?.file ?? null;

  useEffect(() => {
    if (!id || !file.current) return;
    if (known.current.has(id)) {
      setSuggestion({ id, name: known.current.get(id) ?? null });
      return;
    }
    const abort = new AbortController();
    const source = file.current;
    (async () => {
      let name: string | null = null;
      try {
        const small = await compressImageInBrowser(source, { maxDimension: 1568, quality: 0.8 });
        if (abort.signal.aborted) return;
        const res = await fetch("/api/upload/suggest-name", {
          method: "POST",
          headers: { "content-type": "image/jpeg" },
          body: small,
          signal: abort.signal,
        });
        if (res.ok) name = (await res.json()).name || null;
      } catch (e) {
        if (!abort.signal.aborted) console.warn("[suggest-name] no suggestion", e);
      }
      if (abort.signal.aborted) return;
      known.current.set(id, name);
      setSuggestion({ id, name });
    })();
    return () => abort.abort();
  }, [id]);

  const current = id && suggestion?.id === id ? suggestion : null;
  return { name: current?.name ?? null, reading: !!id && !current };
}
