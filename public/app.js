import * as maplibregl from './vendor/maplibre-gl.mjs';
import * as orbit from './vendor/satellite.es.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (text, onclick, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = onclick; return b; };
const rad = Math.PI / 180;
const PLACES = (await (await fetch('data/places.json')).json()).map(([name, type, lat, lon, height]) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), name, type, lat, lon, height }));
const NEPAL = await (await fetch('data/nepal.json')).json();
const RING = NEPAL.geometry.coordinates[0];
const BOX = [[80.05, 26.34], [88.21, 30.48]];
const VOID = '#0d0f12';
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
  satellites: { name: 'Satellites', color: '#d9c7ff', every: 21600, icon: 'sat', off: true, title: (s) => s.name,
    rows: (s) => [['Altitude', num(s.alt, ' km')], ['Speed', num(s.speed * 3600, ' km/h')], ['Above Kathmandu', s.elev > 0 ? `${num(s.elev)}° up, ${compass(s.azim)}` : 'Below the horizon'], ['Next pass', s.pass]] },
  places: { name: 'Peaks and airports', color: '#f3efe6', off: true, icon: (p) => p.type, title: (p) => p.name,
    rows: (p) => [['Type', { peak: 'Mountain', airport: 'Airport', city: 'City' }[p.type]], ['Height', p.height && num(p.height, ' m')]] },
};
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

const DARK_SKY = { 'sky-color': VOID, 'horizon-color': '#1b2026', 'fog-color': VOID, 'sky-horizon-blend': 0.5, 'horizon-fog-blend': 0.3, 'fog-ground-blend': 0.95 };
const DAY_SKY = { 'sky-color': '#5f8fc4', 'horizon-color': '#dfe7ec', 'fog-color': '#c9d3da', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.85 };
const LIMIT = [79.9, 26.2, 88.35, 30.6];
// Everything on earth except Nepal, painted over the map.
const OUTSIDE = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[40, 0], [130, 0], [130, 60], [40, 60], [40, 0]], RING] } };
const within = ['within', { type: 'Polygon', coordinates: [RING.filter((_, i) => i % 6 === 0 || i === RING.length - 1)] }];

const map = new maplibregl.Map({
  container: 'map', ...start, minZoom: 4.6, maxZoom: 18.5, maxPitch: 85, maxBounds: [[72, 19], [96, 37]], attributionControl: false,
  style: {
    version: 8, glyphs: `${OFM}/fonts/{fontstack}/{range}.pbf`,
    sky: { ...DARK_SKY },
    sources: {
      sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 18, bounds: LIMIT, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
      dem: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 13, encoding: 'terrarium', attribution: 'Terrain: Mapzen, AWS' },
      shade: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 13, encoding: 'terrarium' },
      osm: { type: 'vector', url: `${OFM}/planet`, attribution: '© OpenStreetMap contributors, OpenFreeMap' },
      districts: { type: 'geojson', data: 'data/districts.json' },
      nepal: { type: 'geojson', data: NEPAL, tolerance: 0.1 },
      outside: { type: 'geojson', data: OUTSIDE, tolerance: 0.1 },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': VOID } },
      { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': -0.15, 'raster-fade-duration': 150 } },
      { id: 'hills', type: 'hillshade', source: 'shade', layout: { visibility: 'none' }, paint: { 'hillshade-shadow-color': '#050607', 'hillshade-highlight-color': '#4a5058', 'hillshade-accent-color': '#22262b', 'hillshade-exaggeration': 0.6 } },
      { id: 'water', type: 'fill', source: 'osm', 'source-layer': 'water', layout: { visibility: 'none' }, paint: { 'fill-color': '#1d3a52' } },
      { id: 'streams', type: 'line', source: 'osm', 'source-layer': 'waterway', layout: { visibility: 'none' }, paint: { 'line-color': '#2b5474', 'line-width': 1 } },
      { id: 'roads', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 10, filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'], true, false], paint: { 'line-color': '#f3e7cf', 'line-opacity': 0.35, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 14, 1.6, 18, 5] } },
      { id: 'district-lines', type: 'line', source: 'districts', minzoom: 7.5, paint: { 'line-color': '#fff', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 7.5, 0, 8.5, 0.3, 12, 0.12], 'line-width': 0.8 } },
      { id: 'buildings', type: 'fill-extrusion', source: 'osm', 'source-layer': 'building', minzoom: 14, paint: { 'fill-extrusion-color': '#c9c3b6', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.75 } },
      { id: 'outside', type: 'fill', source: 'outside', paint: { 'fill-color': VOID, 'fill-antialias': false } },
      { id: 'border-glow', type: 'line', source: 'nepal', layout: { 'line-join': 'round' }, paint: { 'line-color': '#f0a63c', 'line-width': 9, 'line-blur': 9, 'line-opacity': 0.55 } },
      { id: 'border', type: 'line', source: 'nepal', layout: { 'line-join': 'round' }, paint: { 'line-color': '#fff6e6', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.8, 9, 3] } },
      { id: 'towns', type: 'symbol', source: 'osm', 'source-layer': 'place', filter: ['all', within, ['any', ['==', ['get', 'class'], 'city'], ['all', ['>=', ['zoom'], 8.5], ['==', ['get', 'class'], 'town']], ['all', ['>=', ['zoom'], 11.5], ['==', ['get', 'class'], 'village']]]], layout: text(placeName, ['match', ['get', 'class'], 'city', 13, 11.5], { 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] }), paint: halo },
    ],
    terrain: { source: 'dem', exaggeration: 1 },
  },
});
map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
window.nepalLive = { map, S };

const ICONS = {
  plane: 'M16 2l2 3v7l11 7v3l-11-3.5V25l4 3v2l-6-1.5L10 30v-2l4-3v-6.5L3 22v-3l11-7V5z',
  heli: 'M15 3h2v5l9-4 1 2-9 4.5c2 1 3 3 3 5.5 0 3-1.5 5-3 6v4h3v2H11v-2h3v-4c-1.5-1-3-3-3-6 0-2.5 1-4.5 3-5.5L5 6l1-2 9 4z',
  camera: 'M3 9h17a2 2 0 0 1 2 2v2.5l7-4v13l-7-4V21a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2z',
  sat: 'M12 12h8v8h-8zM1 11h9v10H1zM22 11h9v10h-9z',
  peak: 'M16 6l12 20H4z', airport: 'M16 5a11 11 0 1 0 .01 0zM14 10h4v12h-4z', city: 'M16 11a5 5 0 1 0 .01 0z',
};
function addIcons() {
  for (const [name, d] of Object.entries(ICONS)) {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
    const g = c.getContext('2d');
    g.scale(2, 2);
    const p = new Path2D(d);
    g.strokeStyle = 'rgba(8,10,13,.9)'; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(p);
    g.fillStyle = (LAYERS[{ plane: 'planes', heli: 'planes', camera: 'cameras', sat: 'satellites' }[name]] || LAYERS.places).color;
    g.fill(p, 'evenodd');
    map.addImage(name, g.getImageData(0, 0, 64, 64), { pixelRatio: 2.6 });
  }
}

const fc = (features) => ({ type: 'FeatureCollection', features });
const point = (x, properties) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: [x.lon, x.lat] } });
const visible = (kind) => S.data[kind].filter((x) => !LAYERS[kind].dated || (S.day === 14 && kind === 'quakes') || inDay(x.time)); // quakes are rare, so show 90 days of them
const inDay = (t) => { const d = Math.floor((Date.now() - t) / 864e5); return S.day === 14 ? d <= 14 : d === 14 - S.day; };

function features(kind) {
  const L = LAYERS[kind];
  return fc(visible(kind).map((x) => point(pos(kind, x), {
    id: x.id, icon: typeof L.icon === 'function' ? L.icon(x) : L.icon || '', color: L.tint?.(x) || L.color, size: L.size?.(x) || 5,
    rot: kind === 'planes' ? x.track : 0, label: L.label ? L.label(x) : kind === 'places' && x.height ? `${x.name}\n${num(x.height)} m` : L.title(x), dim: kind === 'cameras' && !x.live ? 0.35 : 1, rank: x.height ? -x.height : 0,
  })));
}
const draw = (kind) => map.getSource(kind)?.setData(features(kind));

function addLayers() {
  addIcons();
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
  for (const kind of ['rivers', 'incidents', 'quakes', 'air', 'places', 'satellites', 'cameras', 'planes']) {
    const L = LAYERS[kind];
    map.addSource(kind, { type: 'geojson', data: features(kind), ...(kind === 'cameras' && { cluster: true, clusterRadius: 34, clusterMaxZoom: 15 }) });
    const layout = { visibility: S.on[kind] ? 'visible' : 'none' };
    if (L.icon) {
      map.addLayer({ id: kind, type: 'symbol', source: kind, ...(kind === 'cameras' && { filter: ['!', ['has', 'point_count']] }),
        layout: { ...layout, 'icon-image': ['get', 'icon'], 'icon-rotate': ['get', 'rot'], 'icon-rotation-alignment': kind === 'planes' ? 'map' : 'viewport', 'icon-pitch-alignment': kind === 'planes' ? 'map' : 'viewport',
          'icon-allow-overlap': kind !== 'places', 'text-optional': true, 'symbol-sort-key': ['get', 'rank'], ...text(['get', 'label'], 11, { 'text-offset': [0, 1.35], 'text-anchor': 'top' }) },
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
  $('layers').classList.remove('open');
  S.sel = { kind, id };
  if (kind === 'satellites') x.pass = nextPass(x);
  if (kind === 'planes') fetch(`/api/flight?hex=${x.id}&call=${encodeURIComponent(x.call)}`).then((r) => r.json()).then((d) => { S.extra = { id, ...d.items }; if (S.sel?.id === id) { refreshCard(); mark(); } }).catch(() => {});
  drawCard(kind, x);
  mark(); saveHash();
  if (fly) flyTo(kind, x);
}
function flyTo(kind, x) {
  const p = pos(kind, x);
  const zoom = { cameras: 14, planes: 9.5, satellites: 5, places: x.type === 'peak' ? 12 : 13.5, quakes: 9 }[kind] || 11.5;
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
  close.innerHTML = '<svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  head.append(names, close);
  const acts = el('div', 'acts');
  if (kind === 'planes') acts.append(btn('Ride along', () => follow('chase'), 'main'), btn('Cockpit', () => follow('cockpit')), btn('Follow', () => follow('map')));
  else if (kind === 'satellites') acts.append(btn('Follow', () => follow('map'), 'main'));
  else acts.append(btn('Fly here', () => flyTo(kind, x), kind === 'cameras' ? '' : 'main'), btn('Orbit', () => follow('orbit')));
  card.style.setProperty('--c', L.color);
  card.replaceChildren(head, ...(kind === 'cameras' ? [screen(x)] : []), table(kind, x), acts, ...(kind === 'satellites' ? [] : [nearby(kind, x)]));
  card.hidden = false;
  card.scrollTop = 0;
}
function nearby(kind, x) {
  const here = pos(kind, x);
  const box = el('div', 'near');
  const list = ['cameras', 'planes', 'incidents', 'quakes', 'rivers', 'air', 'places'].flatMap((k) => S.data[k].filter((y) => y.id !== x.id && (k !== 'cameras' || y.live)).map((y) => ({ k, y, d: km(here, pos(k, y)) })));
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
  map.setSky(DARK_SKY);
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
let lastFrame = 0;
let smooth = null;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (t - lastFrame) / 1000);
  lastFrame = t;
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
    hits = ['cameras', 'planes', 'places', 'satellites', 'rivers', 'air'].flatMap((kind) => S.data[kind].map((x) => ({ text: LAYERS[kind].title(x), kind: LAYERS[kind].name, s: Math.min(score(LAYERS[kind].title(x)), score(x.place || x.reg || '')), go: () => select(kind, x.id, true) })))
      .concat(districts.map((d) => ({ text: d.name, kind: 'District', s: score(d.name), go: () => focusDistrict(d.name) })))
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
function setMode(m) { S.mode = m; document.body.dataset.mode = m; for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.mode === m); saveHash(); }
function setBase(b) {
  S.base = b;
  for (const x of $('base').children) x.setAttribute('aria-pressed', x.dataset.base === b);
  const imagery = b === 'sat' || b === 'districts';
  map.setLayoutProperty('sat', 'visibility', imagery ? 'visible' : 'none');
  if (imagery) map.setPaintProperty('sat', 'raster-saturation', b === 'districts' ? -0.75 : -0.15);
  for (const id of ['hills', 'water', 'streams']) map.setLayoutProperty(id, 'visibility', b === 'dark' || b === 'flat' ? 'visible' : 'none');
  for (const id of ['district-fill', 'district-label']) map.setLayoutProperty(id, 'visibility', b === 'districts' ? 'visible' : 'none');
  // Flat view drops the terrain and tilt for a clean straight-down map.
  map.setTerrain(b === 'flat' ? null : { source: 'dem', exaggeration: 1 });
  if (b === 'flat' && !flat()) map.easeTo({ pitch: 0, bearing: 0, duration: 600 });
  saveHash();
}
const flat = () => map.getPitch() < 5;
let pickedDistrict = null;
function focusDistrict(name) {
  const d = districts.find((x) => x.name === name);
  if (!d) return;
  if (pickedDistrict != null) map.setFeatureState({ source: 'districts', id: pickedDistrict }, { pick: false });
  pickedDistrict = d.fid;
  map.setFeatureState({ source: 'districts', id: d.fid }, { pick: true });
  if (S.base !== 'districts') setBase('districts');
  map.fitBounds([[d.box[0], d.box[1]], [d.box[2], d.box[3]]], { padding: 70, pitch: 0, duration: 1400 });
  const inside = (kind) => S.data[kind].filter((x) => x.lon >= d.box[0] && x.lon <= d.box[2] && x.lat >= d.box[1] && x.lat <= d.box[3] && d.polys.some((p) => inRing(x.lon, x.lat, p[0]))).length;
  const card = $('card');
  card.id = 'card';
  const head = el('header');
  const names = el('div');
  names.append(el('span', 'kind', 'District'), el('h3', '', d.name));
  const close = btn('', clear, 'icon');
  close.innerHTML = '<svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  close.setAttribute('aria-label', 'Close');
  head.append(names, close);
  const dl = el('dl');
  const add = (k, v) => dl.append(el('dt', '', k), el('dd', '', String(v)));
  add('Headquarters', d.hq || 'n/a');
  add('Province', d.province);
  add('Live cameras', inside('cameras'));
  add('Incidents, 14 days', inside('incidents'));
  add('River stations', inside('rivers'));
  add('Air stations', inside('air'));
  card.style.setProperty('--c', '#f0a63c');
  card.replaceChildren(head, dl);
  card.hidden = false;
  S.sel = null; mark();
}
// Fit the whole country into the space the panels leave free.
function goHome(duration) {
  const wide = innerWidth > 800;
  const cam = map.cameraForBounds(BOX, { padding: wide ? { left: 270, right: 24, top: 76, bottom: 100 } : { left: 12, right: 12, top: 70, bottom: 150 }, bearing: 0 });
  map.easeTo({ ...cam, pitch: 0, bearing: 0, duration });
}
function wall() {
  const w = $('wall');
  if (!w.hidden) { w.hidden = true; return; }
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
    if (riding()) return;
    const c = map.getCenter();
    const h = new URLSearchParams({ v: [c.lat.toFixed(5), c.lng.toFixed(5), map.getZoom().toFixed(2), Math.round(map.getPitch()), Math.round(map.getBearing())].join(), m: S.mode, b: S.base, l: Object.keys(S.on).filter((k) => S.on[k]).join('.') });
    if (S.sel) h.set('s', `${S.sel.kind}:${S.sel.id}`);
    history.replaceState(null, '', `#${h}`);
  }, 250);
}
$('modes').onclick = (e) => e.target.dataset.mode && setMode(e.target.dataset.mode);
$('base').onclick = (e) => e.target.dataset.base && setBase(e.target.dataset.base);
$('buildings').onchange = (e) => map.setLayoutProperty('buildings', 'visibility', e.target.checked ? 'visible' : 'none');
$('tags').onchange = () => map.triggerRepaint();
$('measure').onclick = () => setMeasure(!measuring);
$('wall-open').onclick = wall;
$('tour').onclick = () => { if (S.tour) return stopTour(); clear(); tour(); };
$('tilt').onclick = () => map.easeTo({ pitch: flat() ? 60 : 0, bearing: flat() ? map.getBearing() : 0 });
$('home').onclick = () => { stopTour(); clear(); goHome(1800); };
$('share').onclick = async () => { saveHash(); await new Promise((r) => setTimeout(r, 300)); navigator.clipboard.writeText(location.href).then(() => toast('Link to this view copied'), () => toast('Copy the address from the address bar')); };
$('menu').onclick = () => $('menu').setAttribute('aria-expanded', $('layers').classList.toggle('open'));
addEventListener('keydown', (e) => {
  if (e.target.matches?.('input')) return;
  if (e.key === 'Escape') { if (measuring) setMeasure(false); else if (!$('wall').hidden) wall(); else if (S.tour) stopTour(); else if (S.follow) stopFollow(); else clear(); }
  if (e.key === '/') { e.preventDefault(); $('q').focus(); }
  if (e.key === 'm') $('measure').click();
  const m = $('modes').children[e.key - 1];
  if (m) setMode(m.dataset.mode);
});

map.on('dblclick', (e) => { if (measuring) { e.preventDefault(); setMeasure(false); } });
map.on('click', (e) => {
  if (measuring) { addMeasurePoint(e.lngLat.lng, e.lngLat.lat); return; }
  const ids = Object.keys(LAYERS).concat('camera-groups').filter((id) => map.getLayer(id));
  const around = [[e.point.x - 7, e.point.y - 7], [e.point.x + 7, e.point.y + 7]];
  const order = ['planes', 'cameras', 'camera-groups', 'satellites', 'quakes', 'incidents', 'air', 'rivers', 'places'];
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
map.on('mousemove', (e) => { if (measuring) return; map.getCanvas().style.cursor = map.queryRenderedFeatures(e.point, { layers: Object.keys(LAYERS).concat('camera-groups', 'district-fill').filter((id) => map.getLayer(id)) }).length ? 'pointer' : ''; });
for (const ev of ['mousedown', 'touchstart', 'wheel']) map.on(ev, () => { stopTour(); if (S.follow) stopFollow(); });
map.on('render', drawBoxes);
map.on('move', hud);
map.on('moveend', saveHash);
map.on('pitchend', () => { $('tilt').textContent = flat() ? '3D' : '2D'; });
map.on('error', (e) => console.warn(e.error?.message || e));

map.once('style.load', () => {
  S.data.places = PLACES;
  addLayers();
  const mode = hash.get('m');
  setMode([...$('modes').children].some((b) => b.dataset.mode === mode) ? mode : 'normal');
  setBase(['dark', 'flat', 'districts'].includes(hash.get('b')) ? hash.get('b') : 'sat');
  if (hash.has('l')) { const l = hash.get('l').split('.'); for (const k in LAYERS) toggle(k, l.includes(k)); }
  drawPanel(); hud();
  if (!hash.has('v')) goHome(0);
  const want = (hash.get('s') || '').split(':');
  for (const k in LAYERS) if (LAYERS[k].every) load(k).then(() => k === want[0] && find(k, want[1]) && select(k, want[1]));
  requestAnimationFrame(frame);
  setInterval(() => {
    $('clock').textContent = `${nepal(Date.now(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })} NPT`;
    if (document.hidden) return;
    if (S.on.planes && !riding()) draw('planes');
    if (S.data.satellites.length && (S.on.satellites || S.sel?.kind === 'satellites')) { track(); draw('satellites'); }
    if (S.sel?.kind === 'planes' || S.sel?.kind === 'satellites') { if (!riding()) mark(); refreshCard(); }
  }, 1000);
});
