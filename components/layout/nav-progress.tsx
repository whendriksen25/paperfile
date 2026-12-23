"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Thin bar at the top while a clicked link is loading. Replaces the root
 * loading.tsx, which made every router.refresh() rebuild the whole page.
 */
export function NavProgress() {
  const pathname = usePathname();
  const params = useSearchParams();
  const [active, setActive] = useState(false);

  // Arrived.
  useEffect(() => setActive(false), [pathname, params]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function onClick(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname + url.search === window.location.pathname + window.location.search) return;
      setActive(true);
      // Never leave the bar running if the page doesn't change.
      clearTimeout(timer);
      timer = setTimeout(() => setActive(false), 15000);
    }
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      clearTimeout(timer);
    };
  }, []);

  if (!active) return null;
  return (
    <div
      role="status"
      aria-label="Loading"
      className="fixed top-0 inset-x-0 h-1 z-50 overflow-hidden bg-brand-purple/15"
    >
      <div className="h-full w-1/3 bg-brand-purple animate-progress-slide" />
    </div>
  );
}
