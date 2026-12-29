// Every live feed, reduced to the fields the map needs. Shared by server.mjs and the Cloudflare functions.
const BIPAD = 'https://bipadportal.gov.np/api/v1';
const HOUR = 3600e3;
const FT = 0.3048;
const NP = [79.9, 26.2, 88.4, 30.6];
const inBox = (lon, lat) => lon >= NP[0] && lon <= NP[2] && lat >= NP[1] && lat <= NP[3];

async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(40000), headers: { 'user-agent': 'nepal-live/1.0' } });
  if (!r.ok) throw new Error(`${new URL(url).hostname} answered ${r.status}`);
  return r.json();
}

export function plane(a, now) {
  if (!Number.isFinite(a.lat) || !Number.isFinite(a.lon)) return null;
  const ground = a.alt_baro === 'ground';
  return { id: a.hex, call: (a.flight || '').trim(), reg: a.r || '', type: a.t || '', lat: a.lat, lon: a.lon, ground,
    alt: ground ? null : Math.round((a.alt_geom ?? a.alt_baro ?? 0) * FT), speed: (a.gs || 0) * 0.514444,
    track: a.track ?? a.true_heading ?? 0, climb: ((a.baro_rate ?? a.geom_rate ?? 0) * FT) / 60, heli: a.category === 'A7', squawk: a.squawk || '', time: now - (a.seen_pos || 0) * 1000 };
}
export function river(r, now) {
  const time = Date.parse(r.waterLevelOn);
  const [lon, lat] = r.point?.coordinates || [];
  if (!(now - time < 48 * HOUR) || r.waterLevel == null || !Number.isFinite(lat)) return null;
  const level = r.dangerLevel && r.waterLevel >= r.dangerLevel ? 2 : r.warningLevel && r.waterLevel >= r.warningLevel ? 1 : 0;
  return { id: String(r.id), name: r.title, basin: r.basin, lat, lon, water: r.waterLevel, warning: r.warningLevel, danger: r.dangerLevel, trend: (r.steady || '').toLowerCase(), level, time };
}
export function air(s, now) {
  const time = Date.parse(s.dateTime);
  const [lon, lat] = s.point?.coordinates || [];
  if (!(now - time < 24 * HOUR) || !(s.aqi > 0 && s.aqi <= 999) || !Number.isFinite(lat)) return null;
  const pm = s.observation?.find((o) => /PM2\.?5/i.test(o.parameterCode) && o.data?.value != null);
  return { id: String(s.id), name: s.name || s.title, lat, lon, aqi: Math.round(s.aqi), pm25: pm ? Math.round(pm.data.value * 10) / 10 : null, time };
}
export function stations(list) {
  const seen = new Set();
  return list.filter((s) => /^https?:\/\//.test(s.url_resolved) && !seen.has(s.url_resolved) && seen.add(s.url_resolved))
    .map((s) => ({ id: s.stationuuid, name: s.name.trim().replace(/\s+/g, ' '), url: s.url_resolved, hls: !!s.hls, place: s.state || '', kbps: s.bitrate || 0 }));
}
const SATS = /^(ISS \(ZARYA\)|CSS \(TIANHE|HST$|HUBBLE|NOAA (15|18|19|20|21)$|METOP|FENGYUN [34]|LANDSAT|SENTINEL|TERRA$|AQUA$|SUOMI|RESOURCESAT|CARTOSAT|SAPHIR|METEOR-M|OCEANSAT|KOMPSAT|GCOM|ALOS|JILIN|CBERS|SARAL|RADARSAT|TERRASAR|PROBA|SWARM|CRYOSAT|MAX VALIER|LAPAN|FOX|AO-|SO-|FO-|IO-)/i;

// ttl is in seconds.
export const feeds = {
  planes: { ttl: 8, async load() {
    const now = Date.now();
    const d = await get('https://api.adsb.lol/v2/lat/28.2/lon/84.1/dist/250').catch(() => get('https://api.airplanes.live/v2/point/28.2/84.1/250'));
    return (d.ac || []).map((a) => plane(a, now)).filter(Boolean);
  } },
  quakes: { ttl: 120, async load() {
    const since = new Date(Date.now() - 90 * 24 * HOUR).toISOString();
    const d = await get(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minlatitude=26&maxlatitude=31&minlongitude=79.5&maxlongitude=88.8&starttime=${since}`);
    return d.features.map((f) => ({ id: f.id, name: f.properties.place, mag: f.properties.mag, time: f.properties.time, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], depth: f.geometry.coordinates[2] }));
  } },
  rivers: { ttl: 600, async load() { return (await get(`${BIPAD}/river-stations/?limit=1000`)).results.map((r) => river(r, Date.now())).filter(Boolean); } },
  air: { ttl: 600, async load() { return (await get(`${BIPAD}/pollution-stations/?limit=1000`)).results.map((s) => air(s, Date.now())).filter(Boolean); } },
  incidents: { ttl: 600, async load() {
    const names = Object.fromEntries((await get(`${BIPAD}/hazard/?limit=200`)).results.map((h) => [h.id, h.titleEn]));
    const from = Date.now() - 14 * 24 * HOUR;
    return (await get(`${BIPAD}/incident/?limit=800&ordering=-incident_on`)).results.filter((i) => i.point && Date.parse(i.incidentOn) > from)
      .map((i) => ({ id: String(i.id), name: i.title, nameNe: i.titleNe, hazard: names[i.hazard] || 'Other', verified: !!i.verified, time: Date.parse(i.incidentOn), lon: i.point.coordinates[0], lat: i.point.coordinates[1] }));
  } },
  radio: { ttl: 21600, async load() {
    let list;
    for (const host of ['de1', 'de2', 'fi1']) {
      try { list = await get(`https://${host}.api.radio-browser.info/json/stations/bycountrycodeexact/NP?hidebroken=true&order=votes&reverse=true&limit=1000`); break; } catch { /* next mirror */ }
    }
    if (!list) throw new Error('Radio directory is not reachable');
    return stations(list);
  } },
  satellites: { ttl: 21600, async load() {
    const d = await get('https://db.satnogs.org/api/tle/?format=json');
    return d.map((s) => ({ id: String(s.norad_cat_id), name: s.tle0.replace(/^0 /, '').trim(), l1: s.tle1, l2: s.tle2 })).filter((s) => SATS.test(s.name));
  } },
};

// Road route between points, through the free OSRM demo server.
export async function route(pts) {
  const parts = pts.split(';').map((p) => p.split(',').map(Number));
  if (parts.length < 2 || parts.length > 25 || !parts.every(([lon, lat]) => Number.isFinite(lon) && inBox(lon, lat))) throw new Error('Points must be inside Nepal');
  const path = parts.map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join(';');
  const d = await get(`https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson`);
  if (d.code !== 'Ok' || !d.routes?.length) throw new Error('No road route found');
  const r = d.routes[0];
  return { distance: r.distance, duration: r.duration, line: r.geometry.coordinates };
}

// Route and aircraft details for one flight.
export async function flight(hex, call) {
  if (!/^[0-9a-f]{6}$/i.test(hex)) throw new Error('Bad aircraft id');
  if (!/^[A-Z0-9]{0,8}$/i.test(call)) throw new Error('Bad callsign');
  const soft = (u) => get(u).then((d) => d.response).catch(() => null);
  const [a, r] = await Promise.all([soft(`https://api.adsbdb.com/v0/aircraft/${hex}`), call ? soft(`https://api.adsbdb.com/v0/callsign/${call}`) : null]);
  const f = r?.flightroute;
  const port = (p) => p && { code: p.iata_code, city: p.municipality, lat: p.latitude, lon: p.longitude };
  return { model: a?.aircraft ? `${a.aircraft.manufacturer} ${a.aircraft.type}` : null, owner: a?.aircraft?.registered_owner || f?.airline?.name || null, from: port(f?.origin), to: port(f?.destination) };
}

