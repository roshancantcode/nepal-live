// The whole app: node server.mjs, then open http://localhost:4710
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { feeds, flight, route } from './api.mjs';
import { cameras, playlist, rewrite, segment, still } from './cameras.mjs';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.env.PORT) || 4710;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.txt': 'text/plain', '.md': 'text/plain' };
const HLS = 'application/vnd.apple.mpegurl';

const json = (res, data, status = 200) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)); };

function pipe(upstream, res, type, cache) {
  res.writeHead(upstream.status, { 'content-type': type, 'cache-control': cache });
  Readable.fromWeb(upstream.body).on('error', () => res.destroy()).pipe(res);
}

async function api(url, res) {
  const [, , name, id] = url.pathname.split('/');
  if (Object.hasOwn(feeds, name)) return json(res, await feeds[name]());
  if (name === 'cameras') return json(res, await cameras());
  if (name === 'flight') return json(res, await flight(url.searchParams.get('hex') || '', url.searchParams.get('call') || ''));
  if (name === 'route') return json(res, await route(url.searchParams.get('pts') || ''));
  if (name === 'watch') {
    const text = await playlist(id);
    res.writeHead(200, { 'content-type': HLS, 'cache-control': 'no-store' });
    return res.end(text);
  }
  if (name === 'segment') {
    const u = url.searchParams.get('u') || '';
    const r = await segment(u);
    const type = r.headers.get('content-type') || 'application/octet-stream';
    if (!/mpegurl/i.test(type)) return pipe(r, res, type, 'no-store');
    res.writeHead(r.status, { 'content-type': HLS, 'cache-control': 'no-store' });
    return res.end(rewrite(await r.text(), u));
  }
  if (name === 'still') return pipe(await still(id), res, 'image/jpeg', 'max-age=60');
  json(res, { error: 'Not found' }, 404);
}

const server = http.createServer(async (req, res) => {
  // Only this PC may use the relay, whatever name a web page tries to reach it by.
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) { res.writeHead(403); return res.end(); }
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    return api(url, res).catch((e) => (res.headersSent ? res.destroy() : json(res, { error: e.message }, 502)));
  }
  let file;
  try { file = path.join(PUBLIC, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)); } catch { file = ''; }
  if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => console.log(`Nepal Live is running at http://localhost:${PORT}`));
