"use client";
import { useRef, useState } from "react";
import * as THREE from "three";
import { useScene } from "@/lib/useScene";
import { makeJet, addEnvironment, loadRealJet } from "@/lib/jet";
import { categories } from "@/content";
import { progress, lerp, clamp } from "@/lib/util";

export default function Fleet() {
  const sec = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const [idx, setIdx] = useState(0); const cur = useRef(0);
  const c = categories[idx];
  useScene(cv, (renderer) => {
    const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100); cam.position.set(0, 3.5, 16); cam.lookAt(0, 0, 0); addEnvironment(renderer, scene, 1);
    scene.add(new THREE.HemisphereLight(0xdbe5ff, 0x3a3f66, 0.6));
    const k = new THREE.DirectionalLight(0xffe0b8, 2.6); k.position.set(6, 8, 6); scene.add(k);
    const r = new THREE.DirectionalLight(0x6f98ff, 1.8); r.position.set(-7, 2, -6); scene.add(r);
    let jet = makeJet(); const rig = new THREE.Group(); rig.add(jet); loadRealJet().then(m => { rig.remove(jet); jet = m; rig.add(m); }).catch(() => {}); scene.add(rig);
    const grid = new THREE.GridHelper(30, 30, 0x2b3a78, 0x1a2350); grid.position.y = -1.6; scene.add(grid);
    let size = 0.62, yaw = -0.6;
    return {
      resize(w, h) { cam.aspect = w / h; cam.fov = w < h ? 48 : 30; cam.updateProjectionMatrix(); rig.position.x = w > 900 ? -2.2 : 0; },
      frame(t, dt) {
        const p = progress(sec.current!); const i = Math.min(categories.length - 1, Math.floor(p * categories.length));
        if (i !== cur.current) { cur.current = i; setIdx(i); }
        size = lerp(size, categories[cur.current].length, Math.min(1, dt * 3)); rig.scale.setScalar(size * 0.88);
        yaw = lerp(yaw, -0.6 + p * 2.2, Math.min(1, dt * 4)); rig.rotation.y = yaw + Math.sin(t * 0.5) * 0.08; rig.rotation.x = 0.12; rig.position.y = -0.7 + Math.sin(t) * 0.08;
        jet.userData.update(t); renderer.render(scene, cam);
      },
    };
  });
  const bar = (v: number, max: number) => ({ width: clamp(v / max) * 100 + "%" });
  return (
    <section id="fleet" ref={sec} className="fleet">
      <div className="stick dark">
        <div className="bigword" aria-hidden>{c.name.split(" ")[0]}</div>
        <canvas ref={cv} className="full" />
        <div className="fl-top"><p className="eyebrow">Aircraft categories</p><h2>Choose by size, not by tail number.</h2></div>
        <div className="fl-card">
          <p className="mono muted">Category {idx + 1} of {categories.length}</p>
          <h3>{c.name}</h3><p className="muted">{c.ex}</p>
          <div className="meter"><span>Seats</span><i><b style={bar(c.seatsN, 19)} /></i><em>{c.seats}</em></div>
          <div className="meter"><span>Typical range</span><i><b style={bar(c.range, 12500)} /></i><em>{c.range.toLocaleString("en-IN")} km</em></div>
          <div className="meter"><span>Cruise</span><i><b style={bar(c.cruise - 600, 330)} /></i><em>{c.cruise} km/h</em></div>
          <p className="muted">Best for: {c.best}. Figures are typical for the class; your broker confirms the exact aircraft.</p>
          <a className="btn" href="#book">Request a quote →</a>
        </div>
        <div className="chips">{categories.map((x, i) => <span key={x.name} className={i === idx ? "on" : ""} />)}</div>
      </div>
    </section>);
}
