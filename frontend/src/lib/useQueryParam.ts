"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** A URL query parameter, read on the client (null during server rendering). */
export function useQueryParam(name: string): string | null {
  return useSyncExternalStore(
    noop,
    () => new URLSearchParams(window.location.search).get(name),
    () => null,
  );
}

/** window.location.origin on the client ("" during server rendering). */
export function useOrigin(): string {
  return useSyncExternalStore(
    noop,
    () => window.location.origin,
    () => "",
  );
}
