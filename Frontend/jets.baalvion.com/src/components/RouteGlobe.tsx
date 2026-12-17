"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useScene } from "@/lib/useScene";
import { destinations, hubs, airportNotes, categories, type City } from "@/content";
import AirportPicker from "@/components/AirportPicker";
import { countryName, useAirports } from "@/lib/airports";
import { km, rad } from "@/lib/util";

const v3 = (lat: number, lon: number, r = 1) => new THREE.Vector3(r * Math.cos(lat * rad) * Math.sin(lon * rad), r * Math.sin(lat * rad), r * Math.cos(lat * rad) * Math.cos(lon * rad));
function arcPoints(a: { lat: number; lon: number }, b: { lat: number; lon: number }, n = 80) {
  const A = v3(a.lat, a.lon), B = v3(b.lat, b.lon), w = Math.acos(Math.min(1, A.dot(B))) || 1e-4, pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, p = A.clone().multiplyScalar(Math.sin((1 - t) * w) / Math.sin(w)).add(B.clone().multiplyScalar(Math.sin(t * w) / Math.sin(w))); pts.push(p.normalize().multiplyScalar(1 + 0.2 * Math.sin(Math.PI * t) * Math.min(1, w / 1.1 + 0.12))); }
  return pts;
}
function label(text: string) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d")!;
  x.font = "600 30px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.lineWidth = 6; x.strokeStyle = "rgba(7,11,24,.9)"; x.strokeText(text, 128, 32); x.fillStyle = "#fff"; x.fillText(text, 128, 32);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false })); s.scale.set(0.5, 0.125, 1); s.renderOrder = 10; return s;
}

export default function RouteGlobe() {
  const cv = useRef<HTMLCanvasElement>(null);
  const [from, setFrom] = useState<City>(destinations[0]), [to, setTo] = useState<City>(() => destinations.find(d => d.code === "DXB")!);
  const [spinOn, setSpinOn] = useState(true);
  const sel = useRef({ from: destinations[0], to: destinations[0] }); sel.current = { from, to };
  const api = useRef<{ setRoute: (f: City, t: City) => void; zoom: (d: number) => void; recenter: () => void; auto: (on: boolean) => void } | null>(null);
  useEffect(() => { api.current?.setRoute(from, to); }, [from, to]);
  useEffect(() => { api.current?.auto(spinOn); }, [spinOn]);

  useScene(cv, (renderer, canvas) => {
    const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); let z = 5, zT = 5; cam.position.set(0, 0, z);
    const tilt = new THREE.Group(), spin = new THREE.Group(); tilt.add(spin); scene.add(tilt);
    // ocean: dark sphere with soft limb light
    spin.add(new THREE.Mesh(new THREE.SphereGeometry(0.995, 64, 48), new THREE.MeshBasicMaterial({ color: 0x0b1438 })));
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 64, 48), new THREE.ShaderMaterial({
      transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: "varying vec3 n; void main(){ n=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying vec3 n; void main(){ float i=pow(max(0.,.74-dot(n,vec3(0.,0.,1.))),3.); gl_FragColor=vec4(.3,.5,1.,1.)*i*1.3; }",
    })));
    // graticule
    const grat: number[] = [];
    for (let lat = -60; lat <= 60; lat += 30) for (let lon = -180; lon < 180; lon += 4) { const a = v3(lat, lon, 1.001), b = v3(lat, lon + 4, 1.001); grat.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    for (let lon = -180; lon < 180; lon += 30) for (let lat = -88; lat < 88; lat += 4) { const a = v3(lat, lon, 1.001), b = v3(lat + 4, lon, 1.001); grat.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(grat, 3));
    spin.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x1f2c66, transparent: true, opacity: 0.55 })));
    // land dots + borders (loaded async)
    const landMat = new THREE.PointsMaterial({ color: 0x7f97ff, size: 0.017, transparent: true, opacity: 0.95 });
    const bordMat = new THREE.LineBasicMaterial({ color: 0xa9b9ff, transparent: true, opacity: 0.7 });
    const disposables: { dispose: () => void }[] = [];
    fetch("/land.json").then(r => r.json()).then((a: number[]) => {
      const pos = new Float32Array((a.length / 2) * 3); for (let i = 0; i < a.length; i += 2) v3(a[i + 1], a[i], 1.002).toArray(pos, (i / 2) * 3);
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); spin.add(new THREE.Points(g, landMat)); disposables.push(g);
    });
    fetch("/borders.json").then(r => r.json()).then((ls: number[][]) => {
      const seg: number[] = [];
      for (const l of ls) for (let i = 0; i + 3 < l.length; i += 2) { if (Math.abs(l[i] - l[i + 2]) > 180) continue; const p = v3(l[i + 1], l[i], 1.003), q = v3(l[i + 3], l[i + 2], 1.003); seg.push(p.x, p.y, p.z, q.x, q.y, q.z); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(seg, 3)); spin.add(new THREE.LineSegments(g, bordMat)); disposables.push(g);
    });
    // pins + hit targets
    const pinOff = new THREE.MeshBasicMaterial({ color: 0xffffff }), pinOn = new THREE.MeshBasicMaterial({ color: 0xe9b44c });
    const pins: THREE.Mesh[] = [], hits: THREE.Mesh[] = [];
    destinations.forEach(c => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), pinOff); m.position.copy(v3(c.lat, c.lon, 1.006)); spin.add(m); pins.push(m);
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); h.position.copy(m.position); spin.add(h); hits.push(h);
    });
    const endA = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 10), pinOn), endB = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 10), pinOn); spin.add(endA, endB);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.026, 0.031, 48), new THREE.MeshBasicMaterial({ color: 0xe9b44c, transparent: true, side: THREE.DoubleSide })); spin.add(ring);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); spin.add(dot);
    const labFrom = label(""), labTo = label(""); spin.add(labFrom, labTo);
    let line: THREE.Line | null = null, pts: THREE.Vector3[] = [], prog = 0;
    let rotY = -70 * rad, rotX = 0.3, tY = rotY, tX = rotX, focus = 0, auto = true;
    const setLabel = (s: THREE.Sprite, text: string, p: THREE.Vector3) => { const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d")!; x.font = "600 30px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.lineWidth = 6; x.strokeStyle = "rgba(7,11,24,.9)"; x.strokeText(text, 128, 32); x.fillStyle = "#fff"; x.fillText(text, 128, 32); (s.material as THREE.SpriteMaterial).map?.dispose(); (s.material as THREE.SpriteMaterial).map = new THREE.CanvasTexture(c); s.position.copy(p.clone().normalize().multiplyScalar(1.09)); };
    const setRoute = (a: City, b: City) => {
      pts = arcPoints(a, b); prog = 0;
      if (line) { spin.remove(line); line.geometry.dispose(); }
      line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xe9b44c })); spin.add(line);
      endA.position.copy(v3(a.lat, a.lon, 1.008)); endB.position.copy(v3(b.lat, b.lon, 1.008));
      ring.position.copy(v3(b.lat, b.lon, 1.008)); ring.lookAt(ring.position.clone().multiplyScalar(2));
      setLabel(labFrom, a.city, v3(a.lat, a.lon)); setLabel(labTo, b.city, v3(b.lat, b.lon));
      const mid = pts[Math.floor(pts.length / 2)].clone().normalize(); const lat = Math.asin(mid.y) / rad, lon = Math.atan2(mid.x, mid.z) / rad;
      tY = -lon * rad; tX = Math.max(-1, Math.min(1, lat * rad * 0.85)); focus = 2.2;
    };
    api.current = { setRoute, zoom: d => { zT = Math.max(3.2, Math.min(7, zT + d)); }, recenter: () => setRoute(sel.current.from, sel.current.to), auto: on => { auto = on; } };
    setRoute(sel.current.from, sel.current.to);
    // pointer interaction
    let drag = false, lx = 0, ly = 0, sx = 0, sy = 0, vx = 0, idle = 0;
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    const down = (e: PointerEvent) => { drag = true; lx = sx = e.clientX; ly = sy = e.clientY; vx = 0; focus = 0; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; };
    const move = (e: PointerEvent) => { if (!drag) return; const k = 0.0045 * (z / 5); vx = (e.clientX - lx) * k; rotY += vx; rotX = Math.max(-1.25, Math.min(1.25, rotX + (e.clientY - ly) * k)); lx = e.clientX; ly = e.clientY; idle = 3; };
    const up = (e: PointerEvent) => {
      drag = false; canvas.style.cursor = "grab";
      if (Math.hypot(e.clientX - sx, e.clientY - sy) > 5) return;
      const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, cam);
      tilt.updateMatrixWorld(true); const hit = ray.intersectObjects([...hits, spin.children[0]])[0];
      if (hit) { const i = hits.indexOf(hit.object as THREE.Mesh); if (i >= 0 && destinations[i].code !== sel.current.from.code) setTo(destinations[i]); }
    };
    const key = (e: KeyboardEvent) => { const s = 0.12; if (e.key === "ArrowLeft") rotY -= s; else if (e.key === "ArrowRight") rotY += s; else if (e.key === "ArrowUp") rotX = Math.min(1.25, rotX + s); else if (e.key === "ArrowDown") rotX = Math.max(-1.25, rotX - s); else if (e.key === "+" || e.key === "=") zT = Math.max(3.2, zT - 0.5); else if (e.key === "-") zT = Math.min(7, zT + 0.5); else return; e.preventDefault(); focus = 0; idle = 3; };
    canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move); canvas.addEventListener("pointerup", up); canvas.addEventListener("keydown", key);
    return {
      resize(w, h) { cam.aspect = w / h; cam.fov = w < 520 ? 34 : 30; cam.updateProjectionMatrix(); },
      frame(t, dt) {
        idle = Math.max(0, idle - dt); z += (zT - z) * Math.min(1, dt * 5); cam.position.z = z;
        if (focus > 0) { focus -= dt; const k = Math.min(1, dt * 3.2); rotY += (tY - rotY) * k; rotX += (tX - rotX) * k; }
        else if (!drag) { rotY += vx; vx *= 0.94; if (auto && idle === 0) rotY += dt * 0.12; }
        spin.rotation.y = rotY; tilt.rotation.x = rotX;
        prog = Math.min(1, prog + dt * 0.6); const n = Math.floor(prog * (pts.length - 1)); line?.geometry.setDrawRange(0, n + 1);
        if (pts.length) dot.position.copy(pts[n]); const ph = (t * 1.1) % 1; ring.scale.setScalar(1 + ph * 1.3); (ring.material as THREE.MeshBasicMaterial).opacity = 1 - ph;
        const s = Math.max(0.6, z / 5); labFrom.scale.set(0.5 * s, 0.125 * s, 1); labTo.scale.set(0.5 * s, 0.125 * s, 1);
        renderer.render(scene, cam);
      },
      dispose() { canvas.removeEventListener("pointerdown", down); canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerup", up); canvas.removeEventListener("keydown", key); disposables.forEach(d => d.dispose()); },
    };
  });

  const a = from, b = to, d = km(a, b), mins = Math.round((d / 800) * 60 + 25);
  const fit = categories.find(c => c.range >= d * 1.15); const cat = fit ? fit.name : "Fuel stop needed";
  const all = useAirports(); const an = airportNotes(b); const cc = (b as { cc?: string }).cc ?? all.find(x => x.code === b.code)?.cc; const country = cc ? countryName(cc) : "";
  const pickBase = (c: City) => { setFrom(c); if (to.code === c.code) setTo(destinations.find(x => x.code !== c.code)!); };
  return (
    <div className="globe-grid">
      <div className="globe-box">
        <canvas ref={cv} className="gcan" tabIndex={0} aria-label="Interactive globe. Drag to rotate, arrow keys to rotate, plus and minus to zoom." />
        <div className="gctl" role="group" aria-label="Globe controls">
          <button onClick={() => api.current?.zoom(-0.6)} aria-label="Zoom in">+</button>
          <button onClick={() => api.current?.zoom(0.6)} aria-label="Zoom out">−</button>
          <button onClick={() => api.current?.recenter()} aria-label="Centre on route">◎</button>
          <button onClick={() => setSpinOn(s => !s)} aria-pressed={spinOn} aria-label="Toggle auto-rotation">{spinOn ? "❚❚" : "▶"}</button>
        </div>
        <p className="ghint mono">Drag to spin · tap a city · + / − to zoom</p>
      </div>
      <div className="pass">
        <div className="seg">{hubs.map(h => destinations.find(c => c.code === h)!).map(c => <button key={c.code} className={c.code === from.code ? "on" : ""} onClick={() => pickBase(c)} aria-label={"Depart from " + c.city}>{c.code}</button>)}</div>
        <div className="pickers"><AirportPicker label="Depart from (any airport in the world)" value={from} onChange={pickBase} /><AirportPicker label="Fly to (anywhere in the world)" value={to} onChange={x => x.code !== from.code && setTo(x)} /></div>
        <div className="route"><b>{a.code}</b><span className="plane">✈</span><b>{b.code}</b></div>
        <p className="muted">{a.city} to {b.city}{country ? ", " + country : ""}</p>
        <dl><div><dt>Distance</dt><dd>{d.toLocaleString("en-IN")} km</dd></div><div><dt>Estimated time</dt><dd>{Math.floor(mins / 60)}h {String(mins % 60).padStart(2, "0")}m</dd></div><div><dt>Suggested</dt><dd>{cat}</dd></div></dl>
        <div className="apt"><b>{b.airport}</b><span>Longest runway {an.m.toLocaleString("en-IN")} m · elevation {Math.round(b.elevFt * 0.3048).toLocaleString("en-IN")} m</span><span>Usually suits: {an.ok.length ? an.ok.join(", ") : "small aircraft only"}</span>{an.notes.map(n => <em key={n}>{n}</em>)}{!fit && <em>Beyond the nonstop range of most jets: expect a fuel stop.</em>}</div>
        <div className="dests">{destinations.filter(c => c.popular && c.code !== from.code).map(c => <button key={c.code} className={c.code === to.code ? "on" : ""} onClick={() => setTo(c)} title={c.city}>{c.code}</button>)}</div>
        <a className="btn" href="#book">Book this flight →</a>
        <p className="fine">Times and distances are estimates for planning, not a quote. Airport and aircraft limits are confirmed by the operator.</p>
      </div>
    </div>);
}
