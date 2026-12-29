// Caches the feeds in memory and on disk for the local server.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as source from './feeds.mjs';

const CACHE = path.join(path.dirname(fileURLToPath(import.meta.url)), '.cache');
const mem = new Map();
const busy = new Map();

// Memory and disk cache. Old data is shown at once while a refresh runs, except for feeds marked fresh.
export async function cached(key, ttl, load, fresh = false) {
  const file = path.join(CACHE, key.replace(/[^\w-]/g, '_') + '.json');
  if (!mem.has(key)) try { mem.set(key, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { /* first run */ }
  const hit = mem.get(key);
  if (hit && Date.now() - hit.updated < ttl) return hit;
  if (!busy.has(key)) {
    busy.set(key, load().then((items) => {
      const entry = { updated: Date.now(), items };
      mem.set(key, entry);
      fs.mkdirSync(CACHE, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(entry));
      return entry;
    }).finally(() => busy.delete(key)));
  }
  const job = busy.get(key);
  if (hit && !fresh) { job.catch(() => {}); return hit; }
  try { return await job; } catch (e) {
    if (hit) return { ...hit, error: e.message };
    throw e;
  }
}

export const feeds = Object.fromEntries(Object.entries(source.feeds).map(([name, f]) => [name, () => cached(name, f.ttl * 1000, f.load, name === 'planes')]));
export const flight = (hex, call) => cached(`flight-${hex}-${call}`, 6 * 3600e3, () => source.flight(hex, call));
export const { route } = source;
