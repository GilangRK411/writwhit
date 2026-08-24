"use client";

import { useSyncExternalStore } from "react";

// Subscribe to a no-op external store purely to detect client mount without
// using setState-in-effect (which is flagged by react-hooks lint).
// Use this when you need to defer a render to after hydration (e.g. to read
// resolvedTheme or window.scrollY on the client only).
const emptySubscribe = () => () => {};
function getMounted() {
  return typeof window !== "undefined";
}
function getServerSnapshot() {
  return false;
}

export function useMounted(): boolean {
  return useSyncExternalStore(emptySubscribe, getMounted, getServerSnapshot);
}
