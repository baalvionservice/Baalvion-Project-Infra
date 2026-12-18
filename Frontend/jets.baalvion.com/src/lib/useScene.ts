"use client";
import { useEffect, type RefObject } from "react";
import * as THREE from "three";

export type SceneApi = { frame: (t: number, dt: number) => void; resize?: (w: number, h: number) => void; dispose?: () => void };
/** Mounts a WebGL renderer on a canvas, runs `setup`, and only renders while the canvas is on screen. */
export function useScene(ref: RefObject<HTMLCanvasElement | null>, setup: (r: THREE.WebGLRenderer, canvas: HTMLCanvasElement) => SceneApi) {
  useEffect(() => {
    const canvas = ref.current; if (!canvas) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); }
    catch { return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const api = setup(renderer, canvas);
    const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); api.resize?.(w, h); };
    size();
    const ro = new ResizeObserver(size); ro.observe(canvas);
    let visible = true; const io = new IntersectionObserver(e => { visible = e[0].isIntersecting; }); io.observe(canvas);
    let raf = 0, last = performance.now();
    const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; if (visible) api.frame(now / 1000, dt); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); api.dispose?.(); renderer.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
