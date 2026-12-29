// Fly or ride over the real map. The map draws the world; a clear canvas on top draws the vehicle
// with the same eye, direction and field of view, so both line up.
import * as T from './vendor/three.module.min.js';
import { MODELS } from './models.js';

const rad = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
const turn = (a, b) => ((b - a + 540) % 360) - 180;
const M = 111320;
const shift = (p, metres, bearing) => ({ lat: p.lat + (metres * Math.cos(bearing * rad)) / M, lon: p.lon + (metres * Math.sin(bearing * rad)) / (M * Math.cos(p.lat * rad)) });
const FOV = 52;

export const VEHICLES = {
  otter: { name: 'Twin Otter', text: 'The Lukla classic. Slow and forgiving.', air: true, min: 28, max: 105, accel: 0.5, roll: 62, turnRate: 30, gear: 1.8, back: 27, up: 7, keys: 'plane' },
  jet: { name: 'Airliner', text: 'Fast and heavy. Give it room.', air: true, min: 65, max: 260, accel: 0.35, roll: 48, turnRate: 17, gear: 3.4, back: 62, up: 15, keys: 'plane' },
  heli: { name: 'Helicopter', text: 'Hover anywhere. Land on a peak.', air: true, hover: true, max: 75, accel: 0.9, turnRate: 65, gear: 1.5, back: 19, up: 5.5, keys: 'heli' },
  drone: { name: 'Camera drone', text: 'Slip between houses and over rooftops.', air: true, hover: true, strafe: true, close: true, max: 17, accel: 1.8, turnRate: 95, gear: 0.09, size: 0.3, back: 1.55, up: 0.42, height: 28, keys: 'drone' },
  bullet: { name: 'Bullet', text: 'Ride any road in Nepal.', close: true, max: 34, accel: 0.55, turnRate: 75, gear: 0, back: 5.2, up: 1.9, keys: 'bike' },
};
export const STARTS = {
  air: [['Kathmandu', 85.359, 27.68, 340], ['Lukla', 86.712, 27.668, 20], ['Everest', 86.82, 27.9, 60], ['Pokhara', 83.98, 28.16, 330], ['Annapurna', 83.88, 28.44, 0], ['Mustang', 83.72, 28.74, 30], ['Rara Lake', 82.08, 29.44, 10]],
  road: [['Thamel, Kathmandu', 85.3107, 27.7151, 180], ['Ring Road, Kathmandu', 85.3459, 27.7196, 20], ['Bhaktapur', 85.4281, 27.6722, 90], ['Lakeside, Pokhara', 83.9583, 28.2096, 340], ['Prithvi Highway', 84.5535, 27.8655, 280], ['Butwal', 83.4657, 27.7006, 180], ['Biratnagar', 87.2797, 26.4525, 0]],
};
const KEYS = {
  plane: [['W / S', 'nose down / up'], ['A / D', 'bank'], ['Shift', 'more power'], ['Space', 'less power'], ['F', 'boost']],
  heli: [['W / S', 'forward / back'], ['A / D', 'turn'], ['Shift', 'climb'], ['Space', 'descend'], ['F', 'boost']],
  drone: [['W A S D', 'move'], ['Q / E', 'turn'], ['Shift / Space', 'up / down'], ['Up / Down arrows', 'tilt camera'], ['F', 'fast']],
  bike: [['W / S', 'throttle / brake'], ['A / D', 'steer'], ['F', 'boost'], ['H', 'horn']],
};
const COURSES = {
  air: { name: 'Everest run', from: [86.7305, 27.645, 15, 3900], rings: [[86.735, 27.7, 3950], [86.722, 27.765, 4300], [86.755, 27.835, 4700], [86.8, 27.885, 5400], [86.83, 27.93, 6500], [86.872, 27.957, 8050], [86.925, 27.974, 9100]] },
};

let audio = null;
function sound(kind) {
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  audio ||= new C();
  audio.resume();
  const out = audio.createGain(); out.gain.value = 0; out.connect(audio.destination);
  const nodes = [];
  const osc = (type, gain) => { const o = audio.createOscillator(); const g = audio.createGain(); o.type = type; g.gain.value = gain; o.connect(g); g.connect(out); o.start(); nodes.push(o); return o; };
  if (kind === 'bullet') {
    // One big cylinder: a short thump per firing stroke.
    let next = audio.currentTime;
    const thump = (at, rate, vol) => { const o = audio.createOscillator(); const g = audio.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(115 + rate * 3, at); o.frequency.exponentialRampToValueAtTime(42, at + 0.09); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + Math.min(0.13, 1.6 / rate)); o.connect(g); g.connect(out); o.start(at); o.stop(at + 0.15); };
    return { set(power, speed, on) { out.gain.setTargetAtTime(on ? 0.5 : 0, audio.currentTime, 0.1); const rate = 7 + speed * 0.55 + power * 5; next = Math.max(next, audio.currentTime); while (next < audio.currentTime + 0.12) { thump(next, rate, 0.55 + power * 0.35); next += 1 / rate; } }, stop() { out.gain.setTargetAtTime(0, audio.currentTime, 0.05); setTimeout(() => out.disconnect(), 400); } };
  }
  const len = audio.sampleRate * 2; const buf = audio.createBuffer(1, len, audio.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const noise = audio.createBufferSource(); noise.buffer = buf; noise.loop = true; const filter = audio.createBiquadFilter(); filter.type = kind === 'jet' ? 'bandpass' : 'lowpass'; noise.connect(filter); filter.connect(out); noise.start(); nodes.push(noise);
  const tone = osc('sawtooth', kind === 'jet' ? 0.03 : kind === 'drone' ? 0.07 : 0.16);
  const chop = kind === 'heli' ? (() => { const l = audio.createOscillator(); const g = audio.createGain(); l.frequency.value = 13; g.gain.value = 0.12; l.connect(g); g.connect(out.gain); l.start(); nodes.push(l); return g; })() : null;
  return { set(power, speed, on) { const now = audio.currentTime; out.gain.setTargetAtTime(on ? 0.1 + power * 0.09 : 0, now, 0.15); if (chop) chop.gain.setTargetAtTime(on ? 0.1 : 0, now, 0.1); filter.frequency.setTargetAtTime(kind === 'jet' ? 500 + power * 900 : 260 + power * 300, now, 0.2); tone.frequency.setTargetAtTime(kind === 'jet' || kind === 'drone' ? 190 + power * 160 : 55 + power * 45, now, 0.2); }, stop() { out.gain.setTargetAtTime(0, audio.currentTime, 0.05); setTimeout(() => { nodes.forEach((n) => n.stop()); out.disconnect(); }, 400); } };
}

export function createSim({ map, canvas, hud, inNepal, place, toast, onExit, soundOn, walls }) {
  let v = null; let raf = null;
  const keys = new Set(); const touch = { x: 0, y: 0, up: false, down: false, boost: false };
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new T.Scene();
  scene.add(new T.HemisphereLight(0xdfeaf5, 0x6b6252, 2.1));
  const sun = new T.DirectionalLight(0xfff1da, 2.4); sun.position.set(-0.5, -0.4, 0.9); scene.add(sun);
  const camera = new T.PerspectiveCamera(FOV, 1, 0.1, 60000);
  const rig = new T.Group(); rig.rotation.order = 'ZXY'; scene.add(rig);
  const shadow = new T.Mesh(new T.CircleGeometry(1, 28), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.32, depthWrite: false })); scene.add(shadow);
  const ringGeo = new T.TorusGeometry(230, 11, 10, 44);
  const rings = [0, 1].map((i) => { const r = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: i ? 0xffffff : 0xf0a63c, transparent: true, opacity: i ? 0.35 : 0.9 })); r.visible = false; scene.add(r); return r; });

  const elevation = (p, fallback = 0) => map.queryTerrainElevation([p.lon, p.lat]) ?? fallback;
  const down = (...k) => k.some((x) => keys.has(x));

  // ---- roads under the bike, read from the map's own road tiles
  const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track', 'busway']);
  function readRoads() {
    const kx = M * Math.cos(v.lat * rad); const lines = [];
    const R = v.snapped ? 260 : 1500;
    for (const f of map.querySourceFeatures('osm', { sourceLayer: 'transportation' })) {
      if (!DRIVE.has(f.properties.class)) continue;
      for (const line of f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : f.geometry.type === 'LineString' ? [f.geometry.coordinates] : []) {
        for (let i = 1; i < line.length; i++) {
          const a = [(line[i - 1][0] - v.lon) * kx, (line[i - 1][1] - v.lat) * M]; const b = [(line[i][0] - v.lon) * kx, (line[i][1] - v.lat) * M];
          if (Math.min(a[0], b[0]) > R || Math.max(a[0], b[0]) < -R || Math.min(a[1], b[1]) > R || Math.max(a[1], b[1]) < -R) continue;
          lines.push([line[i - 1], line[i], f.properties.class]);
        }
      }
    }
    v.roads = lines;
    const names = map.querySourceFeatures('osm', { sourceLayer: 'transportation_name' }); let best = 45; v.road = '';
    for (const f of names) for (const line of f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : f.geometry.type === 'LineString' ? [f.geometry.coordinates] : []) for (let i = 1; i < line.length; i++) { const n = near(line[i - 1], line[i]); if (n.d < best) { best = n.d; v.road = f.properties['name:en'] || f.properties['name:latin'] || f.properties.name || f.properties.ref || ''; } }
  }
  function near(a, b, p = v) {
    const kx = M * Math.cos(p.lat * rad);
    const ax = (a[0] - p.lon) * kx; const ay = (a[1] - p.lat) * M; const dx = (b[0] - p.lon) * kx - ax; const dy = (b[1] - p.lat) * M - ay;
    const t = clamp(-(ax * dx + ay * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const x = ax + t * dx; const y = ay + t * dy;
    return { d: Math.hypot(x, y), x, y, dir: Math.atan2(dx, dy) / rad };
  }
  function nearestRoad(heading, p = v) {
    let best = null;
    for (const [a, b] of v.roads || []) {
      const n = near(a, b, p);
      if (n.d > 90 && v.snapped) continue;
      let off = turn(heading, n.dir); if (Math.abs(off) > 90) off = turn(heading, n.dir + 180);
      // At a junction, prefer the road that continues straight on.
      const score = n.d + Math.abs(off) * 0.16;
      if (!best || score < best.score) best = { ...n, off, score };
    }
    return best;
  }

  // ---- solid buildings around the vehicle, kept fresh by a background worker
  function roofAt(p) {
    let top = 0;
    for (const { ring: r, box: b, height } of v.solid || []) {
      if (height <= top || p.lon < b[0] || p.lon > b[2] || p.lat < b[1] || p.lat > b[3]) continue;
      let c = false;
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > p.lat !== r[j + 1] > p.lat && p.lon < ((r[j] - r[i]) * (p.lat - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c;
      if (c) top = height;
    }
    return top;
  }
  function lookAround(dt) {
    v.lookT = (v.lookT || 0) - dt;
    if (!walls || v.lookT > 0) return;
    v.lookT = 0.8; const mine = v;
    walls.onmessage = (e) => { if (v === mine) v.solid = e.data; };
    walls.postMessage({ lon: v.lon, lat: v.lat, radius: 110 });
  }

  // ---- movement
  function fly(dt, x, y, up, slow, boost) {
    const c = v.spec;
    v.power = clamp(v.power + (up - slow) * dt * 0.45, 0, 1);
    v.roll = ease(v.roll, x * c.roll, 2.6, dt);
    v.pitch = clamp(v.pitch + y * 34 * dt, -48, 48);
    if (!y) v.pitch = ease(v.pitch, 0, 0.55, dt);
    v.heading += Math.sin(v.roll * rad) * c.turnRate * 1.25 * dt;
    const goal = (c.min + (c.max - c.min) * v.power) * (boost ? 4 : 1) - Math.sin(v.pitch * rad) * 16;
    v.speed = ease(v.speed, v.ground && !v.power ? 0 : goal, boost ? 1.2 : c.accel, dt);
    v.vs = v.speed * Math.sin(v.pitch * rad);
    v.alt += v.vs * dt;
  }
  function hover(dt, x, y, up, slow, boost) {
    const c = v.spec;
    const goal = -y * c.max * (boost ? (c.strafe ? 2.4 : 4) : 1) * (y > 0 ? 0.35 : 1);
    v.speed = ease(v.speed, goal * (c.strafe && y > 0 ? 2.6 : 1), c.accel, dt);
    if (c.strafe) {
      v.side = ease(v.side || 0, clamp(x - touch.x, -1, 1) * c.max * 0.8 * (boost ? 2 : 1), c.accel, dt);
      x = (down('e') ? 1 : 0) - (down('q') ? 1 : 0) + touch.x; // the touch stick turns, keys slide
    }
    v.yaw = ease(v.yaw || 0, x, 4, dt);
    v.heading += v.yaw * c.turnRate * dt;
    v.roll = c.strafe ? ease(v.roll, clamp(v.side * 1.5, -24, 24), 5, dt) : v.yaw * clamp(v.speed / 40, -1, 1) * 24;
    v.pitch = ease(v.pitch, clamp(-v.speed * (c.strafe ? 1.1 : 0.28), -22, 14), 3, dt);
    v.vs = ease(v.vs, (up - slow) * (c.strafe ? (boost ? 14 : 6) : boost ? 45 : 14), 2.2, dt);
    v.alt += v.vs * dt;
    v.power = clamp(0.35 + Math.abs(v.speed) / c.max * 0.4 + Math.max(0, v.vs) * 0.02, 0, 1);
  }
  function ride(dt, x, y, boost) {
    const c = v.spec; const gas = Math.max(0, -y); const brake = Math.max(0, y);
    v.roadT = (v.roadT || 0) - dt;
    if (v.roadT <= 0) { readRoads(); v.roadT = v.snapped ? 0.7 : 0.25; }
    const r = nearestRoad(v.heading);
    if (r && !v.snapped && r.d < 1500 && map.getZoom() > 15 && map.isSourceLoaded('osm')) { v.lon += r.x / (M * Math.cos(v.lat * rad)); v.lat += r.y / M; v.heading += r.off; v.view = v.heading; v.snapped = true; return; }
    v.off = !r || r.d > 7;
    v.verge = !r || r.d > 3; // on the road itself, ignore outlines that overlap it
    // Hands off the bars: aim at the road a moment ahead, and ease off for bends.
    let bend = 0; let aim = 0;
    if (r && r.d < 45 && Math.abs(x) < 0.05 && v.speed > 0.8) {
      for (const t of [0.7, 1.7]) {
        const p = shift(v, Math.max(6, v.speed * t), v.heading); const n = nearestRoad(v.heading, p);
        if (!n || n.d > 60) continue;
        const to = turn(v.heading, Math.atan2((p.lon - v.lon) * M * Math.cos(v.lat * rad) + n.x, (p.lat - v.lat) * M + n.y) / rad);
        if (t < 1) aim = to; bend = Math.max(bend, Math.abs(to), Math.abs(n.off) * 0.7);
      }
    }
    const top = c.max * (boost ? 1.9 : 1) * (v.off ? 0.4 : 1) * clamp(1.12 - bend / 48, 0.22, 1);
    if (brake) v.speed = Math.max(v.speed > 0.5 ? 0 : -4, v.speed - brake * (v.speed > 0.5 ? 16 : 5) * dt);
    else v.speed = ease(v.speed, gas * top, gas ? (v.speed > top ? 2.6 : c.accel) : 0.28, dt);
    v.steer = ease(v.steer, x, 5, dt);
    const grip = clamp(Math.abs(v.speed) / 5, 0, 1) / (1 + Math.max(0, v.speed) / 26);
    v.heading += v.steer * c.turnRate * grip * Math.sign(v.speed || 1) * dt;
    if (aim) { const go = clamp(aim * 3.6, -115, 115); v.heading += go * dt; v.lean = go / 90; } else v.lean = 0;
    v.roll = ease(v.roll, clamp((v.steer + (v.lean || 0)) * Math.min(1, v.speed / 14) * 34, -38, 38), 6, dt);
    v.power = Math.max(gas, boost ? 1 : 0);
  }

  function step(dt) {
    const x = clamp((down('d', 'arrowright') ? 1 : 0) - (down('a', 'arrowleft') ? 1 : 0) + touch.x, -1, 1);
    const y = clamp((down('s', ...(v.spec.strafe ? [] : ['arrowdown'])) ? 1 : 0) - (down('w', ...(v.spec.strafe ? [] : ['arrowup'])) ? 1 : 0) + touch.y, -1, 1);
    if (v.spec.strafe) v.gimbal = clamp((v.gimbal || 0) + ((down('arrowup') ? 1 : 0) - (down('arrowdown') ? 1 : 0)) * 45 * dt, -75, 30);
    const up = down('shift') || touch.up ? 1 : 0; const slow = down(' ') || touch.down ? 1 : 0; const boost = down('f') || touch.boost;
    const c = v.spec;
    if (x || y || up || slow) v.moved = true;
    if (c.hover) hover(dt, x, y, up, slow, boost); else if (c.air) fly(dt, x, y, up, slow, boost); else ride(dt, x, slow ? 1 : y, boost);
    const was = { lat: v.lat, lon: v.lon };
    let next = shift(v, v.speed * Math.cos((c.air && !c.hover ? v.pitch : 0) * rad) * dt, v.heading);
    if (v.side) next = shift(next, v.side * dt, v.heading + 90);
    if (inNepal(next)) { v.lat = next.lat; v.lon = next.lon; } else { v.heading += 180; v.view = v.heading; v.speed *= 0.5; toast('That is the border. Turning you around.'); }
    v.heading = (v.heading + 360) % 360;
    if (c.close) lookAround(dt);
    if (c.close && (c.air ? v.alt - v.floor < 45 : v.verge)) {
      const way = Math.atan2((v.lon - was.lon) * Math.cos(v.lat * rad), v.lat - was.lat) / rad; const nose = shift(v, c.air ? 0.45 : 1.2, way);
      const top = roofAt(nose);
      if (top > (c.air ? v.alt - v.floor : 0)) {
        const out = roofAt(was) ? 0 : 1;
        if (out) { v.lat = was.lat; v.lon = was.lon; v.speed *= -0.25; v.side = -(v.side || 0) * 0.25; } else if (!c.air) v.speed = clamp(v.speed, -4, 4);
      }
      v.roof = c.air ? roofAt(v) : 0;
    }
    v.floor = elevation(v, v.floor);
    if (!c.air) { v.alt = v.alt == null ? v.floor : ease(v.alt, v.floor, 9, dt); const ahead = elevation(shift(v, 9, v.heading), v.floor); v.pitch = ease(v.pitch, clamp(Math.atan2(ahead - v.floor, 9) / rad, -22, 22), 3, dt); return; }
    // A drone may land on a roof it is above.
    if (c.close && v.roof && v.alt - v.floor > v.roof - 1.2) { if (v.alt - v.floor < v.roof + c.gear) { v.alt = v.floor + v.roof + c.gear; v.vs = Math.max(0, v.vs); } }
    const height = v.alt - v.floor - c.gear;
    v.ground = height <= 0.05;
    if (height < 0) {
      const soft = c.hover ? v.vs > -9 && Math.abs(v.speed) < 25 : v.pitch > -9 && Math.abs(v.roll) < 24 && height > -8;
      if (!soft) { toast('Too low! Back up in the air.'); v.alt = v.floor + 420; v.pitch = 0; v.roll = 0; v.vs = 0; v.power = Math.max(v.power, 0.5); v.speed = Math.max(v.speed, c.min || 0); return; }
      v.alt = v.floor + c.gear; v.vs = Math.max(0, v.vs); if (v.pitch < 0) v.pitch = 0;
    }
    v.alt = Math.min(v.alt, 12500);
  }

  function course() {
    const c = v.course; if (!c) return;
    const kx = M * Math.cos(v.lat * rad);
    const rel = (r) => [(r[0] - v.lon) * kx, (r[1] - v.lat) * M, r[2] - v.alt];
    rings.forEach((mesh, i) => {
      const r = c.rings[c.at + i]; mesh.visible = !!r; if (!r) return;
      const p = rel(r); mesh.position.set(...p); const from = c.rings[c.at + i - 1] || [v.lon, v.lat, v.alt]; const q = rel(from);
      mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(p[0] - q[0], p[1] - q[1], p[2] - q[2]).normalize());
    });
    const p = rel(c.rings[c.at]); const dist = Math.hypot(...p); v.next = { dist, dir: Math.atan2(p[0], p[1]) / rad };
    if (dist < 260) {
      c.at++;
      if (c.at < c.rings.length) toast(`Ring ${c.at} of ${c.rings.length}`);
      else { const s = (performance.now() - c.start) / 1000; const best = Math.min(s, Number(localStorage.getItem('nepal-live-everest')) || Infinity); localStorage.setItem('nepal-live-everest', best); toast(`Everest run done in ${s.toFixed(1)} s. Best ${best.toFixed(1)} s.`); v.course = null; v.next = null; rings.forEach((r) => { r.visible = false; }); }
    }
  }

  // ---- one eye for the map and the vehicle
  function look(dt) {
    const c = v.spec; const inside = v.cam === 1; const far = (v.cam === 2 ? 2.4 : 1) * (innerWidth < innerHeight ? 1.9 : 1);
    v.view = inside ? v.heading : v.view + turn(v.view, v.heading) * (1 - Math.exp(-(c.air ? 2.6 : 5) * dt));
    let eye; let pitch; let roll = 0; let alt;
    if (inside) {
      eye = shift(v, c.air ? c.back * 0.32 : 0.1, v.heading); alt = v.alt + (c.strafe ? 0 : c.air ? c.up * 0.1 + 1 : 1.55);
      pitch = c.strafe ? 84 + (v.gimbal || 0) : 90 + v.pitch * (c.air ? 1 : 0.8) - (c.air ? 3 : 5); roll = c.strafe ? 0 : c.air ? v.roll : v.roll * 0.5;
    } else {
      eye = shift(v, -c.back * far, v.view); alt = v.alt + c.up * far;
      pitch = 90 - Math.atan2(c.up * far * (c.air ? 0.72 : 0.42), c.back * far) / rad + v.pitch * (c.air ? 0.35 : 0.5); roll = c.air ? v.roll * 0.22 : v.roll * 0.12;
      if (c.strafe) { pitch = 80 + (v.gimbal || 0) * 0.7; roll = 0; }
      if (c.air && !c.hover) alt -= Math.sin(v.pitch * rad) * c.back * far * 0.45;
    }
    alt = Math.max(alt, elevation(eye, v.floor) + (c.air && !c.close ? 3 : c.air ? 0.25 : 1.1));
    pitch = clamp(pitch, 12, 128);
    v.eye = { ...eye, alt, heading: v.view, pitch, roll };
    // Aim at a close point on the line of sight, so the map loads detail for here and not for the horizon.
    const reach = c.close ? 10.5 : Math.max(60, (alt - v.floor) * 1.15);
    const aim = shift(eye, Math.sin(pitch * rad) * reach, v.view);
    map.jumpTo({ ...map.calculateCameraOptionsFromTo([eye.lon, eye.lat], alt, [aim.lon, aim.lat], alt - Math.cos(pitch * rad) * reach), bearing: v.view, pitch, roll });

    const b = v.view * rad; const p = pitch * rad; const kx = M * Math.cos(v.lat * rad);
    const f = new T.Vector3(Math.sin(b) * Math.sin(p), Math.cos(b) * Math.sin(p), -Math.cos(p));
    const right = new T.Vector3(Math.cos(b), -Math.sin(b), 0); const upv = new T.Vector3().crossVectors(right, f);
    right.applyAxisAngle(f, roll * rad); upv.applyAxisAngle(f, roll * rad);
    camera.matrixAutoUpdate = false;
    camera.matrix.makeBasis(right, upv, f.clone().negate()).setPosition((eye.lon - v.lon) * kx, (eye.lat - v.lat) * M, alt - v.alt);
    camera.matrixWorldNeedsUpdate = true;
    rig.rotation.set(v.pitch * rad, v.roll * rad, -v.heading * rad);
    rig.visible = !inside || !c.air;
    if (inside && !c.air) v.model.group.traverse((o) => { o.visible = true; });
    const h = v.alt - v.floor; const size = c.size || (c.air ? c.back * 0.28 : 0.55);
    shadow.visible = h < 400; shadow.position.set(0, 0, -h + 0.04); shadow.scale.set(size * (c.air ? 1 : 0.5), size * (c.air ? 1 : 1.75), 1); shadow.rotation.z = -v.heading * rad; shadow.material.opacity = 0.32 * clamp(1 - h / 400, 0, 1);
    const w = innerWidth; const ht = innerHeight; const ratio = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(ht * ratio)) { renderer.setPixelRatio(ratio); renderer.setSize(w, ht, false); camera.aspect = w / ht; camera.updateProjectionMatrix(); }
    renderer.render(scene, camera);
  }

  let last = 0; let hudT = 0;
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    if (!v.paused) { step(dt); course(); }
    v.model.tick(dt, v);
    look(dt);
    v.sound?.set(v.power, Math.abs(v.speed), soundOn() && !v.paused);
    if (t - hudT > 120) { hudT = t; hud({ ...v, height: Math.max(0, v.alt - v.floor - v.spec.gear), place: v.spec.air ? place(v) : [v.road, place(v)].filter(Boolean).join(', ') }); }
  }

  const onKey = (e) => {
    if (e.target.matches?.('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (e.type === 'keyup') { keys.delete(k); return; }
    if (k === 'escape') { e.stopImmediatePropagation(); stop(); return; }
    if (!e.repeat && k === 'c') { v.cam = (v.cam + 1) % 3; }
    if (!e.repeat && k === 'p') { v.paused = !v.paused; toast(v.paused ? 'Paused' : 'Go'); }
    if (!e.repeat && k === 'h' && audio && soundOn()) { const o = audio.createOscillator(); const g = audio.createGain(); o.type = 'square'; o.frequency.value = 415; g.gain.setValueAtTime(0.09, audio.currentTime); g.gain.setTargetAtTime(0, audio.currentTime + 0.28, 0.03); o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.5); }
    keys.add(k);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', '/'].includes(k)) e.preventDefault();
    e.stopImmediatePropagation();
  };
  const blur = () => { keys.clear(); };

  function start(kind, at, withCourse) {
    if (v) stop(true);
    const spec = VEHICLES[kind]; const c = withCourse ? COURSES.air : null;
    let [lon, lat, heading] = c ? c.from : at;
    v = { kind, spec, lon, lat, heading: heading || 0, view: heading || 0, pitch: 0, roll: 0, steer: 0, vs: 0, cam: 0, power: spec.air ? 0.55 : 0, speed: spec.hover || !spec.air ? 0 : spec.min + (spec.max - spec.min) * 0.55, floor: elevation({ lon, lat }, 1300), roads: [] };
    v.alt = c ? c.from[3] : spec.air ? v.floor + (spec.height || (spec.hover ? 250 : 900)) : null; if (v.alt == null) v.alt = v.floor;
    v.settle = spec.air && !c;
    v.model = MODELS[kind](); rig.clear(); rig.add(v.model.group);
    if (c) v.course = { ...c, at: 0, start: performance.now() };
    v.sound = sound(kind);
    map.stop(); map.setMaxZoom(25.5); map.setMaxPitch(130); map.setCenterClampedToGround(false); map.setVerticalFieldOfView(FOV); map.dragPan.disable(); map.scrollZoom.disable(); map.dragRotate.disable(); map.touchZoomRotate.disable(); map.doubleClickZoom.disable();
    canvas.hidden = false;
    addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true); addEventListener('blur', blur);
    last = performance.now(); raf = requestAnimationFrame(frame);
    // Terrain at the start may still be loading. Hold the starting height above it until the pilot takes over.
    if (spec.air && !c) { const mine = v; const lift = spec.height || (spec.hover ? 200 : 700); let n = 0; const id = setInterval(() => { if (v !== mine || n++ > 24 || (v.moved && spec.hover)) return clearInterval(id); if (spec.hover) { v.alt = v.floor + lift; v.vs = 0; } else if (v.alt < v.floor + 300 && n < 8) v.alt = v.floor + lift; }, 400); }
  }
  function stop(silent) {
    if (!v) return;
    cancelAnimationFrame(raf); v.sound?.stop();
    removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true); removeEventListener('blur', blur);
    keys.clear(); Object.assign(touch, { x: 0, y: 0, up: false, down: false, boost: false }); rings.forEach((r) => { r.visible = false; });
    canvas.hidden = true;
    const at = v; v = null;
    map.dragPan.enable(); map.scrollZoom.enable(); map.dragRotate.enable(); map.touchZoomRotate.enable(); map.doubleClickZoom.enable();
    map.setVerticalFieldOfView(36.87); map.setCenterClampedToGround(true);
    map.jumpTo({ center: [at.lon, at.lat], zoom: at.spec.air ? 12 : 16.5, pitch: 55, bearing: at.heading, roll: 0 });
    map.setMaxPitch(85); map.setMaxZoom(19);
    if (!silent) onExit(at);
  }
  return { start, stop, touch, keys: (k) => KEYS[VEHICLES[k].keys], camera() { if (v) v.cam = (v.cam + 1) % 3; }, advance(seconds) { for (let i = 0; i < seconds * 60 && v; i++) { step(1 / 60); course(); look(1 / 60); } }, get active() { return !!v; }, get state() { return v; } };
}
