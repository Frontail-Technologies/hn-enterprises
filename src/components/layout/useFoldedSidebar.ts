"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { useSidebar } from "@/components/ui/sidebar";

/** Wide editors (map, drawings): the app sidebar folds while the page is open and comes back after. */
export function useFoldedSidebar() {
  const sidebar = useSidebar();
  const wasOpen = useRef(sidebar.open);
  const setOpen = useEffectEvent((open: boolean) => sidebar.setOpen(open));
  useEffect(() => {
    const restore = wasOpen.current;
    setOpen(false);
    return () => setOpen(restore);
  }, []);
}
