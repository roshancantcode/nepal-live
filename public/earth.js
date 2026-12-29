// Optional: Google's photorealistic 3D Earth, with the visitor's own Maps API key.
let view = null; let box = null; let refused = false; let usedKey = '';
const NO = 'Google refused this key. Check that Maps JavaScript API and billing are on, then reload the page.';
const rad = Math.PI / 180;

function deny() { refused = true; close(); window.dispatchEvent(new Event('google-key-refused')); }

function script(key) {
  if (refused) return Promise.reject(new Error(NO));
  if (window.google?.maps?.importLibrary) return usedKey === key ? Promise.resolve() : Promise.reject(new Error('Reload the page to use the new key.'));
  usedKey = key;
  return new Promise((resolve, reject) => {
    window.gm_authFailure = () => { deny(); reject(new Error(NO)); };
    window.__googleReady = resolve;
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=beta&loading=async&callback=__googleReady`;
    s.onerror = () => reject(new Error('Could not reach Google Maps.'));
    document.head.append(s);
  });
}

export const active = () => !!view;

// The eye sits at eye.alt looking along heading and pitch. Google wants the point it looks at.
export function move(eye) {
  if (!view) return;
  const range = 60; const p = eye.pitch * rad; const flat = Math.sin(p) * range; const b = eye.heading * rad;
  view.center = { lat: eye.lat + (flat * Math.cos(b)) / 111320, lng: eye.lon + (flat * Math.sin(b)) / (111320 * Math.cos(eye.lat * rad)), altitude: eye.alt - Math.cos(p) * range };
  view.range = range; view.heading = ((eye.heading % 360) + 360) % 360; view.tilt = Math.min(90, eye.pitch); view.roll = eye.roll || 0;
}

export async function open(container, key, at, wanted) {
  // The 3D view reports a bad key only on screen, so ask first. Other errors are fine: 3D does not need the tiles API.
  await tiles(key, 'satellite').catch((e) => { if (/key not valid/i.test(e.message)) throw new Error('Google says this key is not valid.'); });
  await script(key);
  const { Map3DElement } = await google.maps.importLibrary('maps3d');
  if (refused) throw new Error(NO);
  if (!wanted()) return false;
  close();
  box = container;
  view = new Map3DElement({ center: { lat: at.lat, lng: at.lon, altitude: at.alt || 0 }, range: at.range, tilt: at.tilt, heading: at.heading, mode: 'HYBRID' });
  try { view.fov = 52; } catch { /* older versions have a fixed lens */ }
  view.addEventListener('gmp-error', deny);
  box.replaceChildren(view);
  box.hidden = false;
  return true;
}
export const where = () => view && { lat: view.center.lat, lon: view.center.lng, heading: view.heading || 0 };
export function close() { view = null; if (box) { box.replaceChildren(); box.hidden = true; } }

// Google's flat tiles, for the ordinary map.
export async function tiles(key, mapType) {
  const r = await fetch(`https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mapType, language: 'en', region: 'NP', ...(mapType === 'terrain' && { layerTypes: ['layerRoadmap'] }) }) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error?.message || 'Google refused this key.');
  return `https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${encodeURIComponent(d.session)}&key=${encodeURIComponent(key)}`;
}
