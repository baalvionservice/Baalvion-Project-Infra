import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Image-based lighting so glossy paint reflects a believable environment. */
export function addEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene, intensity = 1) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = tex; (scene as any).environmentIntensity = intensity; pm.dispose();
}

const shape = (pts: [number, number][]) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
const bevelled = (s: THREE.Shape, depth: number, b = 0.025) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 6 });

// Business jet. Nose points to +Z, up is +Y. userData.update(t) drives the navigation lights.
export function makeJet(opts: { body?: number; accent?: number } = {}) {
  const paint = new THREE.MeshPhysicalMaterial({ color: opts.body ?? 0xf6f7fa, metalness: 0.25, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.06 });
  const accent = new THREE.MeshPhysicalMaterial({ color: opts.accent ?? 0xe9b44c, metalness: 0.7, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x06080f, metalness: 0.9, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x8b93a6, metalness: 0.95, roughness: 0.3 });
  const g = new THREE.Group();

  // fuselage — smooth profile through control points
  const curve = new THREE.SplineCurve([[0.02, -4.7], [0.16, -4.3], [0.3, -3.5], [0.44, -2.4], [0.53, -1.1], [0.57, 0.2], [0.57, 1.8], [0.53, 2.8], [0.43, 3.5], [0.28, 4.0], [0.12, 4.38], [0.0, 4.5]].map(([r, y]) => new THREE.Vector2(r, y)));
  const fus = new THREE.LatheGeometry(curve.getPoints(70), 56); fus.rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(fus, paint));

  // gold cheat-line: thin tubes that follow the fuselage skin on both sides
  const pts2 = curve.getPoints(140); // (r, y) pairs, y runs tail -> nose
  const radiusAt = (z: number) => { for (let i = 1; i < pts2.length; i++) if (pts2[i].y >= z) { const t = (z - pts2[i - 1].y) / (pts2[i].y - pts2[i - 1].y || 1); return pts2[i - 1].x + (pts2[i].x - pts2[i - 1].x) * t; } return 0.05; };
  for (const [ang, rad, col] of [[-0.12, 0.016, 0xe9b44c], [-0.27, 0.007, 0xe9b44c]] as [number, number, number][]) for (const s of [1, -1]) {
    const path = new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => { const z = -3.7 + (i / 39) * 7.4; const r = radiusAt(z) + 0.004; return new THREE.Vector3(s * r * Math.cos(ang), r * Math.sin(ang), z); }));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(path, 80, rad, 6, false), new THREE.MeshPhysicalMaterial({ color: col, metalness: 0.7, roughness: 0.25, clearcoat: 1 })));
  }
  // windshield + cockpit side glass
  const ws = new THREE.Mesh(new THREE.SphereGeometry(0.42, 28, 14), glass); ws.scale.set(0.78, 0.4, 0.95); ws.position.set(0, 0.25, 3.12); ws.rotation.x = -0.28; g.add(ws);
  // cabin windows
  const win = new THREE.CapsuleGeometry(0.034, 0.075, 4, 10);
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) {
    const w = new THREE.Mesh(win, glass); w.scale.set(0.28, 1, 1); w.position.set(s * 0.553, 0.2, -2.2 + i * 0.47); w.rotation.set(Math.PI / 2, 0, 0); w.rotation.z = s * 0.34; g.add(w);
  }

  // wings: swept, tapered, with dihedral and winglets
  const wingGeo = bevelled(shape([[0, 0.8], [3.8, -0.8], [3.8, -1.22], [0, -1.4]]), 0.07); wingGeo.rotateX(Math.PI / 2); wingGeo.translate(0, 0.035, 0);
  const wlGeo = bevelled(shape([[0.25, 0], [-0.3, 0], [-0.62, 0.78], [-0.3, 0.78]]), 0.035, 0.012); wlGeo.rotateY(-Math.PI / 2);
  const fairing = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.7, 8, 20), paint); fairing.rotation.x = Math.PI / 2; fairing.scale.set(1.5, 1, 0.55); fairing.position.set(0, -0.28, 0.0); g.add(fairing);
  for (const s of [1, -1]) {
    const pivot = new THREE.Group(); pivot.position.set(0, -0.22, 0.25); pivot.rotation.z = s * 0.065; g.add(pivot);
    const w = new THREE.Mesh(wingGeo, paint); w.scale.x = s; pivot.add(w);
    const wl = new THREE.Mesh(wlGeo, paint); wl.position.set(s * 3.82, 0, -1.0); wl.rotation.z = s * -0.2; pivot.add(wl);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.34), accent); cap.position.set(s * 3.86, 0.76, -1.28); cap.rotation.z = s * -0.2; pivot.add(cap);
    // nav lights: red port (left, -x), green starboard
    const lc = s > 0 ? 0x3cff7a : 0xff3b3b;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: lc })); lamp.position.set(s * 3.84, 0.04, -0.85); pivot.add(lamp);
    // flaps hint
    const flap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.02, 0.05), new THREE.MeshStandardMaterial({ color: 0xb9bdca })); flap.position.set(s * 1.2, 0.07, -1.06); flap.rotation.z = s * 0.03; pivot.add(flap);
  }

  // T-tail
  const fin = bevelled(shape([[0, 0], [1.05, 1.9], [1.75, 1.9], [1.55, 0]]), 0.07); fin.rotateY(Math.PI / 2); fin.translate(-0.035, 0.28, -2.55); g.add(new THREE.Mesh(fin, paint));
  const finStripe = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.8, 0.5), accent); finStripe.position.set(0, 1.7, -3.55); finStripe.rotation.x = -0.42; g.add(finStripe);
  const tailGeo = bevelled(shape([[0, 0.38], [1.45, -0.42], [1.45, -0.72], [0, -0.62]]), 0.05, 0.02); tailGeo.rotateX(Math.PI / 2);
  for (const s of [1, -1]) { const t = new THREE.Mesh(tailGeo, paint); t.position.set(0, 2.16, -3.6); t.scale.x = s; g.add(t); }
  const bullet = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.5, 6, 12), paint); bullet.rotation.x = Math.PI / 2; bullet.position.set(0, 2.2, -3.65); g.add(bullet);

  // engines on pylons
  const nac = new THREE.LatheGeometry(new THREE.SplineCurve([[0.1, -0.85], [0.19, -0.7], [0.235, -0.2], [0.23, 0.4], [0.2, 0.75], [0.15, 0.82]].map(([r, y]) => new THREE.Vector2(r, y))).getPoints(30), 36); nac.rotateX(Math.PI / 2);
  const lip = new THREE.TorusGeometry(0.16, 0.03, 10, 32);
  const glows: THREE.Mesh[] = [];
  for (const s of [1, -1]) {
    const e = new THREE.Mesh(nac, paint); e.position.set(s * 0.86, 0.44, -3.0); g.add(e);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 1.1), paint); pylon.position.set(s * 0.68, 0.32, -3.0); pylon.rotation.z = s * 0.35; g.add(pylon);
    const l = new THREE.Mesh(lip, metal); l.position.set(s * 0.86, 0.44, -2.17); g.add(l);
    const fanDisc = new THREE.Mesh(new THREE.CircleGeometry(0.16, 28), glass); fanDisc.position.set(s * 0.86, 0.44, -2.19); g.add(fanDisc);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 20), metal); cone.rotation.x = -Math.PI / 2; cone.position.set(s * 0.86, 0.44, -3.95); g.add(cone);
    const gl = new THREE.Mesh(new THREE.CircleGeometry(0.13, 24), new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.8 })); gl.rotation.y = Math.PI; gl.position.set(s * 0.86, 0.44, -3.84); gl.name = "glow"; g.add(gl); glows.push(gl);
  }
  // belly strobe + tail strobe
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); strobe.position.set(0, 2.3, -4.35); g.add(strobe);
  // a faint ground-style contact shadow is skipped: the jet is airborne.
  g.userData.update = (t: number) => {
    strobe.visible = (t % 1.3) < 0.09 || (t % 1.3) > 0.2 && (t % 1.3) < 0.27;
    for (const m of glows) m.scale.setScalar(1 + Math.sin(t * 28) * 0.05);
  };
  return g;
}

export function cloudTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d")!; const gr = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, "rgba(255,255,255,0.95)"); gr.addColorStop(0.5, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
/** Loads the real business-jet model (CC0, mint.gg), centred and scaled to the procedural jet's size. Nose to +Z. */
export function loadRealJet(): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    new GLTFLoader().load("/models/business-jet.glb", (gltf) => {
      const model = gltf.scene; const box = new THREE.Box3().setFromObject(model); const size = box.getSize(new THREE.Vector3());
      const wrap = new THREE.Group(); wrap.add(model);
      if (size.x > size.z) model.rotation.y = Math.PI / 2; // make the fuselage run along Z
      const b2 = new THREE.Box3().setFromObject(wrap); const s2 = b2.getSize(new THREE.Vector3()); const c = b2.getCenter(new THREE.Vector3());
      model.position.sub(c); wrap.scale.setScalar(9.2 / Math.max(s2.x, s2.z));
      model.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { const mat = m.material as THREE.MeshStandardMaterial; if (mat && "envMapIntensity" in mat) mat.envMapIntensity = 1.2; } });
      wrap.userData.update = () => {}; resolve(wrap);
    }, undefined, reject);
  });
}
