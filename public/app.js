import * as maplibregl from './vendor/maplibre-gl.mjs';
import * as orbit from './vendor/satellite.es.js';
import { PMTiles, Protocol } from './vendor/pmtiles.mjs';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (text, onclick, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = onclick; return b; };
const rad = Math.PI / 180;
const PLACES = (await (await fetch('data/places.json')).json()).map(([name, type, lat, lon, height]) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), name, type, lat, lon, height }));
const NEPAL = await (await fetch('data/nepal.json')).json();
const RING = NEPAL.geometry.coordinates[0];
const BOX = [[80.05, 26.34], [88.21, 30.48]];
let VOID = '#0d0f12';
const SPOTS = await (await fetch('data/spots.json')).json();
const FACTS = await (await fetch('data/district-facts.json')).json();
const PROVINCES = ['', 'Koshi', 'Madhesh', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim'];
const KINDS = { temple: 'Temple', buddhist: 'Buddhist site', heritage: 'Heritage', museum: 'Museum', lake: 'Lake', waterfall: 'Waterfall', park: 'Nature and parks', cave: 'Cave', trek: 'Trekking', view: 'Town or viewpoint', peak: 'Mountain', glacier: 'Glacier' };

// ---------- settings, kept only in this browser
const THEMES = {
  Saffron: { solid: '#15181d', ink: '#f4f2ed', text: '#cbc8c1', muted: '#98958d', accent: '#f0a63c', void: '#0d0f12' },
  Rara: { solid: '#0f1c22', ink: '#eef6f7', text: '#bfcfd2', muted: '#869ba0', accent: '#5cc8d7', void: '#081216' },
  Gurans: { solid: '#1d1518', ink: '#f8eff1', text: '#d6c6ca', muted: '#a18e94', accent: '#f0718b', void: '#130c0e' },
  Terai: { solid: '#131c16', ink: '#eff6ee', text: '#c2d0c3', muted: '#8a9c8d', accent: '#8fcf7a', void: '#0b120d' },
  Himal: { solid: '#fbfbf9', ink: '#17191d', text: '#3d4148', muted: '#6a6e76', accent: '#c2410c', void: '#dfe4e6', light: true },
};
const prefs = { theme: 'Saffron', accent: '', speed: 1, quality: 'balanced', sound: true, terrain: true, buildings: true, names: true };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('nepal-live') || '{}')); } catch { /* private window */ }
if (!THEMES[prefs.theme]) prefs.theme = 'Saffron';
delete prefs.key; // from an older version
const keep = () => { try { localStorage.setItem('nepal-live', JSON.stringify(prefs)); } catch { /* private window */ } };
const theme = () => ({ ...THEMES[prefs.theme], ...(prefs.accent && { accent: prefs.accent }) });
const bright = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000; };
VOID = theme().void;
const HOME = { center: [84.13, 28.4], zoom: 6.4, pitch: 0, bearing: 0 };

// ---------- geometry
const km = (a, b) => {
  const s = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(s));
};
const move = (p, metres, track) => ({ lat: p.lat + (metres * Math.cos(track * rad)) / 111320, lon: p.lon + (metres * Math.sin(track * rad)) / (111320 * Math.cos(p.lat * rad)) });
const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

const inNepal = (p) => p.lon > BOX[0][0] && p.lon < BOX[1][0] && p.lat > BOX[0][1] && p.lat < BOX[1][1] && inRing(p.lon, p.lat, RING);

// ---------- text
const two = (n) => String(n).padStart(2, '0');
const nepal = (t, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kathmandu', ...o }).format(t);
const when = (t) => nepal(t, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const day = (t) => nepal(t, { day: 'numeric', month: 'short' });
const ago = (t) => { const m = Math.max(0, (Date.now() - t) / 60e3); return m < 1 ? 'just now' : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const num = (n, unit = '') => `${Math.round(n).toLocaleString('en')}${unit}`;
const compass = (d) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];
const AQI = [[50, 'Good', '#5fcf7a'], [100, 'Moderate', '#f2d14b'], [150, 'Unhealthy for sensitive people', '#ff9a3d'], [200, 'Unhealthy', '#ff5c4d'], [300, 'Very unhealthy', '#b56be0'], [Infinity, 'Hazardous', '#a8324f']];
const aqi = (v) => AQI.find((a) => v <= a[0]);
const RIVER = [['Below warning level', '#4fb0ff'], ['Above warning level', '#ffb340'], ['Above danger level', '#ff5c4d']];
const HAZARD = { Fire: '#ff7a45', 'Forest Fire': '#ff7a45', Landslide: '#c98f5a', Flood: '#4fb0ff', Thunderbolt: '#ffe14d', 'Animal Incidents': '#b8a1ff' };

// ---------- layers
const LAYERS = {
  cameras: { name: 'Cameras', color: '#f0a63c', every: 300, icon: 'camera', title: (c) => c.name,
    rows: (c) => [['Place', c.place], ['Owner', c.owner], ['Position', 'Approximate']] },
  planes: { name: 'Aircraft', color: '#7fe3ff', every: 10, icon: (p) => (p.heli ? 'heli' : 'plane'), title: (p) => p.call || p.reg || p.id.toUpperCase(),
    rows: (p) => [['Altitude', p.ground ? 'On the ground' : num(p.alt, ' m')], ['Speed', num(p.speed * 3.6, ' km/h')], ['Heading', `${num(p.track)}° ${compass(p.track)}`],
      !p.ground && ['Climb', Math.abs(p.climb) < 0.5 ? 'Level' : `${p.climb > 0 ? '+' : ''}${p.climb.toFixed(1)} m/s`], ['Type', p.type], ['Registration', p.reg], ['Squawk', p.squawk], ['Last heard', ago(p.time)]] },
  incidents: { name: 'Incidents, 14 days', color: '#ff7a45', every: 600, off: true, dated: true, tint: (i) => HAZARD[i.hazard] || '#d8d4ca', title: (i) => i.name,
    rows: (i) => [['Type', i.hazard], ['Date', day(i.time)], ['नेपाली', i.nameNe], ['Verified', i.verified ? 'Yes' : 'Not yet'], ['Position', 'Ward centre']] },
  quakes: { name: 'Earthquakes, 90 days', color: '#ff5470', every: 120, dated: true, size: (q) => 4 + q.mag * 2.2, title: (q) => `Magnitude ${q.mag}`,
    rows: (q) => [['Where', q.name], ['When', when(q.time)], ['Depth', num(q.depth, ' km')]] },
  rivers: { name: 'River levels', color: '#4fb0ff', every: 600, off: true, tint: (r) => RIVER[r.level][1], size: (r) => 4 + r.level * 3, title: (r) => r.name,
    rows: (r) => [['Status', RIVER[r.level][0]], ['Water level', `${r.water.toFixed(2)} m`], ['Warning at', r.warning && `${r.warning} m`], ['Danger at', r.danger && `${r.danger} m`], ['Trend', r.trend], ['Basin', r.basin], ['Measured', when(r.time)]] },
  air: { name: 'Air quality', color: '#5fcf7a', every: 600, off: true, tint: (a) => aqi(a.aqi)[2], size: () => 12, label: (a) => String(a.aqi), title: (a) => a.name,
    rows: (a) => [['Air quality index', a.aqi], ['Meaning', aqi(a.aqi)[1]], ['PM2.5', a.pm25 != null && `${a.pm25} µg/m³`], ['Measured', when(a.time)]] },
  spots: { name: 'Tourist places', color: '#ffd9a0', icon: (p) => `s-${p.cat}`, title: (p) => p.name,
    rows: (p) => [['Type', KINDS[p.cat]], ['नेपाली', p.ne], ['Height', !p.near && heightOf(p)], ['Position', p.near && 'Approximate, centre of the area']] },
  satellites: { name: 'Satellites', color: '#d9c7ff', every: 21600, icon: 'sat', off: true, title: (s) => s.name,
    rows: (s) => [['Altitude', num(s.alt, ' km')], ['Speed', num(s.speed * 3600, ' km/h')], ['Above Kathmandu', s.elev > 0 ? `${num(s.elev)}° up, ${compass(s.azim)}` : 'Below the horizon'], ['Next pass', s.pass]] },
  places: { name: 'Peaks and airports', color: '#f3efe6', off: true, icon: (p) => p.type, title: (p) => p.name,
    rows: (p) => [['Type', { peak: 'Mountain', airport: 'Airport', city: 'City' }[p.type]], ['Height', p.height && num(p.height, ' m')]] },
};
const heightOf = (p) => { const h = map.queryTerrainElevation?.([p.lon, p.lat]); return h ? `about ${num(Math.round(h / 10) * 10)} m` : null; };
const S = { data: {}, info: {}, on: {}, sel: null, follow: null, day: 14, base: 'sat', mode: 'normal', trails: {}, tour: null };
for (const k in LAYERS) { S.on[k] = !LAYERS[k].off; S.data[k] = []; }
const find = (kind, id) => S.data[kind]?.find((x) => x.id === id);
const pos = (kind, x) => (kind === 'planes' ? flying(x) : x);
const flying = (p) => ({ ...p, ...(p.ground ? {} : move(p, p.speed * Math.min(60, Math.max(0, (Date.now() - p.time) / 1000)), p.track)) });

// ---------- map
const hash = new URLSearchParams(location.hash.slice(1));
const start = (() => {
  const v = (hash.get('v') || '').split(',').map(Number);
  return v.length === 5 && v.every(Number.isFinite) ? { center: [v[1], v[0]], zoom: v[2], pitch: v[3], bearing: v[4] } : HOME;
})();
const OFM = 'https://tiles.openfreemap.org';
const text = (field, size, extra) => ({ 'text-field': field, 'text-font': ['Noto Sans Regular'], 'text-size': size, ...extra });
const halo = { 'text-color': '#f6f3ec', 'text-halo-color': 'rgba(8,10,13,.85)', 'text-halo-width': 1.3 };
const placeName = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];

const VOID_SKY = () => ({ 'sky-color': VOID, 'horizon-color': VOID, 'fog-color': VOID, 'sky-horizon-blend': 0.5, 'horizon-fog-blend': 0.3, 'fog-ground-blend': 0.95 });
const DARK_SKY = VOID_SKY();
const DAY_SKY = { 'sky-color': '#5f8fc4', 'horizon-color': '#dfe7ec', 'fog-color': '#c9d3da', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.85 };
const LIMIT = [79.9, 26.2, 88.35, 30.6];
// Everything on earth except Nepal, painted over the map.
const OUTSIDE = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[40, 0], [130, 0], [130, 60], [40, 60], [40, 0]], RING] } };
const within = ['within', { type: 'Polygon', coordinates: [RING.filter((_, i) => i % 6 === 0 || i === RING.length - 1)] }];

// Free 3D sources. Terrain: Copernicus heights from Mapterhorn, or the older AWS tiles if it is down.
const good = await fetch('https://tiles.mapterhorn.com/5/23/13.webp', { signal: AbortSignal.timeout(4000) }).then((r) => r.ok, () => false);
const DEM = good ? { type: 'raster-dem', tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'], tileSize: 512, maxzoom: 12, encoding: 'terrarium', attribution: 'Terrain © Mapterhorn, Copernicus' }
  : { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 13, encoding: 'terrarium', attribution: 'Terrain: Mapzen, AWS' };
// Buildings: Overture Maps, which adds footprints found in satellite images. This is the public address in its docs;
// tiles.overturemaps.org refuses pages.dev sites. Releases expire, so ask for the newest.
const tiles = new Protocol();
const walls = new Worker('walls.js', { type: 'module' });
maplibregl.addProtocol('pmtiles', async (q, stop) => {
  const r = await tiles.tile(q, stop);
  const t = q.url.match(/buildings\.pmtiles\/14\/(\d+)\/(\d+)$/);
  if (t && r.data?.byteLength) { const copy = new Uint8Array(r.data).slice().buffer; walls.postMessage({ tile: copy, x: +t[1], y: +t[2] }, [copy]); }
  return r;
});
const OVERTURE = await fetch('https://stac.overturemaps.org/catalog.json', { signal: AbortSignal.timeout(4000) }).then((r) => r.json()).then((d) => d.latest || d.links.find((l) => l.latest).title.split(' ')[0]).then((v) => (/^[\d.-]+$/.test(v) ? `pmtiles://https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/${v}/buildings.pmtiles` : null)).catch(() => null);
const HOUSES = OVERTURE ? { source: 'houses', 'source-layer': 'building' } : { source: 'osm', 'source-layer': 'building' };
// Few buildings in Nepal have a mapped height, so the rest get 2 to 5 storeys, always the same for the same building.
const houseHeight = ['coalesce', ['get', 'height'], ['get', 'render_height'], ['*', 3.1, ['coalesce', ['get', 'num_floors'], ['+', 2, ['%', ['to-number', ['id'], 0], 4]]]]];
const ratio = () => Math.min(devicePixelRatio, { fast: 0.85, balanced: 1.35, sharp: 3 }[prefs.quality] || 1.35);
const ROADS = ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track'], true, false];
// Roads thin out by importance, like a printed map.
const roadWidth = (extra) => { const w = (big, mid, low) => ['+', extra, ['match', ['get', 'class'], ['motorway', 'trunk'], big, ['primary', 'secondary'], mid, low]]; return ['interpolate', ['exponential', 1.4], ['zoom'], 7, w(0.9, 0.4, 0), 11, w(2, 1.3, 0.3), 14, w(5, 4, 2), 18, w(17, 14, 9)]; };
// A width in real metres at Nepal's latitude.
const metres = (m) => { const k = (z) => (2 ** z * 512) / (40075016 * Math.cos(28 * rad)); return ['interpolate', ['exponential', 2], ['zoom'], 14, ['*', m, k(14)], 24, ['*', m, k(24)]]; };
const vis = (on) => (on ? 'visible' : 'none');
const map = new maplibregl.Map({
  container: 'map', ...start, minZoom: 4.6, maxZoom: 19, pixelRatio: ratio(), fadeDuration: 120, keyboard: false, dragPan: { linearity: 0.28, maxSpeed: 2600, deceleration: 3000 }, maxPitch: 85, maxBounds: [[72, 19], [96, 37]], attributionControl: false,
  style: {
    version: 8, glyphs: `${OFM}/fonts/{fontstack}/{range}.pbf`,
    sky: { ...DARK_SKY },
    sources: {
      sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 18, bounds: LIMIT, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
      sat19: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, minzoom: 19, maxzoom: 19, bounds: [85.215, 27.635, 85.5, 27.775] },
      dem: DEM, shade: DEM,
      ...(OVERTURE && { houses: { type: 'vector', url: OVERTURE, attribution: 'Buildings © Overture Maps, OpenStreetMap' } }),
      osm: { type: 'vector', url: `${OFM}/planet`, attribution: '© OpenStreetMap contributors, OpenFreeMap' },
      districts: { type: 'geojson', data: 'data/districts.json' },
      nepal: { type: 'geojson', data: NEPAL },
      outside: { type: 'geojson', data: OUTSIDE },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': VOID } },
      { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': -0.15, 'raster-fade-duration': 150 } },
      { id: 'sat19', type: 'raster', source: 'sat19', minzoom: 18.4, paint: { 'raster-fade-duration': 150 } },
      { id: 'land', type: 'fill', source: 'osm', 'source-layer': 'landcover', layout: { visibility: 'none' }, paint: { 'fill-color': '#ccc', 'fill-opacity': 0.8 } },
      { id: 'parks', type: 'fill', source: 'osm', 'source-layer': 'park', layout: { visibility: 'none' }, paint: { 'fill-color': '#8fbf7a', 'fill-opacity': 0.25 } },
      { id: 'urban', type: 'fill', source: 'osm', 'source-layer': 'landuse', layout: { visibility: 'none' }, filter: ['match', ['get', 'class'], ['residential', 'commercial', 'industrial'], true, false], paint: { 'fill-color': '#ddd', 'fill-opacity': 0.6 } },
      { id: 'hills', type: 'hillshade', source: 'shade', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.5 } },
      { id: 'water', type: 'fill', source: 'osm', 'source-layer': 'water', layout: { visibility: 'none' }, paint: { 'fill-color': '#1d3a52' } },
      { id: 'streams', type: 'line', source: 'osm', 'source-layer': 'waterway', layout: { visibility: 'none' }, paint: { 'line-color': '#2b5474', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 14, 2.4] } },
      { id: 'road-case', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 11, filter: ROADS, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#999', 'line-width': roadWidth(1.6) } },
      { id: 'roads', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 7, filter: ROADS, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': roadWidth(0) } },
      { id: 'kerb', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 14, filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'], true, false], layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#9a958b', 'line-width': metres(['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 13.4, 'secondary', 11.2, 'tertiary', 9.2, 6.9]) } },
      { id: 'asphalt', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 14, filter: ROADS, layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['match', ['get', 'class'], ['track', 'path'], '#8a7558', '#45484d'], 'line-width': metres(['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 11, 'secondary', 9, 'tertiary', 7.5, 'track', 3.5, 5.5]) } },
      { id: 'asphalt-line', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 15, filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], true, false], layout: { visibility: 'none' }, paint: { 'line-color': '#f2ead8', 'line-width': metres(0.18), 'line-dasharray': [16, 22] } },
      { id: 'district-lines', type: 'line', source: 'districts', minzoom: 7.5, paint: { 'line-color': '#fff', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 7.5, 0, 8.5, 0.3, 12, 0.12], 'line-width': 0.8 } },
      { id: 'buildings', type: 'fill-extrusion', ...HOUSES, minzoom: 14.5, paint: { 'fill-extrusion-color': '#c9c3b6', 'fill-extrusion-height': houseHeight, 'fill-extrusion-opacity': 0.9 } },
      { id: 'roofs', type: 'fill-extrusion', ...HOUSES, minzoom: 14.5, layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': ['match', ['%', ['to-number', ['id'], 0], 5], 0, '#8f8a82', 1, '#a39c90', 2, '#7f8a8c', 3, '#9b6b55', '#b0a898'], 'fill-extrusion-height': ['+', houseHeight, 0.35], 'fill-extrusion-base': houseHeight, 'fill-extrusion-vertical-gradient': false } },
      { id: 'outside', type: 'fill', source: 'outside', paint: { 'fill-color': VOID, 'fill-antialias': false } },
      { id: 'border-glow', type: 'line', source: 'nepal', maxzoom: 11, layout: { 'line-join': 'round' }, paint: { 'line-color': '#f0a63c', 'line-width': 9, 'line-blur': 9, 'line-opacity': 0.55 } },
      { id: 'border', type: 'line', source: 'nepal', layout: { 'line-join': 'round' }, paint: { 'line-color': '#fff6e6', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.8, 9, 3] } },
      { id: 'road-names', type: 'symbol', source: 'osm', 'source-layer': 'transportation_name', minzoom: 13, layout: text(placeName, 11, { 'symbol-placement': 'line', visibility: 'none' }), paint: halo },
      { id: 'poi', type: 'symbol', source: 'osm', 'source-layer': 'poi', minzoom: 15.5, filter: within, layout: text(placeName, 11, { visibility: 'none', 'text-max-width': 8, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] }), paint: halo },
      { id: 'towns', type: 'symbol', source: 'osm', 'source-layer': 'place', filter: ['all', within, ['any', ['==', ['get', 'class'], 'city'], ['all', ['>=', ['zoom'], 8.5], ['==', ['get', 'class'], 'town']], ['all', ['>=', ['zoom'], 11.5], ['==', ['get', 'class'], 'village']]]], layout: text(placeName, ['match', ['get', 'class'], 'city', 13, 11.5], { 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] }), paint: halo },
    ],
    terrain: { source: 'dem', exaggeration: 1 },
  },
});
map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
map.once('load', () => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
map.scrollZoom.setWheelZoomRate(1 / 260);
map.scrollZoom.setZoomRate(1 / 75);
let sim = null;
window.nepalLive = { map, S, get sim() { return sim; } };

const ICONS = {
  plane: 'M16 2l2 3v7l11 7v3l-11-3.5V25l4 3v2l-6-1.5L10 30v-2l4-3v-6.5L3 22v-3l11-7V5z',
  heli: 'M15 3h2v5l9-4 1 2-9 4.5c2 1 3 3 3 5.5 0 3-1.5 5-3 6v4h3v2H11v-2h3v-4c-1.5-1-3-3-3-6 0-2.5 1-4.5 3-5.5L5 6l1-2 9 4z',
  camera: 'M3 9h17a2 2 0 0 1 2 2v2.5l7-4v13l-7-4V21a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2z',
  sat: 'M12 12h8v8h-8zM1 11h9v10H1zM22 11h9v10h-9z',
  's-temple': 'M16 3l3 5h-1v3h7l3 5h-3v11H7V16H4l3-5h7V8h-1z', 's-buddhist': 'M15 2h2v4l3 5c5 1 8 5 8 9h2v5H2v-5h2c0-4 3-8 8-9l3-5z', 's-heritage': 'M4 26V11h4v4h4V7h2V4h4v3h2v8h4v-4h4v15h-9v-6h-6v6z',
  's-museum': 'M16 4l13 7v3H3v-3zM5 16h4v8H5zM14 16h4v8h-4zM23 16h4v8h-4zM3 25h26v3H3z', 's-lake': 'M3 14c4-5 7-5 11 0s7 5 14 0v5c-7 5-10 5-14 0s-7-5-11 0zM3 22c4-5 7-5 11 0s7 5 14 0v5c-7 5-10 5-14 0s-7-5-11 0z',
  's-waterfall': 'M5 4h22v5h-3v11h-4V9h-2v14h-4V9h-2v11H8V9H5zM4 25h24v3H4z', 's-park': 'M16 2l8 11h-4l6 9h-8v7h-4v-7H6l6-9H8z', 's-cave': 'M3 27C3 14 8 5 16 5s13 9 13 22h-7c0-6-2-10-6-10s-6 4-6 10z',
  's-trek': 'M17 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM13 10h5l3 5h4v3h-6l-2-3-1 5 4 4v6h-3v-5l-5-4-3 9H6l5-13-3 2v4H5v-6z', 's-view': 'M16 8c7 0 12 8 12 8s-5 8-12 8S4 16 4 16s5-8 12-8zm0 3a5 5 0 1 0 .01 0z', 's-peak': 'M16 5l13 22H3z', 's-glacier': 'M12 6l5 8 3-4 9 17H3z',
  peak: 'M16 6l12 20H4z', airport: 'M16 5a11 11 0 1 0 .01 0zM14 10h4v12h-4z', city: 'M16 11a5 5 0 1 0 .01 0z',
};
function addIcons() {
  for (const [name, d] of Object.entries(ICONS)) {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
    const g = c.getContext('2d');
    g.scale(2, 2);
    const p = new Path2D(d);
    g.strokeStyle = 'rgba(8,10,13,.9)'; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(p);
    g.fillStyle = (LAYERS[{ plane: 'planes', heli: 'planes', camera: 'cameras', sat: 'satellites' }[name]] || (name.startsWith('s-') ? LAYERS.spots : LAYERS.places)).color;
    g.fill(p, 'evenodd');
    map.addImage(name, g.getImageData(0, 0, 64, 64), { pixelRatio: 2.6 });
  }
}

// Brick, plaster and painted concrete, picked per building. Up close they get windows and doors.
const COLOURS = ['#b0694a', '#dccbae', '#c99f80', '#e6dfd2', '#9fb4bb', '#d6b07c', '#bfb3a4'];
const pickOne = (list) => ['match', ['%', ['to-number', ['id'], 0], 7], ...list.slice(0, 6).flatMap((c, i) => [i, c]), list[6]];
const PAINTS = pickOne(COLOURS); const WALLS = pickOne(COLOURS.map((_, i) => `wall${i}`));
function addWalls() {
  COLOURS.forEach((colour, n) => {
    const size = 256; const c = Object.assign(document.createElement('canvas'), { width: size, height: size }); const g = c.getContext('2d');
    g.fillStyle = colour; g.fillRect(0, 0, size, size);
    if (n === 0 || n === 2) { g.fillStyle = 'rgba(60,25,12,.2)'; for (let y = 0; y < size; y += 16) { g.fillRect(0, y, size, 2); for (let x = (y / 16) % 2 ? 0 : 16; x < size; x += 32) g.fillRect(x, y, 2, 16); } }
    g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(0, size - 16, size, 16); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, size - 19, size, 3);
    const wood = n % 2 ? '#5a3a24' : '#f1ece0';
    const w = 92; const x = (size - w) / 2; g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x - 6, 62, w + 18, 120);
    g.fillStyle = wood; g.fillRect(x - 9, 54, w + 18, 124); g.fillRect(x - 15, 178, w + 30, 9);
    const sky = g.createLinearGradient(0, 62, 0, 170); sky.addColorStop(0, '#5d7f93'); sky.addColorStop(1, '#20303b'); g.fillStyle = sky; g.fillRect(x, 63, w, 106);
    g.fillStyle = wood; g.fillRect(size / 2 - 3, 63, 6, 106); g.fillRect(x, 98, w, 5);
    map.addImage(`wall${n}`, g.getImageData(0, 0, size, size), { pixelRatio: 1 });
  });
}

const fc = (features) => ({ type: 'FeatureCollection', features });
const point = (x, properties) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: [x.lon, x.lat] } });
const visible = (kind) => S.data[kind].filter((x) => !LAYERS[kind].dated || (S.day === 14 && kind === 'quakes') || inDay(x.time)); // quakes are rare, so show 90 days of them
const inDay = (t) => { const d = Math.floor((Date.now() - t) / 864e5); return S.day === 14 ? d <= 14 : d === 14 - S.day; };

function features(kind) {
  const L = LAYERS[kind];
  return fc(visible(kind).map((x) => point(pos(kind, x), {
    id: x.id, icon: typeof L.icon === 'function' ? L.icon(x) : L.icon || '', color: L.tint?.(x) || L.color, size: L.size?.(x) || 5,
    rot: kind === 'planes' ? x.track : 0, label: L.label ? L.label(x) : kind === 'places' && x.height ? `${x.name}\n${num(x.height)} m` : L.title(x), dim: kind === 'cameras' && !x.live ? 0.35 : 1, rank: x.height ? -x.height : x.rank ? -x.rank : 0, cat: x.cat || '',
  })));
}
const draw = (kind) => map.getSource(kind)?.setData(features(kind));

function addLayers() {
  addIcons(); addWalls();
  // District fills for the Districts view, hidden until chosen.
  map.addLayer({ id: 'district-fill', type: 'fill', source: 'districts', layout: { visibility: 'none' }, paint: { 'fill-color': ['case', ['boolean', ['feature-state', 'hover'], false], 'rgba(240,166,60,.28)', ['boolean', ['feature-state', 'pick'], false], 'rgba(240,166,60,.4)', 'rgba(240,166,60,.05)'], 'fill-outline-color': 'rgba(240,166,60,.5)' } });
  map.addLayer({ id: 'district-label', type: 'symbol', source: 'districts', layout: { visibility: 'none', ...text(['get', 'name'], ['interpolate', ['linear'], ['zoom'], 6, 9, 9, 14], { 'text-allow-overlap': false }) }, paint: halo });
  map.addSource('trail', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'trail', type: 'line', source: 'trail', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 2.5, 'line-opacity': ['get', 'opacity'] } });
  map.addSource('measure', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'measure-line', type: 'line', source: 'measure', filter: ['==', '$type', 'LineString'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['case', ['get', 'road'], '#7fe3ff', '#f0a63c'], 'line-width': 3, 'line-dasharray': ['case', ['get', 'road'], ['literal', [1, 0]], ['literal', [2, 1.5]]] } });
  map.addLayer({ id: 'measure-dot', type: 'circle', source: 'measure', filter: ['==', '$type', 'Point'], paint: { 'circle-radius': 5, 'circle-color': '#17130b', 'circle-stroke-color': '#f0a63c', 'circle-stroke-width': 2 } });
  map.addSource('selected', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'selected', type: 'circle', source: 'selected', paint: { 'circle-radius': 19, 'circle-color': 'rgba(240,166,60,.12)', 'circle-stroke-color': '#f0a63c', 'circle-stroke-width': 1.6 } });
  for (const kind of ['spots', 'rivers', 'incidents', 'quakes', 'air', 'places', 'satellites', 'cameras', 'planes']) {
    const L = LAYERS[kind];
    map.addSource(kind, { type: 'geojson', data: features(kind), ...(kind === 'cameras' && { cluster: true, clusterRadius: 34, clusterMaxZoom: 15 }) });
    const layout = { visibility: S.on[kind] ? 'visible' : 'none' };
    if (L.icon) {
      map.addLayer({ id: kind, type: 'symbol', source: kind, ...(kind === 'cameras' && { filter: ['!', ['has', 'point_count']] }),
        layout: { ...layout, 'icon-image': ['get', 'icon'], 'icon-rotate': ['get', 'rot'], 'icon-rotation-alignment': kind === 'planes' ? 'map' : 'viewport', 'icon-pitch-alignment': kind === 'planes' ? 'map' : 'viewport',
          'icon-allow-overlap': kind !== 'places' && kind !== 'spots', 'icon-size': kind === 'spots' ? 0.72 : 1, 'icon-padding': kind === 'spots' ? 5 : 2, 'text-optional': true, 'symbol-sort-key': ['get', 'rank'], ...text(['get', 'label'], 11, { 'text-offset': [0, 1.35], 'text-anchor': 'top' }) },
        paint: { ...halo, 'icon-opacity': ['get', 'dim'] } });
    } else {
      map.addLayer({ id: kind, type: 'circle', source: kind, layout, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, ['*', ['get', 'size'], 0.6], 11, ['get', 'size']], 'circle-color': ['get', 'color'], 'circle-opacity': kind === 'quakes' ? 0.45 : 0.9, 'circle-stroke-color': kind === 'quakes' ? '#ff5470' : 'rgba(8,10,13,.8)', 'circle-stroke-width': 1.2 } });
    }
    if (kind === 'air') map.addLayer({ id: 'air-text', type: 'symbol', source: 'air', layout: { ...layout, ...text(['get', 'label'], 10, { 'text-font': ['Noto Sans Bold'], 'text-allow-overlap': true }) }, minzoom: 6, paint: { 'text-color': '#111' } });
    if (kind === 'cameras') {
      map.addLayer({ id: 'camera-groups', type: 'circle', source: 'cameras', filter: ['has', 'point_count'], layout, paint: { 'circle-radius': 14, 'circle-color': '#f0a63c', 'circle-stroke-color': 'rgba(8,10,13,.85)', 'circle-stroke-width': 2 } });
      map.addLayer({ id: 'camera-count', type: 'symbol', source: 'cameras', filter: ['has', 'point_count'], layout: { ...layout, ...text(['get', 'point_count_abbreviated'], 12, { 'text-font': ['Noto Sans Bold'], 'text-allow-overlap': true }) }, paint: { 'text-color': '#17130b' } });
    }
  }
}
const EXTRA = { cameras: ['camera-groups', 'camera-count'], air: ['air-text'] };

// ---------- layer panel
function drawPanel() {
  drawTypes();
  document.querySelector('.replay').hidden = !S.on.incidents && !S.on.quakes;
  $('layer-list').replaceChildren(...Object.entries(LAYERS).map(([kind, L]) => {
    const li = el('li');
    const b = btn('', () => toggle(kind));
    b.setAttribute('aria-pressed', S.on[kind]);
    b.style.setProperty('--c', L.color);
    const i = S.info[kind];
    const count = kind === 'cameras' ? S.data.cameras.filter((c) => c.live).length : visible(kind).length;
    const small = el('small', i?.error ? 'err' : '', i?.error && !count ? 'offline' : L.every && !i ? '...' : String(count));
    b.title = i?.error ? `${i.error}${i.updated ? `. Showing data from ${when(i.updated)}` : ''}` : i?.updated ? `Updated ${ago(i.updated)}` : '';
    b.append(el('i'), el('span', '', L.name), small);
    li.append(b);
    return li;
  }));
}
function toggle(kind, on = !S.on[kind]) {
  S.on[kind] = on;
  for (const id of [kind, ...(EXTRA[kind] || [])]) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  drawPanel(); saveHash();
}
function drawFeed() {
  const items = ['incidents', 'quakes'].flatMap((kind) => S.data[kind].map((x) => ({ kind, x, time: x.time })))
    .concat(S.data.rivers.filter((r) => r.level).map((x) => ({ kind: 'rivers', x, time: x.time })))
    .sort((a, b) => b.time - a.time).slice(0, 25);
  $('feed').replaceChildren(...items.map(({ kind, x }) => {
    const li = el('li');
    const b = btn('', () => select(kind, x.id, true));
    b.append(el('b', '', kind === 'quakes' ? `M${x.mag} ${x.name}` : x.name), el('small', '', kind === 'rivers' ? RIVER[x.level][0] : kind === 'incidents' ? day(x.time) : ago(x.time)));
    li.append(b);
    return li;
  }));
}

// ---------- loading
async function load(kind) {
  const L = LAYERS[kind];
  try {
    if (document.hidden && S.info[kind]) return;
    const r = await fetch(`/api/${kind}`);
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    // The hosted version has no video relay. It says so here, with the camera list.
    if (kind === 'cameras') snapshotMode = !!d.snapshot;
    S.info[kind] = { updated: d.updated, error: d.error };
    // Satellites pass over the whole region; everything else must be inside Nepal.
    const kept = S.sel?.kind === kind && d.items.find((x) => x.id === S.sel.id);
    S.data[kind] = kind === 'satellites' ? d.items : d.items.filter((x) => x === kept || inNepal(x));
    if (kind === 'planes') remember();
    if (kind === 'satellites') track();
    draw(kind);
    if (S.sel?.kind === kind) refreshCard();
  } catch (e) {
    S.info[kind] = { ...S.info[kind], error: e.message || 'Not reachable' };
  } finally {
    setTimeout(load, (S.info[kind]?.error ? Math.min(30, L.every) : snapshotMode && kind === 'planes' ? 30 : L.every) * 1000, kind); // hosted: fewer calls, free quota
    drawPanel();
    if (L.dated || kind === 'rivers') drawFeed();
  }
}
function remember() {
  const seen = new Set();
  for (const p of S.data.planes) {
    seen.add(p.id);
    const t = (S.trails[p.id] ||= []);
    if (!t.length || t.at(-1)[0] !== p.lon || t.at(-1)[1] !== p.lat) t.push([p.lon, p.lat]);
    if (t.length > 300) t.shift();
  }
  for (const id in S.trails) if (!seen.has(id) && S.sel?.id !== id) delete S.trails[id];
}

// ---------- satellites
const KTM = { latitude: 27.7103 * rad, longitude: 85.3222 * rad, height: 1.4 };
function where(rec, t) {
  const pv = orbit.propagate(rec, t);
  if (!pv?.position) return null;
  const gmst = orbit.gstime(t);
  const g = orbit.eciToGeodetic(pv.position, gmst);
  const look = orbit.ecfToLookAngles(KTM, orbit.eciToEcf(pv.position, gmst));
  return { lat: g.latitude / rad, lon: orbit.degreesLong(g.longitude), alt: g.height, speed: Math.hypot(pv.velocity.x, pv.velocity.y, pv.velocity.z), elev: look.elevation / rad, azim: ((look.azimuth / rad) + 360) % 360 };
}
function track() {
  const now = new Date();
  for (const s of S.data.satellites) {
    s.rec ||= orbit.twoline2satrec(s.l1, s.l2);
    Object.assign(s, where(s.rec, now) || { lat: 0, lon: 0, elev: -90 });
  }
}
function nextPass(s) {
  let rise = null; let best = null;
  for (let t = Date.now(), end = t + 48 * 3600e3; t < end; t += 30e3) {
    const w = where(s.rec, new Date(t));
    if (w?.elev > 10) { rise ??= t; if (!best || w.elev > best.elev) best = { ...w, t }; } else if (rise) break;
  }
  return best ? `${when(rise)}, peaks ${num(best.elev)}° ${compass(best.azim)}` : 'None in 48 h';
}
function groundTrack(s) {
  const parts = [[]];
  for (let m = -20; m <= 45; m += 0.5) {
    const w = where(s.rec, new Date(Date.now() + m * 60e3));
    if (!w) continue;
    const last = parts.at(-1).at(-1);
    if (last && Math.abs(last[0] - w.lon) > 180) parts.push([]);
    parts.at(-1).push([w.lon, w.lat]);
  }
  return parts.filter((p) => p.length > 1);
}

// ---------- selection
let hls = null;
let snapshotMode = false;
let timers = [];
function closeCard() {
  hls?.destroy(); hls = null;
  timers.forEach(clearInterval); timers = [];
  $('card').querySelector('video')?.pause();
  $('card').hidden = true;
}
function clear() { stopFollow(); closeCard(); if (pickedDistrict != null) { map.setFeatureState({ source: 'districts', id: pickedDistrict }, { pick: false }); pickedDistrict = null; } S.sel = null; mark(); saveHash(); }

function select(kind, id, fly) {
  const x = find(kind, id);
  if (!x) return;
  if (S.sel?.id !== id) stopFollow();
  if (!S.on[kind]) toggle(kind, true);
  if (LAYERS[kind].dated && !inDay(x.time)) setDay(14);
  closeCard();
  $('wall').hidden = true;
  if (innerWidth <= 800) openLayers(false);
  S.sel = { kind, id };
  if (kind === 'satellites') x.pass = nextPass(x);
  if (kind === 'planes') fetch(`/api/flight?hex=${x.id}&call=${encodeURIComponent(x.call)}`).then((r) => r.json()).then((d) => { S.extra = { id, ...d.items }; if (S.sel?.id === id) { refreshCard(); mark(); } }).catch(() => {});
  drawCard(kind, x);
  mark(); saveHash();
  if (fly) flyTo(kind, x);
}
function flyTo(kind, x) {
  const p = pos(kind, x);
  const zoom = { cameras: 14, planes: 9.5, satellites: 5, places: x.type === 'peak' ? 12 : 13.5, spots: { peak: 12, park: 11.5, trek: 13, glacier: 12, lake: 14 }[x.cat] || 15.5, quakes: 9 }[kind] || 11.5;
  map.flyTo({ center: [p.lon, p.lat], zoom: Math.max(zoom, kind === 'satellites' ? 0 : Math.min(map.getZoom(), 15)), pitch: kind === 'satellites' ? 0 : 60, duration: 2600, essential: false });
}
function rows(kind, x) {
  const list = LAYERS[kind].rows(x).filter((r) => r && r[1] != null && r[1] !== '' && r[1] !== false);
  if (kind === 'planes' && S.extra?.id === x.id) {
    const e = S.extra;
    if (e.model) list.unshift(['Aircraft', e.model]);
    if (e.owner) list.unshift(['Operator', e.owner]);
    if (e.from && e.to) list.unshift(['Usual route', `${e.from.city} (${e.from.code}) to ${e.to.city} (${e.to.code})`]);
  }
  const d = districtAt(pos(kind, x));
  if (d && kind !== 'satellites') list.push(['District', d]);
  return list;
}
const table = (kind, x) => { const dl = el('dl'); for (const [k, v] of rows(kind, x)) dl.append(el('dt', '', k), el('dd', '', String(v))); return dl; };
function refreshCard() {
  const x = S.sel && find(S.sel.kind, S.sel.id);
  if (x) $('card').querySelector('dl')?.replaceWith(table(S.sel.kind, x));
}

function drawCard(kind, x) {
  const L = LAYERS[kind];
  const card = $('card');
  const head = el('header');
  const names = el('div');
  names.append(el('span', 'kind', L.name), el('h3', '', L.title(x)));
  const close = btn('', clear, 'icon');
  close.setAttribute('aria-label', 'Close');
  close.innerHTML = X;
  head.append(names, close);
  const acts = el('div', 'acts');
  if (kind === 'planes') acts.append(btn('Ride along', () => follow('chase'), 'main'), btn('Cockpit', () => follow('cockpit')), btn('Follow', () => follow('map')));
  else if (kind === 'satellites') acts.append(btn('Follow', () => follow('map'), 'main'));
  else acts.append(btn('Fly here', () => flyTo(kind, x), kind === 'cameras' ? '' : 'main'), btn('Orbit', () => follow('orbit')));
  if (kind === 'spots' || kind === 'places') acts.append(btn('Drive from Kathmandu', () => { setMeasure(true); addMeasurePoint(85.3157, 27.7088).then(() => addMeasurePoint(x.lon, x.lat)); map.fitBounds([[Math.min(85.3157, x.lon), Math.min(27.7088, x.lat)], [Math.max(85.3157, x.lon), Math.max(27.7088, x.lat)]], { padding: 120, pitch: 0 }); }));
  if (kind === 'spots' || kind === 'places') acts.append(btn('Fly around', () => startSim('heli', [x.lon, x.lat - 0.02, 0])));
  const extra = kind === 'cameras' ? [screen(x), weather(x)] : kind === 'spots' ? [about(x.wiki, x.desc), weather(x)] : kind === 'places' ? [about(x.name.replace(/ Airport$/, (m) => m)), weather(x)] : [];
  card.replaceChildren(head, ...extra, table(kind, x), acts, ...(kind === 'satellites' ? [] : [nearby(kind, x)]));
  card.hidden = false;
  card.scrollTop = 0;
}
function nearby(kind, x) {
  const here = pos(kind, x);
  const box = el('div', 'near');
  const list = ['spots', 'cameras', 'planes', 'incidents', 'quakes', 'rivers', 'air', 'places'].flatMap((k) => S.data[k].filter((y) => y.id !== x.id && (k !== 'cameras' || y.live)).map((y) => ({ k, y, d: km(here, pos(k, y)) })));
  const cam = list.filter((n) => n.k === 'cameras').sort((a, b) => a.d - b.d)[0];
  const near = list.filter((n) => n.d < 50 && n !== cam).sort((a, b) => a.d - b.d).slice(0, 6);
  if (cam) near.unshift(cam);
  box.append(el('h2', '', 'Nearby'), ...near.map((n) => { const b = btn('', () => select(n.k, n.y.id, true)); b.append(el('span', '', `${n.k === 'cameras' ? 'Camera: ' : ''}${LAYERS[n.k].title(n.y)}`), el('small', '', num(n.d, ' km'))); return b; }));
  return box;
}

function screen(cam) {
  const box = el('div', 'screen');
  const img = Object.assign(el('img'), { src: `/api/still/${cam.id}?t=${Math.floor(Date.now() / 6e4)}`, alt: `Latest picture from ${cam.name}` });
  const state = el('span', 'state mono', cam.live ? 'Connecting' : 'Offline now');
  box.append(img, state);
  img.onerror = () => { state.textContent = 'Offline now'; state.classList.remove('live'); };
  if (snapshotMode) {
    state.textContent = 'Snapshot';
    const tick = setInterval(() => { if (S.sel?.id !== cam.id) { clearInterval(tick); return; } img.src = `/api/still/${cam.id}?t=${Date.now()}`; }, 20000);
    timers.push(tick);
  } else if (cam.live) play(cam, box, state);
  return box;
}
async function play(cam, box, state) {
  const { default: Hls } = await import('./vendor/hls.min.mjs');
  if (S.sel?.id !== cam.id) return;
  const video = Object.assign(el('video'), { controls: true, muted: true, autoplay: true, playsInline: true });
  const fail = (why) => { state.textContent = 'Still picture'; state.classList.remove('live'); video.remove(); state.title = why; toast(`Live video did not start: ${why}`); };
  if (!Hls.isSupported()) return fail('this browser cannot play it');
  hls = new Hls({ manifestLoadingTimeOut: 60000, levelLoadingTimeOut: 30000, fragLoadingTimeOut: 60000, capLevelToPlayerSize: true, startLevel: 0, liveSyncDurationCount: 3 });
  const mine = hls;
  let retries = 0;
  hls.on(Hls.Events.ERROR, (_, d) => {
    if (!d.fatal || mine !== hls) return;
    if (d.type === 'mediaError' && retries++ < 2) return mine.recoverMediaError();
    if (d.type === 'networkError' && d.response?.code !== 502 && retries++ < 4) return mine.startLoad();
    mine.destroy();
    fetch(`/api/watch/${cam.id}`).then((r) => (r.ok ? null : r.json())).then((e) => fail(e?.error || 'connection too slow')).catch(() => fail('server not reachable'));
  });
  video.addEventListener('playing', () => { state.textContent = 'Live'; state.classList.add('live'); }, { once: true });
  hls.loadSource(`/api/watch/${cam.id}`);
  hls.attachMedia(video);
  box.insertBefore(video, state);
  video.style.background = 'transparent';
}

function mark() {
  const x = S.sel && find(S.sel.kind, S.sel.id);
  map.getSource('selected')?.setData(fc(x && !riding() ? [point(pos(S.sel.kind, x), {})] : []));
  const lines = [];
  const line = (c, color, opacity) => c.length > 1 && lines.push({ type: 'Feature', properties: { color, opacity }, geometry: { type: 'LineString', coordinates: c } });
  if (x && S.sel.kind === 'planes') {
    const p = pos('planes', x);
    line([...(S.trails[x.id] || []), [p.lon, p.lat]], '#7fe3ff', 0.9);
    if (S.extra?.id === x.id && S.extra.from && S.extra.to) line([[S.extra.from.lon, S.extra.from.lat], [S.extra.to.lon, S.extra.to.lat]], '#ffffff', 0.25);
  }
  if (x && S.sel.kind === 'satellites') groundTrack(x).forEach((c) => line(c, '#d9c7ff', 0.7));
  map.getSource('trail')?.setData(fc(lines));
}

// ---------- following and riding
const riding = () => S.follow === 'chase' || S.follow === 'cockpit';
// The ridden aircraft, drawn over the map from behind: [right, forward, up] in half-spans.
const HALF = [[0, 1, 0], [0.09, 0.75, 0], [0.09, 0.25, 0], [1, -0.3, 0.08], [1, -0.42, 0.08], [0.09, -0.15, 0], [0.06, -0.75, 0.04], [0.38, -0.95, 0.06], [0.38, -1.03, 0.06], [0, -0.95, 0.05]];
const BODY = [...HALF, ...HALF.slice(1, -1).reverse().map(([x, y, z]) => [-x, y, z])];
const FIN = [[0, -0.62, 0.05], [0, -0.92, 0.36], [0, -1.04, 0.36], [0, -0.96, 0.05]];
const ROTOR = Array.from({ length: 24 }, (_, i) => [Math.cos((i * Math.PI) / 12) * 0.8, Math.sin((i * Math.PI) / 12) * 0.8, 0.3]);
function drawAircraft(g, heli) {
  // Same eye and target as the camera in frame(): 620 m behind, 170 m above.
  const span = heli ? 45 : 75; const dy = 1120; const dz = -210; const len = Math.hypot(dy, dz);
  const f = [dy / len, dz / len]; const focal = 1.5 * innerHeight;
  const at = ([x, y, z]) => { const a = y * span + 620; const b = z * span - 170; const depth = a * f[0] + b * f[1]; return [innerWidth / 2 + (x * span * focal) / depth, innerHeight / 2 - ((b * f[0] - a * f[1]) * focal) / depth]; };
  const poly = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(p))); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = 'rgba(8,10,13,.8)'; g.lineWidth = 1; g.stroke(); };
  poly(heli ? BODY.map(([x, y, z]) => [x * 0.25, y * 0.9, z]) : BODY, '#eeeae1');
  poly(FIN, LAYERS.planes.color);
  if (heli) poly(ROTOR, 'rgba(255,255,255,.22)');
}

function follow(how) {
  if (how !== 'orbit' && S.follow === how) return stopFollow();
  if (riding()) unride();
  S.follow = how;
  if (how === 'chase' || how === 'cockpit') { map.stop(); map.setCenterClampedToGround(false); map.setLayoutProperty('planes', 'visibility', 'none'); map.setSky(DAY_SKY); }
  mark();
  toast(how === 'orbit' ? 'Orbiting. Drag to stop.' : 'Following. Drag to stop.');
}
function unride() {
  map.setSky(VOID_SKY());
  map.setLayoutProperty('planes', 'visibility', S.on.planes ? 'visible' : 'none');
  map.setCenterClampedToGround(true);
}
function stopFollow() {
  if (!S.follow) return;
  const ride = riding();
  S.follow = null;
  if (ride) {
    unride();
    const x = S.sel && find(S.sel.kind, S.sel.id);
    if (x) { const p = pos('planes', x); map.jumpTo({ center: [p.lon, p.lat], zoom: 10, pitch: 55 }); }
  }
  mark();
}
// WASD and arrows move, Q and E turn, R and F tilt, Z and X zoom. Speed eases in and out.
const held = new Set();
const vel = { x: 0, y: 0, z: 0, b: 0, p: 0 };
function steer(dt) {
  const on = (...k) => (k.some((x) => held.has(x)) ? 1 : 0);
  const fast = (held.has('shift') ? 2.4 : 1) * prefs.speed;
  const want = { x: (on('d', 'arrowright') - on('a', 'arrowleft')) * 820 * fast, y: (on('s', 'arrowdown') - on('w', 'arrowup')) * 820 * fast, z: (on('x', '+', '=') - on('z', '-')) * 1.9 * fast, b: (on('e') - on('q')) * 85 * prefs.speed, p: (on('r') - on('f')) * 55 * prefs.speed };
  let moving = false;
  for (const k in vel) { vel[k] += (want[k] - vel[k]) * (1 - Math.exp(-9 * dt)); if (Math.abs(vel[k]) < 0.01 && !want[k]) vel[k] = 0; else moving = true; }
  if (!moving) return;
  if (want.x || want.y) { stopTour(); if (S.follow) stopFollow(); }
  const mid = [innerWidth / 2 + vel.x * dt, innerHeight / 2 + vel.y * dt];
  map.jumpTo({ ...((vel.x || vel.y) && { center: map.unproject(mid) }), zoom: map.getZoom() + vel.z * dt, bearing: map.getBearing() + vel.b * dt, pitch: Math.max(0, Math.min(85, map.getPitch() + vel.p * dt)) });
}
let lastFrame = 0;
let smooth = null;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (t - lastFrame) / 1000);
  lastFrame = t;
  if (sim?.active) return;
  steer(dt);
  const x = S.follow && S.sel && find(S.sel.kind, S.sel.id);
  if (!x) { smooth = null; if (S.follow) stopFollow(); return; }
  if (S.follow === 'orbit') { map.jumpTo({ bearing: map.getBearing() + dt * 6 }); return; }
  let p = pos(S.sel.kind, x);
  // Ease over the small jump when a new position report arrives.
  if (smooth?.id === x.id) { const k = 1 - Math.exp(-dt * 2.5); p = { ...p, lat: smooth.lat + (p.lat - smooth.lat) * k, lon: smooth.lon + (p.lon - smooth.lon) * k, track: smooth.track + (((p.track - smooth.track + 540) % 360) - 180) * k }; }
  smooth = { id: x.id, lat: p.lat, lon: p.lon, track: p.track };
  if (!riding()) { map.jumpTo({ center: [p.lon, p.lat] }); return; }
  const ground = map.queryTerrainElevation([p.lon, p.lat]) || 0;
  const alt = Math.max(ground + 15, p.alt || 0);
  const chase = S.follow === 'chase';
  const eye = chase ? move(p, -620, p.track) : move(p, 40, p.track);
  const look = move(p, chase ? 500 : 6000, p.track);
  const eyeAlt = Math.max((map.queryTerrainElevation([eye.lon, eye.lat]) || 0) + 30, alt + (chase ? 170 : 8));
  const cam = map.calculateCameraOptionsFromTo([eye.lon, eye.lat], eyeAlt, [look.lon, look.lat], chase ? alt - 40 : alt - 700);
  map.jumpTo({ ...cam, pitch: Math.min(84, cam.pitch) });
}

// ---------- labels over everything in view
const boxes = $('boxes');
function drawBoxes() {
  const show = !sim?.active && (S.follow === 'chase' || ($('tags').checked && !riding()));
  if (boxes.hidden && !show) return;
  boxes.hidden = !show;
  if (!show) return;
  const g = boxes.getContext('2d');
  const dpr = devicePixelRatio;
  if (boxes.width !== innerWidth * dpr || boxes.height !== innerHeight * dpr) { boxes.width = innerWidth * dpr; boxes.height = innerHeight * dpr; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, innerWidth, innerHeight);
  if (S.follow === 'chase' && S.sel) return drawAircraft(g, find(S.sel.kind, S.sel.id)?.heli);
  if (!$('tags').checked || riding()) return;
  g.font = '10px Consolas, monospace';
  let left = 160;
  for (const kind of ['planes', 'cameras', 'satellites', 'quakes', 'incidents', 'rivers', 'air']) {
    if (!S.on[kind]) continue;
    for (const x of visible(kind)) {
      const p = pos(kind, x);
      const at = map.project([p.lon, p.lat]);
      if (at.x < 0 || at.y < 0 || at.x > innerWidth || at.y > innerHeight || !left--) continue;
      g.strokeStyle = g.fillStyle = LAYERS[kind].tint?.(x) || LAYERS[kind].color;
      g.strokeRect(at.x - 11, at.y - 11, 22, 22);
      const label = kind === 'planes' ? `${LAYERS.planes.title(x)} ${num(x.alt || 0)}m` : LAYERS[kind].title(x).slice(0, 26);
      if (left > 110) g.fillText(label, at.x + 14, at.y - 3);
    }
  }
}

// ---------- districts and HUD
let districts = [];
fetch('data/districts.json').then((r) => r.json()).then((d) => {
  // Give each district a stable id so feature-state (hover, pick) works.
  map.getSource('districts')?.setData({ type: 'FeatureCollection', features: d.features.map((f, i) => ({ ...f, id: i })) });
  districts = d.features.map((f, fid) => {
    // Normalise Polygon and MultiPolygon to one shape: an array of polygons.
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    const pts = polys.flat(2);
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const box = [x0, y0, x1, y1];
    return { fid, name: f.properties.name, hq: f.properties.hq, province: f.properties.province, box, polys, lon: (x0 + x1) / 2, lat: (y0 + y1) / 2 };
  });
});
const districtAt = ({ lon, lat }) => districts.find((d) => lon >= d.box[0] && lon <= d.box[2] && lat >= d.box[1] && lat <= d.box[3] && d.polys.some((p) => inRing(lon, lat, p[0])))?.name;
function hud() {
  const c = map.getCenter();
  const h = map.queryTerrainElevation(c);
  $('hud').textContent = [`${c.lat.toFixed(4)}N ${c.lng.toFixed(4)}E`, h != null && `${num(h)} m`, districtAt({ lon: c.lng, lat: c.lat }) || 'Outside Nepal', `${num((map.getBearing() + 360) % 360)}° ${compass((map.getBearing() + 360) % 360)}`, `zoom ${map.getZoom().toFixed(1)}`].filter(Boolean).join('   ');
}

// ---------- search
let hits = []; let active = -1;
function search(q) {
  q = q.trim().toLowerCase();
  const c = q.match(/^(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)$/);
  if (c) hits = [{ text: `${c[1]}, ${c[2]}`, kind: 'Coordinates', go: () => map.flyTo({ center: [+c[2], +c[1]], zoom: 13, pitch: 55 }) }];
  else if (q.length < 2) hits = [];
  else {
    const score = (t) => { const i = t.toLowerCase().indexOf(q); return i < 0 ? 99 : i === 0 || t[i - 1] === ' ' ? 0 : 1; };
    hits = ['spots', 'cameras', 'planes', 'places', 'satellites', 'rivers', 'air'].flatMap((kind) => S.data[kind].map((x) => ({ text: LAYERS[kind].title(x), kind: LAYERS[kind].name, s: Math.min(score(LAYERS[kind].title(x)), score(x.place || x.reg || x.ne || '')), go: () => select(kind, x.id, true) })))
      .concat(districts.map((d) => ({ text: d.name, kind: 'District', s: score(d.name), go: () => focusDistrict(d.name) })))
      .concat(towns.filter((t) => score(t.name) < 99 || t.ne?.includes(q)).slice(0, 40).map((t) => ({ text: t.name, kind: districtAt(t) || 'Town', s: Math.min(1, score(t.name)) + 0.5, go: () => map.flyTo({ center: [t.lon, t.lat], zoom: 14.5, pitch: 55 }) })))
      .filter((h) => h.s < 99).sort((a, b) => a.s - b.s || a.text.length - b.text.length).slice(0, 9);
    if (!hits.length) hits = [{ text: 'Nothing found', kind: '', go() {} }];
  }
  active = hits.length ? 0 : -1;
  drawHits();
}
function drawHits() {
  $('results').hidden = !hits.length;
  $('q').setAttribute('aria-expanded', !!hits.length);
  $('results').replaceChildren(...hits.map((h, i) => {
    const li = el('li');
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', i === active);
    li.append(el('span', '', h.text), el('span', '', h.kind));
    li.onmousedown = (e) => { e.preventDefault(); pick(i); };
    return li;
  }));
}
function pick(i) { const h = hits[i]; if (!h) return; stopTour(); hits = []; drawHits(); $('q').value = ''; $('q').blur(); h.go(); }
let towns = [];
$('q').onfocus = () => getTowns().then((t) => { towns = t; });
$('q').oninput = () => search($('q').value);
$('q').onblur = () => { hits = []; drawHits(); };
$('q').onkeydown = (e) => {
  if (e.key === 'Enter') pick(active);
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; drawHits(); } else if (e.key === 'Escape') $('q').blur();
};

// ---------- replay
let replay = null;
function setDay(d) {
  S.day = d;
  $('day').value = d;
  $('day-text').textContent = d === 14 ? 'All days' : day(Date.now() - (14 - d) * 864e5);
  draw('incidents'); draw('quakes'); drawPanel();
}
function stopReplay() { clearInterval(replay); replay = null; $('play').setAttribute('aria-pressed', false); }
$('day').oninput = () => { stopReplay(); setDay(+$('day').value); };
$('play').onclick = () => {
  if (replay) return stopReplay();
  setDay(0);
  $('play').setAttribute('aria-pressed', true);
  replay = setInterval(() => { if (S.day >= 13) { stopReplay(); setDay(14); } else setDay(S.day + 1); }, 900);
};

// ---------- tour
const STOPS = [['Everest', [86.88, 27.95], 11.6, 72, 20], ['Lukla', [86.73, 27.688], 14, 65, 50], ['Kathmandu', [85.314, 27.705], 15.2, 62, -20], ['Annapurna and Machapuchare', [83.9, 28.51], 11.6, 72, -10], ['Pokhara and Phewa Lake', [83.95, 28.215], 13, 62, -5], ['Upper Mustang', [83.95, 29.15], 10.6, 66, 30], ['Rara Lake', [82.09, 29.53], 12.4, 62, 0]];
function stopTour() { clearTimeout(S.tour); S.tour = null; $('tour').setAttribute('aria-pressed', false); }
function tour(i = 0) {
  const [name, center, zoom, pitch, bearing] = STOPS[i];
  toast(name);
  map.flyTo({ center, zoom, pitch, bearing, duration: 7000 });
  S.tour = setTimeout(() => (i + 1 < STOPS.length ? tour(i + 1) : stopTour()), 11000);
  $('tour').setAttribute('aria-pressed', true);
}

// ---------- measure
let measuring = false;
let measurePts = [];
let roadReq = 0;
function setMeasure(on) {
  measuring = on;
  $('measure').setAttribute('aria-pressed', on);
  map.getCanvas().style.cursor = on ? 'crosshair' : '';
  if (!on) { measurePts = []; map.getSource('measure')?.setData(fc([])); $('measure-tip').hidden = true; }
  else { $('measure-tip').hidden = false; $('measure-tip').innerHTML = 'Click points on the map. Double-click to finish.'; }
}
function straightKm(pts) { let d = 0; for (let i = 1; i < pts.length; i++) d += km({ lon: pts[i - 1][0], lat: pts[i - 1][1] }, { lon: pts[i][0], lat: pts[i][1] }); return d; }
function drawMeasure(road) {
  const feats = measurePts.map((p, i) => point({ lon: p[0], lat: p[1] }, { n: i }));
  if (measurePts.length > 1) feats.push({ type: 'Feature', properties: { road: false }, geometry: { type: 'LineString', coordinates: measurePts } });
  if (road) feats.push({ type: 'Feature', properties: { road: true }, geometry: { type: 'LineString', coordinates: road } });
  map.getSource('measure').setData(fc(feats));
}
async function addMeasurePoint(lng, lat) {
  measurePts.push([lng, lat]);
  drawMeasure();
  const straight = straightKm(measurePts);
  const tip = $('measure-tip');
  tip.innerHTML = `Straight line <b>${straight.toFixed(1)} km</b>`;
  if (measurePts.length < 2) { tip.innerHTML = 'Click the next point'; return; }
  const my = ++roadReq;
  tip.innerHTML += ' &middot; <span class="road">road ...</span>';
  try {
    const q = measurePts.map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join(';');
    const d = await (await fetch(`/api/route?pts=${q}`)).json();
    if (my !== roadReq) return;
    if (d.error) throw new Error(d.error);
    drawMeasure(d.line);
    const mins = Math.round(d.duration / 60);
    tip.innerHTML = `Straight <b>${straight.toFixed(1)} km</b> &middot; <span class="road">by road ${(d.distance / 1000).toFixed(1)} km, ${mins < 60 ? mins + ' min' : Math.floor(mins / 60) + ' h ' + (mins % 60) + ' min'}</span>`;
  } catch (e) {
    if (my === roadReq) tip.innerHTML = `Straight line <b>${straight.toFixed(1)} km</b> &middot; <span class="road">no road route</span>`;
  }
}

// ---------- controls
let toastTimer;
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500); }
function setMode(m) { if (m !== 'normal') setTimeout(hud); S.mode = m; document.body.dataset.mode = m; for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.mode === m); saveHash(); }

// ---------- map types
const LIGHT = { bg: '#f1eee7', wood: '#c8dfbb', grass: '#dcead0', ice: '#ffffff', sand: '#efe6cf', farm: '#ebe9d6', park: '#a9d39a', urban: '#e5e1d8', water: '#9ccfe6', stream: '#8ec4de', case: '#cfc7b8', low: '#ffffff', mid: '#fff3c9', big: '#fbc766', shadow: '#6e7468', high: '#ffffff', label: '#33373d', halo: 'rgba(255,255,255,.92)' };
const NIGHT = { bg: '#1b1f25', wood: '#1d2924', grass: '#1f2a26', ice: '#39424d', sand: '#25262a', farm: '#1e2328', park: '#23382b', urban: '#23272e', water: '#16364d', stream: '#23506e', case: '#14171b', low: '#363c45', mid: '#4c545f', big: '#7c6a45', shadow: '#050607', high: '#4a5058', label: '#e8e6df', halo: 'rgba(8,10,13,.88)' };
const TYPES = {
  map: { name: 'Map', look: LIGHT, land: true, roads: true, relief: 0.12, swatch: 'linear-gradient(125deg,#c8dfbb 0 34%,#fbc766 34% 40%,#f1eee7 40% 68%,#9ccfe6 68%)' },
  sat: { name: 'Satellite', image: 'sat', tile: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/8/107/188' },
  hybrid: { name: 'Hybrid', image: 'sat', roads: true, tile: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/13/3447/6037' },
  terrain: { name: 'Terrain', look: LIGHT, land: true, roads: true, relief: 0.62, swatch: 'linear-gradient(150deg,#8fa886 0 18%,#dfe9d6 18% 36%,#9db08f 36% 52%,#fff 52% 66%,#b4c3a6 66%)' },
  dark: { name: 'Dark', look: NIGHT, land: true, roads: true, relief: 0.5, swatch: 'linear-gradient(125deg,#1d2924 0 36%,#7c6a45 36% 40%,#1b1f25 40% 70%,#16364d 70%)' },
  districts: { name: 'Districts', image: 'sat', faded: true, districts: true, swatch: 'conic-gradient(from 40deg,#5a4a2c 0 22%,#38485a 0 47%,#4a5a3c 0 72%,#5a3c48 0)' },
};
function drawTypes() {
  $('base').replaceChildren(...Object.entries(TYPES).map(([id, t]) => {
    const b = btn('', () => setBase(id));
    const i = el('i');
    i.style.backgroundImage = t.tile ? `url(${t.tile})` : t.swatch;
    b.append(i, t.name);
    b.setAttribute('aria-pressed', S.base === id);
    return b;
  }));
}
function setBase(id) {
  if (!TYPES[id]) id = 'sat';
  const t = TYPES[id];
  S.base = id;
  const show = (on, ...ids) => ids.forEach((l) => map.getLayer(l) && map.setLayoutProperty(l, 'visibility', vis(on)));
  const paint = (l, k, v) => map.setPaintProperty(l, k, v);
  show(t.image === 'sat', 'sat', 'sat19');
  paint('sat', 'raster-saturation', t.faded ? -0.7 : 0); paint('sat', 'raster-brightness-max', t.faded ? 0.62 : 1);
  show(!!t.land, 'land', 'parks', 'urban', 'water', 'streams'); show(!!t.relief, 'hills');
  show(!!t.roads, 'road-case', 'roads'); show(!!t.roads && prefs.names, 'road-names', 'poi');
  show(!!t.districts, 'district-fill', 'district-label'); show(prefs.names && !t.districts, 'towns');
  const p = t.look || { ...NIGHT, case: 'rgba(20,18,14,.55)', low: 'rgba(255,255,255,.62)', mid: 'rgba(255,240,200,.85)', big: '#ffcf70' };
  if (t.look) {
    paint('bg', 'background-color', p.bg);
    paint('land', 'fill-color', ['match', ['get', 'class'], 'wood', p.wood, 'grass', p.grass, 'ice', p.ice, ['sand', 'rock'], p.sand, 'farmland', p.farm, p.grass]);
    paint('parks', 'fill-color', p.park); paint('urban', 'fill-color', p.urban); paint('water', 'fill-color', p.water); paint('streams', 'line-color', p.stream);
    paint('hills', 'hillshade-shadow-color', p.shadow); paint('hills', 'hillshade-highlight-color', p.high); paint('hills', 'hillshade-accent-color', p.shadow); paint('hills', 'hillshade-exaggeration', t.relief);
  } else paint('bg', 'background-color', VOID);
  paint('road-case', 'line-color', p.case);
  paint('roads', 'line-color', ['match', ['get', 'class'], ['motorway', 'trunk'], p.big, ['primary', 'secondary'], p.mid, p.low]);
  const light = t.look === LIGHT;
  const ink = light ? { c: LIGHT.label, h: LIGHT.halo } : { c: '#f6f3ec', h: 'rgba(8,10,13,.85)' };
  for (const l of ['towns', 'road-names', 'poi', ...Object.keys(LAYERS).filter((k) => LAYERS[k].icon)]) if (map.getLayer(l)) { paint(l, 'text-color', ink.c); paint(l, 'text-halo-color', ink.h); }
  paint('border', 'line-color', light ? '#4a3b22' : '#fff6e6');
  paint('district-lines', 'line-color', light ? '#5b5140' : '#fff');
  paint('buildings', 'fill-extrusion-color', t.look === NIGHT ? '#3a4049' : light ? '#ddd6c8' : '#c9c3b6');
  drawTypes(); saveHash();
}
function setTerrain() { map.setTerrain(prefs.terrain ? { source: 'dem', exaggeration: 1 } : null); }
// ---------- themes
function applyTheme() {
  const t = theme(); const root = document.documentElement; VOID = t.void;
  const set = { solid: t.solid, ink: t.ink, text: t.text, muted: t.muted, accent: t.accent, void: t.void, 'on-accent': bright(t.accent) > 140 ? '#17130b' : '#ffffff', line: t.light ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.09)', hover: t.light ? 'rgba(0,0,0,.055)' : 'rgba(255,255,255,.07)', bad: t.light ? '#b3261e' : '#ff8a75' };
  for (const k in set) root.style.setProperty(`--${k}`, set[k]);
  root.style.colorScheme = t.light ? 'light' : 'dark'; root.classList.toggle('light', !!t.light);
  if (!map.getLayer('outside')) return;
  map.setPaintProperty('outside', 'fill-color', VOID); map.setPaintProperty('border-glow', 'line-color', t.accent); map.setSky(VOID_SKY());
  for (const [l, k] of [['selected', 'circle-stroke-color'], ['camera-groups', 'circle-color'], ['measure-dot', 'circle-stroke-color']]) if (map.getLayer(l)) map.setPaintProperty(l, k, t.accent);
  if (S.base && !TYPES[S.base]?.look) map.setPaintProperty('bg', 'background-color', VOID);
}
const flat = () => map.getPitch() < 5;
let pickedDistrict = null;
function focusDistrict(name) {
  const d = districts.find((x) => x.name === name);
  if (!d) return;
  if (pickedDistrict != null) map.setFeatureState({ source: 'districts', id: pickedDistrict }, { pick: false });
  pickedDistrict = d.fid;
  map.setFeatureState({ source: 'districts', id: d.fid }, { pick: true });
    map.fitBounds([[d.box[0], d.box[1]], [d.box[2], d.box[3]]], { padding: innerWidth > 800 ? { left: 320, right: 380, top: 60, bottom: 110 } : 50, pitch: 0, duration: 1400 });
  const inside = (kind) => S.data[kind].filter((x) => x.lon >= d.box[0] && x.lon <= d.box[2] && x.lat >= d.box[1] && x.lat <= d.box[3] && d.polys.some((p) => inRing(x.lon, x.lat, p[0]))).length;
  const f = FACTS[name] || {};
  const dl = el('dl');
  const add = (k, v) => v && dl.append(el('dt', '', k), el('dd', '', String(v)));
  add('Headquarters', d.hq); add('Province', PROVINCES[d.province] || d.province);
  add('Area', f.area && `${num(f.area)} km²`); add('People (census)', f.people && num(f.people)); add('Density', f.area && f.people && `${num(f.people / f.area)} per km²`);
  add('Live cameras', inside('cameras')); add('Incidents, 14 days', inside('incidents') || 'None'); add('River stations', inside('rivers')); add('Air stations', inside('air'));
  const spots = SPOTS.filter((x) => x.district === name).sort((a, b) => b.rank - a.rank);
  const box = el('div', 'near list');
  box.append(el('h2', '', `Places to see (${spots.length})`), ...spots.map((x) => line(x.name, KINDS[x.cat], () => select('spots', x.id, true))));
  const acts = el('div', 'acts');
  acts.append(btn('Fly over it', () => startSim('heli', [d.lon, d.lat, 0]), 'main'), btn('Show districts', () => setBase('districts')));
  S.sel = null; mark();
  panel('District', name, about(f.wiki || `${name} District`), weather(d), dl, acts, box);
}
const line = (a, b, go) => { const x = btn('', go); x.append(el('span', '', a), el('small', '', b || '')); return x; };

// A side panel with any content. Shares its place with the details card.
function panel(kind, title, ...nodes) {
  closeCard();
  $('wall').hidden = true;
  if (innerWidth <= 800) openLayers(false);
  const head = el('header'); const names = el('div');
  names.append(...(kind ? [el('span', 'kind', kind)] : []), el('h3', '', title));
  const close = btn('', clear, 'icon'); close.setAttribute('aria-label', 'Close'); close.innerHTML = X;
  head.append(names, close);
  $('card').replaceChildren(head, ...nodes.filter(Boolean));
  $('card').hidden = false; $('card').scrollTop = 0;
}
const X = '<svg><use href="#i-x"/></svg>';

// Photo and text from Wikipedia, fetched only when a place is opened.
function about(title, fallback) {
  const box = el('div'); if (fallback) box.append(el('p', '', fallback));
  if (!title) return box;
  fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`).then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d || d.type === 'disambiguation') return;
    const out = [];
    if (d.thumbnail) { const s = el('div', 'screen'); s.append(Object.assign(el('img'), { src: d.thumbnail.source.replace(/\/\d+px-/, '/640px-'), alt: d.title, onerror() { this.src = d.thumbnail.source; this.onerror = null; } })); out.push(s); }
    out.push(el('p', '', d.extract || fallback || ''), el('p', 'note', `Text${d.thumbnail ? ' and photo' : ''}: Wikipedia, CC BY-SA`));
    box.replaceChildren(...out);
  }).catch(() => {});
  return box;
}
const SKY = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Freezing fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm, hail', 99: 'Thunderstorm, hail' };
function weather(p) {
  const box = el('p', 'note', 'Loading weather');
  fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(3)}&longitude=${p.lon.toFixed(3)}&current=temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=Asia%2FKathmandu&forecast_days=1`)
    .then((r) => r.json()).then((d) => { const c = d.current; const y = d.daily; box.className = ''; box.replaceChildren(el('b', '', `${Math.round(c.temperature_2m)}°C, ${SKY[c.weather_code] || 'Mixed'}`), el('span', 'note', `  ${Math.round(y.temperature_2m_min[0])}° to ${Math.round(y.temperature_2m_max[0])}°, wind ${Math.round(c.wind_speed_10m)} km/h, sun ${y.sunrise[0].slice(11)} to ${y.sunset[0].slice(11)}`)); })
    .catch(() => { box.textContent = 'Weather is not available right now'; });
  return box;
}
// Fit the whole country into the space the panels leave free.
function goHome(duration) {
  const wide = innerWidth > 800;
  const cam = map.cameraForBounds(BOX, { padding: wide ? { left: document.body.classList.contains('panel-open') ? 320 : 40, right: 40, top: 50, bottom: 110 } : { left: 12, right: 12, top: 70, bottom: 150 }, bearing: 0 });
  map.easeTo({ ...cam, pitch: 0, bearing: 0, duration });
}
function wall() {
  const w = $('wall');
  if (!w.hidden) { w.hidden = true; return; }
  if (innerWidth <= 800) openLayers(false);
  const head = el('header');
  head.append(el('h2', '', 'All cameras'), btn('Close', wall));
  const ul = el('ul');
  ul.append(...[...S.data.cameras].sort((a, b) => b.live - a.live).map((c) => {
    const li = el('li'); const b = btn('', () => select('cameras', c.id, true)); const s = el('div', 'screen');
    s.append(Object.assign(el('img'), { src: `/api/still/${c.id}?t=${Math.floor(Date.now() / 6e4)}`, alt: '', loading: 'lazy' }), el('span', `state mono ${c.live && !snapshotMode ? 'live' : ''}`, c.live ? (snapshotMode ? 'Snapshot' : 'Live') : 'Offline'));
    b.append(s, el('b', '', c.name), el('small', '', c.place)); li.append(b); return li;
  }));
  w.replaceChildren(head, ul);
  w.hidden = false;
}
let hashTimer;
function saveHash() {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => {
    if (riding() || sim?.active) return;
    const c = map.getCenter();
    const h = new URLSearchParams({ v: [c.lat.toFixed(5), c.lng.toFixed(5), map.getZoom().toFixed(2), Math.round(map.getPitch()), Math.round(map.getBearing())].join(), m: S.mode, b: S.base, l: Object.keys(S.on).filter((k) => S.on[k]).join('.') });
    if (S.sel) h.set('s', `${S.sel.kind}:${S.sel.id}`);
    history.replaceState(null, '', `#${h}`);
  }, 250);
}
$('modes').onclick = (e) => e.target.dataset.mode && setMode(e.target.dataset.mode);
$('tags').onchange = () => map.triggerRepaint();
const switches = { terrain: setTerrain, buildings: () => map.setLayoutProperty('buildings', 'visibility', vis(prefs.buildings)), names: () => setBase(S.base) };
for (const id in switches) { $(id).checked = prefs[id]; $(id).onchange = (e) => { prefs[id] = e.target.checked; keep(); switches[id](); }; }
$('measure').onclick = () => setMeasure(!measuring);
$('wall-open').onclick = wall;
$('tour').onclick = () => { if (S.tour) return stopTour(); clear(); tour(); };
$('tilt').onclick = () => map.easeTo({ pitch: flat() ? 60 : 0, bearing: flat() ? map.getBearing() : 0, duration: 700 });
$('home').onclick = () => { stopTour(); clear(); goHome(1600); };
$('share').onclick = async () => { saveHash(); await new Promise((r) => setTimeout(r, 300)); navigator.clipboard.writeText(location.href).then(() => toast('Link to this view copied'), () => toast('Copy the address from the address bar')); };
function openLayers(on) { document.body.classList.toggle('panel-open', on); $('menu').setAttribute('aria-expanded', on); }
$('menu').onclick = () => { const on = !document.body.classList.contains('panel-open'); if (on && innerWidth <= 800) clear(); openLayers(on); };
openLayers(innerWidth > 800);

// ---------- explore
let filter = { cat: '', district: '' };
$('explore').onclick = () => {
  const list = el('div', 'near list'); const chips = el('div', 'chips');
  const choose = el('select', 'field'); choose.setAttribute('aria-label', 'District');
  choose.append(new Option('All 77 districts', ''), ...districts.map((d) => d.name).sort().map((n) => new Option(n, n))); choose.value = filter.district;
  const render = () => {
    const found = SPOTS.filter((x) => (!filter.cat || x.cat === filter.cat) && (!filter.district || x.district === filter.district)).sort((a, b) => b.rank - a.rank);
    chips.replaceChildren(...['', ...Object.keys(KINDS).filter((k) => SPOTS.some((x) => x.cat === k && (!filter.district || x.district === filter.district)))].map((k) => { const b = btn(k ? KINDS[k] : 'All', () => { filter.cat = k; render(); }); b.setAttribute('aria-pressed', filter.cat === k); return b; }));
    list.replaceChildren(el('h2', '', `${found.length} places`), ...(filter.district ? [line(`About ${filter.district}`, 'District', () => focusDistrict(filter.district))] : []), ...found.slice(0, 250).map((x) => line(x.name, filter.district ? KINDS[x.cat] : x.district, () => select('spots', x.id, true))));
  };
  choose.onchange = () => { filter = { cat: '', district: choose.value }; render(); };
  S.sel = null; mark(); render();
  panel('', 'Explore Nepal', choose, chips, list);
  if (!S.on.spots) toggle('spots', true);
};

// ---------- radio
let radioList = null; let tuned = null;
const player = new Audio(); player.volume = Number(localStorage.getItem('nepal-live-volume') ?? 0.8); $('volume').value = player.volume;
let radioHls = null;
$('volume').oninput = (e) => { player.volume = +e.target.value; try { localStorage.setItem('nepal-live-volume', e.target.value); } catch { /* private window */ } };
function tune(st) {
  radioHls?.destroy(); radioHls = null; player.pause();
  tuned = st; $('player').hidden = !st; document.querySelectorAll('[data-station]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.station === st?.id));
  if (!st) { player.removeAttribute('src'); player.load(); return; }
  $('player-name').textContent = `Tuning ${st.name}`;
  const failed = () => { if (tuned === st) { $('player-name').textContent = `${st.name} is not answering`; } };
  player.onplaying = () => { if (tuned === st) $('player-name').textContent = st.name; };
  player.onerror = failed;
  if (st.hls || /\.m3u8/.test(st.url)) import('./vendor/hls.min.mjs').then(({ default: Hls }) => { if (tuned !== st) return; radioHls = new Hls(); radioHls.on(Hls.Events.ERROR, (_, d) => d.fatal && failed()); radioHls.loadSource(st.url); radioHls.attachMedia(player); player.play().catch(() => {}); });
  else { player.src = st.url; player.play().catch((e) => e.name !== 'AbortError' && failed()); }
}
$('player-stop').onclick = () => tune(null);
$('radio').onclick = async () => {
  const list = el('div', 'list'); const q = Object.assign(el('input', 'field'), { type: 'search', placeholder: 'Find a station' }); q.setAttribute('aria-label', 'Find a station');
  S.sel = null; mark(); panel('', 'Nepali radio', q, list); list.append(el('p', 'note', 'Loading stations'));
  try {
    if (!radioList) { const r = await fetch('/api/radio'); const d = await r.json(); if (!r.ok) throw new Error(d.error); radioList = d.items; }
    // A secure page may not play insecure streams.
    const ok = radioList.filter((x) => location.protocol === 'http:' || x.url.startsWith('https:'));
    const render = () => { const f = ok.filter((x) => `${x.name} ${x.place}`.toLowerCase().includes(q.value.trim().toLowerCase())); list.replaceChildren(el('h2', '', `${f.length} stations`), ...f.map((x) => { const b = line(x.name, x.place, () => tune(tuned?.id === x.id ? null : x)); b.dataset.station = x.id; b.setAttribute('aria-pressed', tuned?.id === x.id); return b; })); };
    q.oninput = render; render();
  } catch (e) { list.replaceChildren(el('p', 'note', `Radio list is not available: ${e.message}`)); }
};

// ---------- fly and ride
async function getSim() {
  if (sim) return sim;
  const { createSim, VEHICLES, STARTS } = await import('./sim.js');
  let hash0 = 0;
  sim = createSim({ map, canvas: $('scene'), inNepal, toast, walls: OVERTURE && walls, soundOn: () => prefs.sound, place: (p) => districtAt(p) || '',
    hud: (v) => {
      $('g-speed').textContent = num(Math.abs(v.speed) * 3.6); $('g-height').textContent = num(v.height); $('g-alt').textContent = num(v.alt);
      $('g-height-box').hidden = !v.spec.air; $('g-place').textContent = v.place; $('g-power').firstElementChild.style.transform = `scaleX(${v.power})`;
      $('g-dir').textContent = v.next ? `Next ring ${(v.next.dist / 1000).toFixed(1)} km, ${compass((v.next.dir + 360) % 360)}` : `${num(v.heading)}° ${compass(v.heading)}`;
    },
    onExit: () => {
      document.body.classList.remove('game'); for (const id of ['cockpit', 'cockpit-top', 'pads']) $(id).hidden = true;
      map.setSky(VOID_SKY()); for (const l of ['kerb', 'asphalt', 'asphalt-line', 'roofs']) map.setLayoutProperty(l, 'visibility', 'none'); map.setPaintProperty('buildings', 'fill-extrusion-pattern', undefined);
      for (const k in LAYERS) toggle(k, S.on[k]); setBase(S.base); map.setPaintProperty('buildings', 'fill-extrusion-opacity', 0.9); map.setPixelRatio(ratio()); document.activeElement?.blur(); clearTimeout(hash0);
    } });
  sim.VEHICLES = VEHICLES; sim.STARTS = STARTS;
  return sim;
}
async function startSim(kind, at, course) {
  const g = await getSim(); const air = g.VEHICLES[kind].air;
  stopTour(); if (measuring) setMeasure(false); clear(); held.clear(); $('wall').hidden = true;
  document.body.classList.add('game'); for (const id of ['cockpit', 'cockpit-top', 'pads']) $(id).hidden = false;
  if (!prefs.terrain) { prefs.terrain = true; $('terrain').checked = true; setTerrain(); }
  map.setSky(DAY_SKY); map.setPaintProperty('buildings', 'fill-extrusion-opacity', 1);
  const close = g.VEHICLES[kind].close;
  if (close) map.setPaintProperty('buildings', 'fill-extrusion-pattern', WALLS); else map.setPaintProperty('buildings', 'fill-extrusion-color', PAINTS);
  if (close) { for (const l of ['kerb', 'asphalt', 'asphalt-line', 'roofs']) map.setLayoutProperty(l, 'visibility', 'visible'); for (const l of ['road-case', 'roads', 'road-names', 'towns', 'poi']) map.setLayoutProperty(l, 'visibility', 'none'); }
  for (const k in LAYERS) for (const id of [k, ...(EXTRA[k] || [])]) if (map.getLayer(id) && (k !== 'spots' || close)) map.setLayoutProperty(id, 'visibility', 'none');
  $('cockpit-keys').replaceChildren(...g.keys(kind).concat([['C', 'camera'], ['P', 'pause']]).flatMap(([k, t]) => [el('b', '', k), ` ${t}`]));
  const [, up, low] = $('buttons').children; up.hidden = !air; const hovers = g.VEHICLES[kind].hover; up.textContent = hovers ? 'Climb' : 'Power +'; low.textContent = !air ? 'Brake' : hovers ? 'Descend' : 'Power -';
  document.activeElement?.blur();
  g.start(kind, at, course);
}
// About five thousand towns and villages, loaded the first time they are needed.
let townList;
const getTowns = () => (townList ||= fetch('data/towns.json').then((r) => r.json()).then((d) => d.map(([name, lat, lon, ne]) => ({ name, lat, lon, ne }))).catch(() => { townList = null; return []; }));
async function chooser(air) {
  const g = await getSim(); const kinds = Object.entries(g.VEHICLES).filter(([, v]) => !!v.air === air); let kind = kinds[0][0];
  const pick = el('div', 'pick'); const places = el('div', 'list');
  const drawKinds = () => pick.replaceChildren(...kinds.map(([id, v]) => { const b = btn('', () => { kind = id; drawKinds(); }); b.append(el('b', '', v.name), el('span', '', v.text)); b.setAttribute('aria-pressed', kind === id); return b; }));
  drawKinds();
  const c = map.getCenter(); const here = { lon: c.lng, lat: c.lat };
  places.append(el('h2', '', 'Start from'), ...(inNepal(here) ? [line('Where the map is now', districtAt(here), () => startSim(kind, [c.lng, c.lat, map.getBearing()]))] : []), ...g.STARTS[air ? 'air' : 'road'].map(([n, ...at]) => line(n, '', () => startSim(kind, at))));
  const best = localStorage.getItem('nepal-live-everest');
  const race = air && line('Everest run: 7 rings from Lukla to the summit', best ? `Best ${(+best).toFixed(0)} s` : 'Race', () => startSim(kind, null, true));
  if (race) { const h = el('h2', '', 'Challenge'); places.append(h, race); }
  const find = Object.assign(el('input', 'field'), { type: 'search', placeholder: 'Your town or village' }); find.setAttribute('aria-label', 'Your town or village');
  const found = el('div', 'list'); let ask = 0;
  find.oninput = async () => {
    const q = find.value.trim().toLowerCase(); const mine = ++ask;
    if (q.length < 2) return found.replaceChildren();
    const towns = await getTowns(); if (mine !== ask) return;
    const rank = (x) => (x.name.toLowerCase() === q ? 0 : x.name.toLowerCase().startsWith(q) ? 1 : 2);
    const hits = [...towns, ...S.data.places, ...SPOTS].filter((x) => x.name.toLowerCase().includes(q) || x.ne?.includes(q)).sort((a, b) => rank(a) - rank(b));
    const list = []; for (const x of hits) { if (!list.some((o) => o.name === x.name && km(o, x) < 12)) list.push(x); if (list.length === 9) break; }
    found.replaceChildren(...(list.length ? list.map((x) => line(x.name, x.district || districtAt(x), () => startSim(kind, [x.lon, x.lat, 0]))) : [el('p', 'note', 'Not in the list. Move the map to your town and start from there.')]));
  };
  const me = btn('Start where I am', () => navigator.geolocation?.getCurrentPosition(({ coords: c }) => { const p = { lon: c.longitude, lat: c.latitude }; if (inNepal(p)) startSim(kind, [p.lon, p.lat, 0]); else toast('You seem to be outside Nepal. Search for a town instead.'); }, () => toast('Your location is not available. Search for a town instead.')));
  me.style.border = '1px solid var(--line)';
  S.sel = null; mark(); panel('', air ? 'Fly over Nepal' : 'Ride through Nepal', pick, el('h2', '', 'Your town'), find, found, me, places);
}
$('fly').onclick = () => chooser(true);
$('ride').onclick = () => chooser(false);
$('cockpit-exit').onclick = () => sim?.stop();
$('cockpit-cam').onclick = () => { sim?.camera(); $('cockpit-cam').blur(); };
const stick = $('stick');
stick.onpointerdown = (e) => { stick.setPointerCapture(e.pointerId); stick.onpointermove(e); };
stick.onpointermove = (e) => { if (!stick.hasPointerCapture(e.pointerId) || !sim) return; const b = stick.getBoundingClientRect(); let x = (e.clientX - b.left - 64) / 46; let y = (e.clientY - b.top - 64) / 46; const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l; sim.touch.x = x; sim.touch.y = y; stick.firstElementChild.style.transform = `translate(${x * 40}px, ${y * 40}px)`; };
stick.onpointerup = stick.onpointercancel = () => { if (sim) sim.touch.x = sim.touch.y = 0; stick.firstElementChild.style.transform = ''; };
for (const b of $('buttons').children) { b.onpointerdown = () => { if (sim) sim.touch[b.dataset.t] = true; }; b.onpointerup = b.onpointercancel = b.onpointerleave = () => { if (sim) sim.touch[b.dataset.t] = false; }; }

// ---------- settings
function settings() {
  const themes = el('div', 'themes');
  const drawThemes = () => themes.replaceChildren(...Object.entries(THEMES).map(([n, t]) => { const b = btn('', () => { prefs.theme = n; prefs.accent = ''; keep(); applyTheme(); drawThemes(); color.value = theme().accent; }); const i = el('i'); i.style.background = t.solid; i.style.setProperty('--dot', t.accent); b.append(i, n); b.setAttribute('aria-pressed', prefs.theme === n); return b; }));
  const row = (label, input) => { const l = el('label', 'row'); l.append(el('span', '', label), input); return l; };
  const color = Object.assign(el('input'), { type: 'color', value: theme().accent, oninput() { prefs.accent = this.value; keep(); applyTheme(); } });
  const speed = Object.assign(el('input'), { type: 'range', min: 0.4, max: 2.5, step: 0.1, value: prefs.speed, oninput() { prefs.speed = +this.value; keep(); map.scrollZoom.setWheelZoomRate(prefs.speed / 260); } });
  const quality = el('select'); quality.append(new Option('Fast', 'fast'), new Option('Balanced', 'balanced'), new Option('Sharp', 'sharp')); quality.value = prefs.quality; quality.onchange = () => { prefs.quality = quality.value; keep(); map.setPixelRatio(ratio()); };
  const sound = Object.assign(el('input'), { type: 'checkbox', checked: prefs.sound, onchange() { prefs.sound = this.checked; keep(); } }); sound.setAttribute('role', 'switch');
  const keys = el('dl', 'keys');
  for (const [k, t] of [['W A S D', 'Move'], ['Q  E', 'Turn'], ['R  F', 'Tilt'], ['Z  X', 'Zoom out, in'], ['Shift', 'Faster'], ['Right or middle drag', 'Turn and tilt'], ['T', '2D or 3D'], ['0', 'All of Nepal'], ['1 to 5', 'Camera effects'], ['M', 'Measure'], ['/', 'Search'], ['Esc', 'Close']]) keys.append(el('dt', '', k), el('dd', '', t));
  drawThemes(); S.sel = null; mark();
  panel('', 'Settings', el('h2', '', 'Colours'), themes, row('Accent colour', color), el('h2', '', 'Controls'), row('Movement speed', speed), row('Picture quality', quality), row('Engine sounds', sound),
    el('h2', '', 'Keyboard and mouse'), keys);
}
$('settings').onclick = settings;

addEventListener('keydown', (e) => {
  if (e.target.matches?.('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey || sim?.active) return;
  const k = e.key.toLowerCase();
  if ('wasdqerfzx+-='.includes(k) || k.startsWith('arrow') || k === 'shift') { held.add(k); if (k.startsWith('arrow')) e.preventDefault(); return; }
  if (k === 'escape') { if (measuring) setMeasure(false); else if (!$('wall').hidden) wall(); else if (S.tour) stopTour(); else if (S.follow) stopFollow(); else clear(); }
  else if (k === '/') { e.preventDefault(); $('q').focus(); }
  else if (k === 'm') $('measure').click();
  else if (k === 't') $('tilt').click();
  else if (k === '0') $('home').click();
  else if ($('modes').children[k - 1]) setMode($('modes').children[k - 1].dataset.mode);
});
addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
addEventListener('blur', () => held.clear());

map.on('dblclick', (e) => { if (measuring) { e.preventDefault(); setMeasure(false); } });
map.on('click', (e) => {
  if (measuring) { addMeasurePoint(e.lngLat.lng, e.lngLat.lat); return; }
  const ids = Object.keys(LAYERS).concat('camera-groups').filter((id) => map.getLayer(id));
  const around = [[e.point.x - 7, e.point.y - 7], [e.point.x + 7, e.point.y + 7]];
  const order = ['planes', 'cameras', 'camera-groups', 'satellites', 'quakes', 'incidents', 'air', 'rivers', 'spots', 'places'];
  if (e.originalEvent._district) return;
  const f = map.queryRenderedFeatures(around, { layers: ids }).sort((a, b) => order.indexOf(a.layer.id) - order.indexOf(b.layer.id))[0];
  if (!f) return;
  if (f.layer.id === 'camera-groups') {
    map.getSource('cameras').getClusterExpansionZoom(f.properties.cluster_id).then((z) => map.easeTo({ center: f.geometry.coordinates, zoom: z + 0.3 }));
  } else select(f.source, f.properties.id);
});
let hoverDistrict = null;
map.on('mousemove', 'district-fill', (e) => { if (hoverDistrict != null) map.setFeatureState({ source: 'districts', id: hoverDistrict }, { hover: false }); hoverDistrict = e.features[0].id; map.setFeatureState({ source: 'districts', id: hoverDistrict }, { hover: true }); });
map.on('mouseleave', 'district-fill', () => { if (hoverDistrict != null) map.setFeatureState({ source: 'districts', id: hoverDistrict }, { hover: false }); hoverDistrict = null; });
map.on('click', 'district-fill', (e) => { if (!measuring && !map.queryRenderedFeatures(e.point, { layers: Object.keys(LAYERS).filter((id) => map.getLayer(id) && S.on[id]) }).length) { e.originalEvent._district = true; focusDistrict(e.features[0].properties.name); } });
let hoverAt = null; let hoverT = 0;
map.on('mousemove', (e) => {
  hoverAt = e.point;
  if (measuring || map.isMoving() || performance.now() - hoverT < 70) return;
  hoverT = performance.now();
  const over = map.queryRenderedFeatures(hoverAt, { layers: Object.keys(LAYERS).filter((id) => S.on[id]).concat('camera-groups', ...(S.base === 'districts' ? ['district-fill'] : [])).filter((id) => map.getLayer(id)) }).length;
  map.getCanvas().style.cursor = over ? 'pointer' : '';
});
// Middle mouse button turns and tilts, like Google Earth.
map.getCanvasContainer().addEventListener('mousedown', (e) => {
  if (e.button !== 1 || sim?.active) return;
  e.preventDefault(); stopTour(); stopFollow();
  let [px, py] = [e.clientX, e.clientY];
  const go = (m) => { map.jumpTo({ bearing: map.getBearing() + (m.clientX - px) * 0.32, pitch: Math.max(0, Math.min(85, map.getPitch() - (m.clientY - py) * 0.28)) }); [px, py] = [m.clientX, m.clientY]; };
  const end = () => { removeEventListener('mousemove', go); removeEventListener('mouseup', end); };
  addEventListener('mousemove', go); addEventListener('mouseup', end);
});
for (const ev of ['mousedown', 'touchstart', 'wheel']) map.on(ev, () => { stopTour(); if (S.follow) stopFollow(); });
map.on('render', drawBoxes);
let hudAt = 0;
map.on('move', () => { if (S.mode === 'normal' || performance.now() - hudAt < 120) return; hudAt = performance.now(); hud(); });
map.on('moveend', saveHash);
map.on('pitchend', () => { $('tilt').textContent = flat() ? '3D' : '2D'; });
map.on('error', (e) => console.warn(e.error?.message || e));

map.once('style.load', () => {
  S.data.places = PLACES;
  S.data.spots = SPOTS;
  addLayers();
  const mode = hash.get('m');
  setMode([...$('modes').children].some((b) => b.dataset.mode === mode) ? mode : 'normal');
  applyTheme(); setTerrain(); switches.buildings();
  setBase(hash.get('b'));
  if (hash.has('l')) { const l = hash.get('l').split('.'); for (const k in LAYERS) toggle(k, l.includes(k)); }
  drawPanel(); hud(); map.setLight({ anchor: 'map', position: [1.4, 215, 42], color: '#fff4e2', intensity: 0.42 }); $('tilt').textContent = flat() ? '3D' : '2D';
  if (!hash.has('v')) goHome(0);
  const want = (hash.get('s') || '').split(':');
  for (const k in LAYERS) if (LAYERS[k].every) load(k).then(() => k === want[0] && find(k, want[1]) && select(k, want[1]));
  requestAnimationFrame(frame);
  setInterval(() => {
    $('clock').textContent = `${nepal(Date.now(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })} NPT`;
    if (document.hidden) return;
    if (sim?.active) return;
    if (S.on.planes && !riding()) draw('planes');
    if (S.data.satellites.length && (S.on.satellites || S.sel?.kind === 'satellites')) { track(); draw('satellites'); }
    if (S.sel?.kind === 'planes' || S.sel?.kind === 'satellites') { if (!riding()) mark(); refreshCard(); }
  }, 1000);
});
