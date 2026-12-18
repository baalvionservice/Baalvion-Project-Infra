"use client";
import { useRef } from "react";
import * as THREE from "three";
import { useScene } from "@/lib/useScene";
import { makeJet, cloudTexture, addEnvironment, loadRealJet } from "@/lib/jet";
import { clamp, lerp, ss, eio, progress } from "@/lib/util";

const KF: { p: number; pos: [number, number, number]; look: [number, number, number] }[] = [
  { p: 0, pos: [10, 1.2, 12], look: [-4.4, -0.3, 0] },
  { p: 0.3, pos: [-9, 2.2, 8], look: [1.6, 0.4, 0.5] },
  { p: 0.55, pos: [3, 7, -12], look: [0, 0, 1] },
  { p: 0.78, pos: [-5, -0.8, 7], look: [0, 0.2, 0] },
  { p: 1, pos: [0, 0.6, 14], look: [0, 0.2, 0] },
];

export default function Hero() {
  const sec = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const t1 = useRef<HTMLDivElement>(null), t2 = useRef<HTMLDivElement>(null), t3 = useRef<HTMLDivElement>(null), t4 = useRef<HTMLDivElement>(null);
  const alt = useRef<HTMLSpanElement>(null), bar = useRef<HTMLElement>(null);

  useScene(cv, (renderer) => {
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 400); addEnvironment(renderer, scene, 0.9);
    // sky dome
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() } },
      vertexShader: "varying vec3 v; void main(){ v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "uniform vec3 top,mid,bot; varying vec3 v; void main(){ float h=v.y; vec3 c=h>0.?mix(mid,top,smoothstep(0.,.7,h)):mix(mid,bot,smoothstep(0.,-.4,h)); gl_FragColor=vec4(c,1.); }",
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), skyMat));
    const SKY = [
      { top: "#243a7a", mid: "#f0a768", bot: "#f6d2a0" },
      { top: "#0f1d4a", mid: "#d9823f", bot: "#c46a4a" },
      { top: "#070d26", mid: "#2a2f66", bot: "#161a3e" },
      { top: "#03050f", mid: "#10173a", bot: "#080b20" },
    ].map(s => ({ top: new THREE.Color(s.top), mid: new THREE.Color(s.mid), bot: new THREE.Color(s.bot) }));
    // stars
    const sp = new Float32Array(900 * 3); for (let i = 0; i < 900; i++) { const a = Math.random() * 6.283, b = Math.acos(Math.random() * 0.9 + 0.1), r = 180; sp.set([r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a)], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.9, transparent: true, opacity: 0, depthWrite: false })); scene.add(stars);
    // lights
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x8a6a55, 0.5));
    const key = new THREE.DirectionalLight(0xfff0dc, 2.6); key.position.set(8, 6, 6); scene.add(key);
    const rim = new THREE.DirectionalLight(0x7aa2ff, 1.6); rim.position.set(-8, 3, -8); scene.add(rim);
    // jet
    const rig = new THREE.Group(); let jet = makeJet(); rig.add(jet); loadRealJet().then(m => { rig.remove(jet); jet = m; rig.add(m); }).catch(() => {}); scene.add(rig);
    // clouds
    const tex = cloudTexture(); const clouds: THREE.Sprite[] = [];
    for (let i = 0; i < 70; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false }));
      const sc = 8 + Math.random() * 16; s.scale.set(sc * 1.6, sc * 0.7, 1);
      s.position.set((Math.random() - 0.5) * 90, -5.5 - Math.random() * 4, 20 - Math.random() * 90); (s as any).v = 1.5 + Math.random() * 2.5; clouds.push(s); scene.add(s);
    }
    const tmpC = new THREE.Color(); let narrow = false;
    return {
      resize(w, h) { cam.aspect = w / h; narrow = w < h; cam.fov = w < h ? 52 : 34; cam.updateProjectionMatrix(); },
      frame(t, dt) {
        const p = progress(sec.current!);
        // sky by progress
        const f = p * (SKY.length - 1), i = Math.min(SKY.length - 2, Math.floor(f)), k = f - i;
        for (const key2 of ["top", "mid", "bot"] as const) (skyMat.uniforms[key2].value as THREE.Color).copy(SKY[i][key2]).lerp(SKY[i + 1][key2], k);
        stars.material.opacity = ss(0.45, 0.95, p);
        // camera path
        let a = KF[0], b = KF[1]; for (let j = 0; j < KF.length - 1; j++) if (p >= KF[j].p) { a = KF[j]; b = KF[j + 1]; }
        const q = eio(clamp((p - a.p) / (b.p - a.p)));
        cam.position.set(lerp(a.pos[0], b.pos[0], q), lerp(a.pos[1], b.pos[1], q), lerp(a.pos[2], b.pos[2], q));
        cam.lookAt(lerp(a.look[0], b.look[0], q), lerp(a.look[1], b.look[1], q), lerp(a.look[2], b.look[2], q));
        // jet motion
        rig.scale.setScalar(narrow ? 0.62 : 1); rig.position.x = narrow ? -3.3 : 0; rig.position.y = Math.sin(t * 0.9) * 0.12 + (narrow ? 2.2 : 0); rig.rotation.z = Math.sin(t * 0.6) * 0.05 + Math.sin(p * 6.283) * 0.12; rig.rotation.x = -0.03 + Math.sin(t * 0.7) * 0.015;
        jet.userData.update(t);
        // clouds streaming past
        tmpC.set(0xffffff).lerp(new THREE.Color(0xf2b27a), ss(0, 0.4, p)).lerp(new THREE.Color(0x2a3160), ss(0.4, 0.9, p));
        for (const c of clouds) { c.position.z -= (c as any).v * dt * (1.5 + p * 2); if (c.position.z < -75) c.position.z = 25; (c.material as THREE.SpriteMaterial).color.copy(tmpC); }
        // overlays
        const win = (el: HTMLDivElement | null, a0: number, a1: number, b0: number, b1: number) => { if (!el) return; const o = ss(a0, a1, p) * (1 - ss(b0, b1, p)); el.style.opacity = String(o); el.style.transform = `translateY(${(1 - ss(a0, a1, p)) * 40 - ss(b0, b1, p) * 40}px)`; el.style.pointerEvents = o > 0.5 ? "auto" : "none"; };
        win(t1.current, -0.1, 0.01, 0.16, 0.26); win(t2.current, 0.26, 0.34, 0.46, 0.54); win(t3.current, 0.56, 0.64, 0.74, 0.82); win(t4.current, 0.84, 0.92, 1.1, 1.2);
        if (alt.current) alt.current.textContent = "FL" + String(Math.round(ss(0, 0.3, p) * 410)).padStart(3, "0");
        if (bar.current) bar.current.style.width = p * 100 + "%";
        renderer.render(scene, cam);
      },
      dispose() { tex.dispose(); scene.traverse(o => { (o as THREE.Mesh).geometry?.dispose?.(); }); },
    };
  });

  return (
    <section id="journey" ref={sec} className="journey">
      <div className="stick">
        <canvas ref={cv} className="full" />
        <div className="vig" />
        <div className="hud mono"><span>BAALVION JETS · FLIGHT 001</span><span ref={alt}>FL000</span><span className="trk"><i ref={bar as any} /></span></div>
        <div className="ov" ref={t1}>
          <p className="eyebrow">Any airport · Any country · Any hour</p>
          <h1>Private jet charter from any airport to anywhere in the world.</h1>
          <p className="lead">Fly when you want, land where you want.</p>
          <div className="cta"><a className="btn" href="#book">Request a flight →</a><a className="ghost" href="#routes">Explore routes</a></div>
        </div>
        <div className="ov" ref={t2}><p className="eyebrow">Options, not guesses</p><h2>Aircraft options with all-in prices, from one broker.</h2></div>
        <div className="ov" ref={t3}><p className="eyebrow">Concierge, 24/7</p><h2>Every hour of the day, someone picks up.</h2></div>
        <div className="ov" ref={t4}><p className="eyebrow">Wheels up</p><h2>Where to?</h2><div className="cta"><a className="btn" href="#book">Get a quote →</a></div></div>
        <div className="scrollhint mono">Scroll to fly</div>
      </div>
    </section>);
}
