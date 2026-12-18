"use client";
import { useCallback, useEffect, useState } from "react";
// The open section lives in the address (#requests, #requests/JQ-1234), so refresh, back and shared links all work.
export function useHashRoute(valid: string[], fallback: string) {
  const key = valid.join("|");
  const parse = useCallback(() => {
    const h = decodeURIComponent(window.location.hash.replace(/^#\/?/, ""));
    const [id, ...rest] = h.split("/");
    return { id: key.split("|").includes(id) ? id : fallback, arg: rest.join("/") };
  }, [key, fallback]);
  const [route, setRoute] = useState({ id: fallback, arg: "" });
  useEffect(() => { const f = () => setRoute(parse()); f(); window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, [parse]);
  const go = useCallback((id: string, arg = "") => { window.location.hash = arg ? `${id}/${encodeURIComponent(arg)}` : id; window.scrollTo({ top: 0 }); }, []);
  return { id: route.id, arg: route.arg, go };
}
