"use client";

import { useCallback, useSyncExternalStore } from "react";

export function useSessionValue(key: string, eventName: string, fallback: string) {
  const subscribe = useCallback((onStoreChange: () => void) => {
    window.addEventListener(eventName, onStoreChange);
    return () => window.removeEventListener(eventName, onStoreChange);
  }, [eventName]);
  const getSnapshot = useCallback(() => sessionStorage.getItem(key) ?? fallback, [fallback, key]);
  const getServerSnapshot = useCallback(() => fallback, [fallback]);
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function setSessionValue(key: string, value: string | null, eventName: string) {
  if (value === null) {
    sessionStorage.removeItem(key);
  } else {
    sessionStorage.setItem(key, value);
  }
  window.dispatchEvent(new Event(eventName));
}
