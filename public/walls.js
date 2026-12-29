// Background worker: reads building outlines from map tiles so vehicles can bump into them.
// Tiles arrive as raw vector tiles (protobuf). Only the few fields needed here are decoded.
const Z = 14; const N = 2 ** Z; const KEEP = 14;
const raw = new Map(); const ready = new Map();
const text = new TextDecoder();

class Reader {
  constructor(b) { this.b = b; this.v = new DataView(b.buffer, b.byteOffset, b.byteLength); this.p = 0; }
  int() { let r = 0; let m = 1; let c; do { c = this.b[this.p++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r; }
  bytes() { const n = this.int(); return this.b.subarray(this.p, this.p += n); }
  skip(w) { if (w === 0) this.int(); else if (w === 1) this.p += 8; else if (w === 2) this.bytes(); else this.p += 4; }
  each(fn) { while (this.p < this.b.length) { const t = this.int(); if (!fn(t >>> 3, t & 7)) this.skip(t & 7); } }
}
function value(b) { let out = null; const r = new Reader(b); r.each((f, w) => { if (f === 2) out = r.v.getFloat32((r.p += 4) - 4, true); else if (f === 3) out = r.v.getFloat64((r.p += 8) - 8, true); else if (f === 4 || f === 5) out = r.int(); else return false; return true; }); return out; }
function packed(b) { const r = new Reader(b); const out = []; while (r.p < b.length) out.push(r.int()); return out; }

export function decode(bytes, x, y) {
  const houses = [];
  const tile = new Reader(bytes);
  tile.each((f) => {
    if (f !== 3) return false;
    const layer = new Reader(tile.bytes()); let name = ''; let extent = 4096; const keys = []; const values = []; const features = [];
    layer.each((k) => { if (k === 1) name = text.decode(layer.bytes()); else if (k === 2) features.push(layer.bytes()); else if (k === 3) keys.push(text.decode(layer.bytes())); else if (k === 4) values.push(layer.bytes()); else if (k === 5) extent = layer.int(); else return false; return true; });
    if (name !== 'building') return true;
    const HEIGHT = keys.indexOf('height'); const FLOORS = keys.indexOf('num_floors');
    for (const b of features) {
      let id = 0; let tags = []; let type = 0; let geo = [];
      const r = new Reader(b);
      r.each((k) => { if (k === 1) id = r.int(); else if (k === 2) tags = packed(r.bytes()); else if (k === 3) type = r.int(); else if (k === 4) geo = packed(r.bytes()); else return false; return true; });
      if (type !== 3) continue;
      let h = 0; let floors = 0;
      for (let i = 0; i < tags.length; i += 2) if (tags[i] === HEIGHT) h = value(values[tags[i + 1]]); else if (tags[i] === FLOORS) floors = value(values[tags[i + 1]]);
      const height = h || 3.1 * (floors || 2 + (id % 4));
      let i = 0; let cx = 0; let cy = 0; let ring = null;
      const done = () => { if (ring?.length > 5) { let a = Infinity; let c = Infinity; let d = -Infinity; let e = -Infinity; for (let q = 0; q < ring.length; q += 2) { a = Math.min(a, ring[q]); d = Math.max(d, ring[q]); c = Math.min(c, ring[q + 1]); e = Math.max(e, ring[q + 1]); } houses.push({ ring, height, box: [a, c, d, e] }); } ring = null; };
      while (i < geo.length) {
        const cmd = geo[i] & 7; let n = geo[i++] >> 3;
        if (cmd === 7) { done(); continue; }
        if (cmd === 1) ring = [];
        while (n--) {
          cx += (geo[i] >>> 1) ^ -(geo[i] & 1); cy += (geo[i + 1] >>> 1) ^ -(geo[i + 1] & 1); i += 2;
          ring?.push(((x + cx / extent) / N) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + cy / extent)) / N))) * 180) / Math.PI);
        }
      }
    }
    return true;
  });
  return houses;
}

if (typeof WorkerGlobalScope !== 'undefined') onmessage = ({ data: m }) => {
  if (m.tile) {
    const key = `${m.x}/${m.y}`; raw.delete(key); ready.delete(key); raw.set(key, new Uint8Array(m.tile));
    if (raw.size > KEEP) { const old = raw.keys().next().value; raw.delete(old); ready.delete(old); }
    return;
  }
  const dx = m.radius / (111320 * Math.cos((m.lat * Math.PI) / 180)); const dy = m.radius / 111320;
  const tx = (lon) => Math.floor(((lon + 180) / 360) * N); const ty = (lat) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * N);
  const found = [];
  for (let x = tx(m.lon - dx); x <= tx(m.lon + dx); x++) for (let y = ty(m.lat + dy); y <= ty(m.lat - dy); y++) {
    const key = `${x}/${y}`; const bytes = raw.get(key);
    if (!bytes) continue;
    raw.delete(key); raw.set(key, bytes); // most recently used last
    if (!ready.has(key)) ready.set(key, decode(bytes, x, y));
    for (const h of ready.get(key)) if (h.box[0] < m.lon + dx && h.box[2] > m.lon - dx && h.box[1] < m.lat + dy && h.box[3] > m.lat - dy) found.push(h);
  }
  postMessage(found);
};
