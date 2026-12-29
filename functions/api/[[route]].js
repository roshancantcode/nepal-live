// Cloudflare Pages version of the API. No yt-dlp here, so cameras are refreshing snapshots.
import { feeds, flight, route } from '../../feeds.mjs';

const json = (data, maxAge, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${maxAge}` },
});

export async function onRequest({ request, params, env }) {
  const url = new URL(request.url);
  const [name, id] = [].concat(params.route);
  const cameras = async () => (await env.ASSETS.fetch(new URL('/data/cameras.json', url))).json();
  try {
    if (Object.hasOwn(feeds, name)) return json({ updated: Date.now(), items: await feeds[name].load() }, feeds[name].ttl);
    if (name === 'cameras') return json({ updated: Date.now(), snapshot: true, items: (await cameras()).map(({ channel, match, ...c }) => c) }, 300);
    if (name === 'route') return json(await route(url.searchParams.get('pts') || ''), 60);
    if (name === 'flight') return json({ updated: Date.now(), items: await flight(url.searchParams.get('hex') || '', url.searchParams.get('call') || '') }, 21600);
    if (name === 'still') {
      const cam = (await cameras()).find((c) => c.id === id);
      if (!cam) return json({ error: 'Unknown camera' }, 60, 404);
      const r = await fetch(`https://i.ytimg.com/vi/${cam.video}/hqdefault_live.jpg`, { cf: { cacheTtl: 30 } });
      return new Response(r.body, { status: r.status, headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=30' } });
    }
    return json({ error: 'Not found' }, 60, 404);
  } catch (e) {
    return json({ error: e.message }, 10, 502);
  }
}
