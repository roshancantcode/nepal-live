// Vehicles built from simple shapes, in metres. x = right, y = forward, z = up.
import * as T from './vendor/three.module.min.js';

const mat = (color, shine = 30, extra) => new T.MeshPhongMaterial({ color, shininess: shine, ...extra });
const add = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
const box = (w, l, h) => new T.BoxGeometry(w, l, h);
const rod = (r, l, r2 = r) => new T.CylinderGeometry(r2, r, l, 14);
const ball = (r) => new T.SphereGeometry(r, 20, 14);
// A flat wing from an outline of [x, y] points.
const slab = (pts, thick) => { const s = new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y))); const g = new T.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }); g.translate(0, 0, -thick / 2); return g; };
const both = (pts) => [...pts, ...pts.slice().reverse().map(([x, y]) => [-x, y])];
// A bar between two points.
const bar = (g, a, b, r, m) => { const v = new T.Vector3(...b).sub(new T.Vector3(...a)); const o = add(g, rod(r, v.length()), m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()); return o; };

const WHITE = 0xf4f2ee; const RED = 0xc8203a; const BLUE = 0x173f8a; const DARK = 0x1c1f24; const CHROME = 0xd8dce0;

function jet() {
  const g = new T.Group(); const w = mat(WHITE, 60); const glass = mat(DARK, 120);
  add(g, new T.CapsuleGeometry(2, 30, 8, 22), w);
  add(g, rod(2.03, 30), mat(BLUE, 50)).scale.set(1, 1, 0.16);
  add(g, box(2.7, 1.3, 0.8), glass, 0, 16.1, 0.75, -0.35);
  add(g, slab(both([[0, 5], [2, 3.5], [17, -5.5], [17, -7.2], [2, -3.5]]), 0.4), w, 0, 0, -0.9);
  add(g, slab(both([[0, -13], [6.2, -16.6], [6.2, -17.8], [0, -16.6]]), 0.25), w, 0, 0, 0.7);
  add(g, slab([[-11.5, 1.4], [-15.4, 7.6], [-17.8, 7.6], [-16.4, 1.4]], 0.3), mat(RED), 0, 0, 0, Math.PI / 2, Math.PI / 2, 0);
  for (const s of [-1, 1]) {
    add(g, rod(1.05, 4.2, 1.2), w, s * 5.6, 1.4, -2);
    add(g, rod(0.95, 0.1), glass, s * 5.6, 3.52, -2);
    add(g, slab([[0, 0], [0.9, 2.2], [0.3, 2.2], [-0.9, 0]], 0.12), mat(RED), s * 17, -6.4, -0.8, Math.PI / 2, Math.PI / 2, 0);
  }
  return { group: g, tick() {} };
}

function otter() {
  const g = new T.Group(); const w = mat(WHITE, 50); const dark = mat(DARK, 100); const red = mat(RED, 50); const spin = [];
  add(g, new T.CapsuleGeometry(0.85, 8.4, 8, 18), w, 0, 0.6, 0);
  add(g, rod(0.87, 9), mat(BLUE), 0, 0.6, 0).scale.set(1, 1, 0.2);
  add(g, rod(0.25, 5, 0.84), w, 0, -6, 0.14, -0.08);
  add(g, box(1.35, 1.1, 0.62), dark, 0, 4.3, 0.55, -0.3);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) add(g, box(0.05, 0.42, 0.36), dark, s * 0.84, 2.6 - i * 0.95, 0.24);
  add(g, box(19.8, 1.9, 0.22), w, 0, 1.2, 1.12);
  for (const s of [-1, 1]) add(g, box(1.6, 1.92, 0.24), red, s * 9.1, 1.2, 1.12);
  add(g, box(6.2, 1.2, 0.14), w, 0, -8.2, 1.5);
  add(g, slab([[-6.8, 0.3], [-7.6, 3.2], [-8.9, 3.2], [-8.9, 0.3]], 0.16), red, 0, 0, 0, Math.PI / 2, Math.PI / 2, 0);
  for (const s of [-1, 1]) {
    add(g, new T.CapsuleGeometry(0.42, 2.2, 6, 14), w, s * 2.9, 1.9, 0.82);
    const p = new T.Group(); p.position.set(s * 2.9, 3.6, 0.82);
    for (let i = 0; i < 3; i++) { const b = add(p, box(0.16, 0.05, 1.3), dark); b.rotation.y = (i * Math.PI * 2) / 3; b.position.set(Math.sin(b.rotation.y) * 0.65, 0, Math.cos(b.rotation.y) * 0.65); }
    add(p, new T.CylinderGeometry(1.32, 1.32, 0.02, 28), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, depthWrite: false }));
    g.add(p); spin.push(p);
    bar(g, [s * 0.7, 0.2, -0.5], [s * 1.75, 0.2, -1.5], 0.08, dark);
    add(g, new T.TorusGeometry(0.28, 0.15, 8, 18), dark, s * 1.85, 0.2, -1.55, 0, Math.PI / 2);
    bar(g, [s * 0.8, 1.2, -0.5], [s * 3.4, 1.2, 1.05], 0.05, w);
  }
  bar(g, [0, 4.6, -0.6], [0, 4.7, -1.5], 0.07, dark);
  add(g, new T.TorusGeometry(0.24, 0.12, 8, 18), dark, 0, 4.7, -1.6, 0, Math.PI / 2);
  return { group: g, tick(dt, v) { for (const p of spin) p.rotation.y += dt * (25 + v.power * 30); } };
}

function heli() {
  const g = new T.Group(); const red = mat(RED, 70); const w = mat(WHITE, 60); const dark = mat(DARK, 120);
  add(g, ball(1.25), red, 0, 0.6, 0).scale.set(0.8, 1.6, 0.95);
  add(g, ball(1.1), dark, 0, 1.35, 0.16).scale.set(0.8, 1.2, 0.82);
  add(g, rod(0.14, 5.4, 0.42), w, 0, -3.7, 0.45);
  add(g, slab([[-5.9, 0.2], [-6.5, 1.6], [-7, 1.6], [-6.7, 0.2]], 0.1), red, 0, 0, 0, Math.PI / 2, Math.PI / 2, 0);
  add(g, rod(0.1, 0.7), dark, 0, 0.1, 1.4, Math.PI / 2);
  const rotor = new T.Group(); rotor.position.set(0, 0.1, 1.75);
  for (let i = 0; i < 3; i++) { const b = add(rotor, box(0.26, 5.3, 0.04), dark); const a = (i * Math.PI * 2) / 3; b.rotation.z = -a; b.position.set(Math.sin(a) * 2.65, Math.cos(a) * 2.65, 0); }
  const disc = add(rotor, new T.CylinderGeometry(5.35, 5.35, 0.02, 40), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.09, depthWrite: false }), 0, 0, 0, Math.PI / 2); disc.renderOrder = 2;
  const tail = new T.Group(); tail.position.set(0.2, -6.4, 0.75); add(tail, box(0.05, 0.14, 1.7), dark); add(tail, box(0.05, 1.7, 0.14), dark);
  g.add(rotor, tail);
  for (const s of [-1, 1]) { bar(g, [s * 1, 2, -1.45], [s * 1, -1.5, -1.45], 0.06, dark); bar(g, [s * 0.6, 1.1, -0.8], [s * 1, 1.1, -1.45], 0.05, dark); bar(g, [s * 0.6, -0.5, -0.8], [s * 1, -0.5, -1.45], 0.05, dark); }
  return { group: g, tick(dt) { rotor.rotation.z += dt * 28; tail.rotation.x += dt * 45; } };
}

function bullet() {
  const g = new T.Group(); const paint = mat(0x5d1019, 110); const chrome = mat(CHROME, 160, { specular: 0xffffff }); const dark = mat(DARK, 40); const rubber = mat(0x111214, 8); const gold = mat(0xd9a441, 90); const wheels = [];
  const wheel = (y) => {
    const w = new T.Group(); w.position.set(0, y, 0.33);
    add(w, new T.TorusGeometry(0.28, 0.055, 10, 30), rubber, 0, 0, 0, 0, Math.PI / 2);
    add(w, new T.TorusGeometry(0.235, 0.014, 6, 30), chrome, 0, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 9; i++) add(w, rod(0.004, 0.47), chrome, 0, 0, 0, (i * Math.PI) / 9);
    add(w, rod(0.05, 0.13), chrome, 0, 0, 0, 0, 0, Math.PI / 2);
    wheels.push(w); return w;
  };
  g.add(wheel(-0.62));
  const front = new T.Group(); front.position.set(0, 0.5, 0.78); g.add(front);
  const fw = wheel(0); fw.position.set(0, 0.22, -0.45); front.add(fw);
  for (const s of [-1, 1]) bar(front, [s * 0.085, 0.22, -0.45], [s * 0.085, 0, 0.12], 0.02, chrome);
  add(front, new T.TorusGeometry(0.32, 0.055, 6, 16, Math.PI * 0.62), paint, 0, 0.22, -0.45, Math.PI * 0.16, Math.PI / 2, 0, 'YXZ').scale.z = 1.5;
  add(front, ball(0.105), dark, 0, 0.1, 0.1).scale.set(1, 0.9, 1);
  add(front, rod(0.095, 0.03), mat(0xfff3cf, 100, { emissive: 0xffe9ad, emissiveIntensity: 0.8 }), 0, 0.19, 0.1);
  bar(front, [-0.36, -0.12, 0.27], [-0.1, 0, 0.2], 0.014, chrome); bar(front, [0.36, -0.12, 0.27], [0.1, 0, 0.2], 0.014, chrome); bar(front, [-0.1, 0, 0.2], [0.1, 0, 0.2], 0.014, chrome);
  for (const s of [-1, 1]) { add(front, rod(0.022, 0.12), rubber, s * 0.39, -0.14, 0.28, 0, 0, Math.PI / 2); bar(front, [s * 0.28, -0.09, 0.27], [s * 0.34, -0.06, 0.42], 0.006, chrome); add(front, ball(0.05), dark, s * 0.35, -0.06, 0.44).scale.set(1.2, 0.3, 0.9); }
  add(g, ball(0.2), paint, 0, 0.2, 0.83).scale.set(0.78, 1.5, 0.78);
  for (const s of [-1, 1]) add(g, box(0.006, 0.3, 0.04), gold, s * 0.156, 0.2, 0.85);
  add(g, box(0.26, 0.56, 0.09), dark, 0, -0.32, 0.83);
  add(g, ball(0.13), dark, 0, -0.58, 0.83).scale.set(1, 1, 0.38);
  add(g, new T.TorusGeometry(0.33, 0.065, 6, 16, Math.PI * 0.7), paint, 0, -0.62, 0.33, Math.PI * 0.18, Math.PI / 2, 0).scale.z = 1.4;
  add(g, box(0.05, 0.03, 0.05), mat(0xff2a1a, 60, { emissive: 0xff1a0a, emissiveIntensity: 0.9 }), 0, -0.96, 0.62);
  add(g, box(0.17, 0.02, 0.11), mat(RED), 0, -0.98, 0.5);
  add(g, rod(0.1, 0.24), mat(0x9a9da1, 60), 0, 0.12, 0.58, Math.PI / 2 - 0.1);
  for (let i = 0; i < 6; i++) add(g, rod(0.125, 0.012), chrome, 0, 0.12 + i * 0.004, 0.5 + i * 0.036, Math.PI / 2 - 0.1);
  add(g, box(0.2, 0.44, 0.2), mat(0xaeb1b5, 80), 0, 0, 0.37);
  add(g, rod(0.1, 0.23), chrome, 0, 0.06, 0.37, 0, 0, Math.PI / 2);
  add(g, box(0.23, 0.2, 0.17), paint, 0, -0.24, 0.57);
  bar(g, [0.13, 0.2, 0.62], [0.15, 0.3, 0.3], 0.021, chrome); bar(g, [0.15, 0.3, 0.3], [0.17, -0.2, 0.27], 0.021, chrome); bar(g, [0.17, -0.2, 0.27], [0.18, -0.95, 0.36], 0.042, chrome);
  for (const s of [-1, 1]) bar(g, [s * 0.12, -0.62, 0.33], [s * 0.13, -0.46, 0.72], 0.025, chrome);
  bar(g, [0, 0.46, 0.8], [0, 0.26, 0.33], 0.024, dark);
  // Rider
  const coat = mat(0x3a2c22, 20); const jean = mat(0x2a3b55, 8); const skin = mat(0x9c6b4a, 10); const helmet = mat(0xf0a63c, 120);
  add(g, new T.CapsuleGeometry(0.17, 0.34, 6, 14), coat, 0, -0.24, 1.17, Math.PI / 2 - 0.16).scale.set(1.15, 1, 0.8);
  add(g, ball(0.145), helmet, 0, -0.14, 1.6); add(g, box(0.2, 0.05, 0.08), mat(DARK, 140), 0, -0.015, 1.59);
  for (const s of [-1, 1]) {
    bar(g, [s * 0.2, -0.2, 1.36], [s * 0.36, 0.02, 1.13], 0.05, coat); bar(g, [s * 0.36, 0.02, 1.13], [s * 0.38, 0.34, 1.07], 0.042, coat); add(g, ball(0.045), skin, s * 0.385, 0.36, 1.07);
    bar(g, [s * 0.11, -0.3, 0.92], [s * 0.22, 0.12, 0.8], 0.075, jean); bar(g, [s * 0.22, 0.12, 0.8], [s * 0.2, -0.04, 0.36], 0.058, jean); add(g, box(0.09, 0.26, 0.09), dark, s * 0.2, 0.02, 0.31);
  }
  return { group: g, tick(dt, v) { for (const w of wheels) w.rotation.x -= (dt * v.speed) / 0.33; front.rotation.z = -v.steer * 0.32 * Math.max(0.15, 1 - v.speed / 25); } };
}

function drone() {
  const g = new T.Group(); const shell = mat(0xe9e7e2, 70); const dark = mat(DARK, 60); const spin = [];
  add(g, ball(0.1), shell, 0, 0, 0).scale.set(0.85, 1.7, 0.55);
  add(g, box(0.09, 0.14, 0.03), dark, 0, -0.04, 0.055);
  add(g, ball(0.045), dark, 0, 0.16, -0.045); add(g, rod(0.022, 0.03), mat(0x33465a, 160), 0, 0.2, -0.045);
  for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    bar(g, [x * 0.05, y * 0.08, 0.01], [x * 0.21, y * 0.2, 0.04], 0.013, shell);
    add(g, rod(0.022, 0.05), dark, x * 0.21, y * 0.2, 0.05, Math.PI / 2);
    const p = new T.Group(); p.position.set(x * 0.21, y * 0.2, 0.085); add(p, box(0.24, 0.016, 0.004), dark); add(p, new T.CylinderGeometry(0.125, 0.125, 0.002, 24), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false }), 0, 0, 0, Math.PI / 2); g.add(p); spin.push([p, x * y]);
    bar(g, [x * 0.19, y * 0.18, 0.03], [x * 0.2, y * 0.19, -0.08], 0.007, dark);
    add(g, ball(0.012), mat(0, 1, { emissive: y > 0 ? 0xff2a1a : 0x28e05a }), x * 0.21, y * 0.225, 0.03);
  }
  return { group: g, tick(dt) { for (const [p, d] of spin) p.rotation.z += dt * 55 * d; } };
}

export const MODELS = { drone, jet, otter, heli, bullet };
