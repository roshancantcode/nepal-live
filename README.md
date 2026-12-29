# Nepal Live

An all-seeing map of Nepal in your browser. Public cameras, live aircraft, earthquakes,
river levels, air quality, disaster incidents and satellites, on 3D Himalayan terrain,
with everything outside the border masked away.

Runs entirely on your own PC. No account, no API keys, no tracking.

**Try it now: [nepal-live.pages.dev](https://nepal-live.pages.dev)**. Nothing to install. The hosted version shows
camera snapshots; run it on your own PC for live video.

## What it shows

| Layer | Source | Updates |
|---|---|---|
| **Cameras** | ~20 public YouTube live streams (Everest, Lukla, Annapurna, Kathmandu, Manang) | every few min |
| **Aircraft** | adsb.lol, ADS-B exchange fallback | ~8 s |
| **Earthquakes** | USGS, last 90 days | 2 min |
| **River levels** | BIPAD Portal / DHM (government) | 10 min |
| **Air quality** | BIPAD Portal pollution stations | 10 min |
| **Incidents** | BIPAD Portal (fire, landslide, flood...) | 10 min |
| **Satellites** | SatNOGS orbital elements, propagated live with satellite.js | 6 h |

Only data inside Nepal's borders is shown (satellites pass over, so they are kept).

## Features

- **3D terrain** of the whole Himalaya, with real elevation and sky.
- **Click-to-track** any aircraft or satellite: the camera locks on and draws its trail.
- **Ride along / Cockpit**: fly behind a plane over the real landscape, with its route and operator.
- **Live camera playback** inside the app: click a camera to watch its stream, no YouTube redirect.
- **Map views**: Satellite, Dark, Flat (no terrain, straight-down), and a Districts view that outlines all 77 districts.
- **Districts**: click or search any district to zoom to it and see its live cameras, incidents and stations.
- **Measure**: click points to get straight-line distance and the real driving distance and time by road.
- **View modes**: Normal, CRT, Night vision, Thermal, Noir.
- **Replay** the last 14 days of incidents and quakes on a timeline.
- **Search** places, flights, cameras, districts or coordinates.
- **Tag everything in view** for a tactical heads-up look.
- **Guided tour** of the country, and **shareable links** that save your exact view.
- Works on phones.

## Run it

Needs [Node.js](https://nodejs.org) 18+, and [yt-dlp](https://github.com/yt-dlp/yt-dlp) on your PATH for the cameras.

```powershell
node server.mjs
```

Then open **http://localhost:4710**. That is all; there is no build step and nothing to install.

Cameras still need yt-dlp. Everything else works without it. On Windows, `winget install yt-dlp.yt-dlp`.

## How it works

`server.mjs` is a small Node server with no dependencies. It serves the page from `public/`
and proxies the live feeds so your browser never talks to third parties directly. For cameras
it runs yt-dlp to find the current stream, then relays the video through itself. The relay only
accepts requests from localhost and only forwards to the camera hosts, never anywhere else.

The frontend is plain JavaScript with [MapLibre GL](https://maplibre.org) and
[satellite.js](https://github.com/shashwatak/satellite-js), both bundled in `public/vendor`.

```
server.mjs        the server and the camera relay
api.mjs           every live feed, reduced to map-ready points
cameras.mjs       finds and relays the YouTube live streams
cameras.json      the camera list — add one with a single line
public/app.js     the whole map and interface
public/data/      Nepal outline, districts, peaks and airports
```

## On traffic

There is no free live traffic feed for Nepal (Google and TomTom need paid keys, OpenStreetMap carries none),
so Nepal Live shows the road network and real driving distances, but not live congestion.

## About the cameras

Every camera here is a stream whose owner **chose** to make public. This project does **not**
index unsecured private CCTV. Please keep it that way.

## Credits

Map imagery © Esri and OpenStreetMap contributors. Terrain by Mapzen / AWS. Flight data from
adsb.lol. Road routing from the OSRM demo server. Hazard, river and air data from Nepal's BIPAD Portal. Earthquakes from USGS.
Cameras by their respective streamers, mostly the Webcam Nepal network.

Not affiliated with any of these. For personal, non-commercial use.
