// Public cameras, played inside the app. yt-dlp finds the live stream and this server relays it.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { cached } from './api.mjs';

export const list = JSON.parse(fs.readFileSync(new URL('./cameras.json', import.meta.url), 'utf8'));
const MIN = 60e3;

const ytdlp = (...args) => new Promise((resolve, reject) => {
  execFile('yt-dlp', ['--ignore-config', '--no-warnings', '--encoding', 'utf-8', '--js-runtimes', `node:${process.execPath}`, ...args],
    { timeout: 90e3, windowsHide: true, maxBuffer: 4e6 },
    (e, out, err) => (e && !out ? reject(new Error(e.code === 'ENOENT' ? 'yt-dlp is not installed' : (err || e.message).trim().split('\n').pop().slice(0, 200))) : resolve(out)));
});

// Streams get a new id whenever the owner restarts them, so find the current one by channel and title.
async function refresh() {
  const live = {};
  for (const channel of new Set(list.map((c) => c.channel))) {
    try {
      const out = await ytdlp('--flat-playlist', '-I', '1:40', '--print', '%(live_status)s\t%(id)s\t%(title)s', `https://www.youtube.com/channel/${channel}/streams`);
      live[channel] = out.split('\n').map((l) => l.trim().split('\t')).filter((p) => p[0] === 'is_live');
    } catch { /* keep the known id for this channel */ }
  }
  if (!Object.keys(live).length) throw new Error('Could not check the cameras');
  return list.map((c) => {
    const streams = live[c.channel];
    if (!streams) return { id: c.id, video: c.video, live: c.live };
    const now = streams.find((s) => s[1] === c.video) || streams.find((s) => new RegExp(c.match, 'i').test(s[2]));
    return { id: c.id, video: now?.[1] || c.video, live: !!now };
  });
}

let found = Object.fromEntries(list.map((c) => [c.id, c]));
export async function cameras() {
  let state = { updated: 0, items: [] };
  try {
    state = await Promise.race([cached('cameras', 30 * MIN, refresh), new Promise((r) => setTimeout(r, 1500, state))]);
  } catch { /* the built-in list still works */ }
  found = Object.fromEntries(list.map((c) => [c.id, { ...c, ...state.items.find((s) => s.id === c.id) }]));
  return { updated: state.updated || Date.now(), items: Object.values(found).map(({ channel, match, video, ...c }) => c) };
}

const sources = new Map();
async function source(id) {
  const cam = found[id];
  if (!cam) throw new Error('Unknown camera');
  const hit = sources.get(id);
  if (hit && hit.video === cam.video && Date.now() - hit.time < 120 * MIN) return hit.url;
  const entry = { video: cam.video, time: Date.now(), url: ytdlp('-f', 'bv', '--print', '%(manifest_url)s', `https://www.youtube.com/watch?v=${cam.video}`).then((o) => allowed(o.trim().split('\n')[0]).href) };
  sources.set(id, entry);
  entry.url.catch(() => sources.delete(id));
  return entry.url;
}

export function allowed(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !/(^|\.)googlevideo\.com$/.test(u.hostname)) throw new Error('Address not allowed');
  return u;
}

// Point every playlist, segment and audio track back at this server.
export const rewrite = (text, base) => {
  const local = (u) => `/api/segment?u=${encodeURIComponent(new URL(u, base).href)}`;
  return text.replace(/^(?!#)\S+$/gm, local).replace(/URI="([^"]+)"/g, (_, u) => `URI="${local(u)}"`);
};

export async function playlist(id) {
  const url = await source(id);
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) { sources.delete(id); throw new Error(`Stream answered ${r.status}`); }
  return rewrite(await r.text(), url);
}

// Google redirects between its own hosts, so check every hop.
export async function segment(u, hops = 5) {
  const r = await fetch(allowed(u), { signal: AbortSignal.timeout(30000), redirect: 'manual' });
  const next = r.status >= 300 && r.status < 400 && r.headers.get('location');
  if (!next) return r;
  if (!hops) throw new Error('Too many redirects');
  return segment(new URL(next, u).href, hops - 1);
}

export async function still(id) {
  if (!found[id]) throw new Error('Unknown camera');
  return fetch(`https://i.ytimg.com/vi/${found[id].video}/hqdefault_live.jpg`, { signal: AbortSignal.timeout(20000) });
}
