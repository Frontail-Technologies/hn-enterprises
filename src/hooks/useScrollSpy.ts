"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Nearest ancestor that scrolls (the dashboard's main area), or the page. */
function scrollParent(element: HTMLElement | null): HTMLElement | null {
  for (let node = element?.parentElement ?? null; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

/**
 * Section nav for a long page: which section (by element id) is at the top
 * right now, and a function that scrolls smoothly to one. Clicking a section
 * marks it at once and keeps the mark while the scroll animation runs.
 */
export function useScrollSpy(ids: readonly string[], offset = 140): [string, (id: string) => void] {
  const [active, setActive] = useState(ids[0] ?? "");
  const lockedUntil = useRef(0);
  const idsKey = ids.join("|");

  useEffect(() => {
    const list = idsKey.split("|");
    const update = () => {
      if (Date.now() < lockedUntil.current) return;
      const scroller = scrollParent(document.getElementById(list[0]));
      const atBottom = scroller
        ? scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4
        : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let current = list[0];
      for (const id of list) {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        if (top === undefined) continue;
        // At the very bottom the last short sections can't reach the top: take the last one in view.
        if (top - offset <= 0 || (atBottom && top < window.innerHeight - 80)) current = id;
      }
      setActive(current);
    };
    const frame = requestAnimationFrame(update);
    document.addEventListener("scroll", update, { capture: true, passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", update);
    };
  }, [idsKey, offset]);

  const scrollTo = useCallback((id: string) => {
    const element = document.getElementById(id);
    if (!element) return;
    lockedUntil.current = Date.now() + 900;
    setActive(id);
    element.scrollIntoView({ behavior: "smooth", block: "start" });
    // Keep the place in the address without a re-render, so a refresh or a shared link comes back here.
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#${id}`);
  }, []);

  return [active, scrollTo];
}
