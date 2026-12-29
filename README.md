# Nepal Live

A live 3D map of Nepal. See public cameras, flights, earthquakes and rivers, explore 600+ places
in all 77 districts, then fly over the Himalaya or ride a Bullet through real streets.

**Open it: [nepal-live.pages.dev](https://nepal-live.pages.dev)**. Nothing to install.

## Explore

- **637 tourist places** in every district: temples, monasteries, heritage, lakes, waterfalls, parks, caves, treks and peaks. Each has live weather, driving distance from Kathmandu, and photos and history where Wikipedia has them.
- **District pages** with facts, weather, and places to see.
- **Map types:** Map, Satellite, Hybrid, Terrain, Dark and Districts, all with 3D terrain and buildings.
- **Measure** straight distance and real driving distance and time.
- **Nepali radio:** about 150 stations that keep playing while you explore, fly or ride.

## Live layers

| Layer | Source | Refresh |
|---|---|---|
| Cameras | 20 public streams, mostly Webcam Nepal | snapshots online, live video on your PC |
| Aircraft | adsb.lol, community receivers | 30 s online, 10 s on your PC |
| Earthquakes | USGS, last 90 days | 2 min |
| Incidents, rivers, air quality | BIPAD Portal, Government of Nepal | 10 min |
| Satellites | SatNOGS orbits, computed in your browser | 6 h |

## Fly and ride

Pick a **Twin Otter**, **airliner** or **helicopter**, or ride a **Bullet**. Start from Kathmandu, Lukla, Everest, Pokhara
and more, or from wherever the map is. The **Everest run** is a race through 7 rings.

| | Plane | Helicopter | Bullet |
|---|---|---|---|
| W / S | nose down / up | forward / back | throttle / brake |
| A / D | bank | turn | steer |
| Shift / Space | power up / down | climb / descend | Space brakes |
| F | boost | boost | boost |

C changes the camera, P pauses, H is the horn, Esc exits. Phones get a touch stick.
Let go of the handlebars and the Bullet follows the road.

## Map controls

W A S D move, Q E turn, R F tilt, Z X zoom, Shift goes faster. Right-drag or middle-drag turns and tilts.
T switches 2D and 3D, 0 shows all of Nepal, M measures, / searches.

**Settings** has five colour themes, your own accent colour, speed, picture quality and sound.

## Google 3D (optional)

Add your own Google Maps key in Settings for Google Satellite, Google Map and photorealistic 3D. The key needs
Maps JavaScript API, Map Tiles API and billing. Google may charge for use. It is stored only in your browser;
restrict it to your website in Google Cloud.

## Run it on your PC

Adds live camera video. Needs [Node.js](https://nodejs.org) 20+ and [yt-dlp](https://github.com/yt-dlp/yt-dlp).

```powershell
winget install yt-dlp.yt-dlp
git clone https://github.com/roshancantcode/nepal-live.git
cd nepal-live
node server.mjs
```

Then open http://localhost:4710. There is no build step.

## Code

```
feeds.mjs            every live feed, shared by both versions
server.mjs           local server; api.mjs caches, cameras.mjs relays video
functions/api/       the same API on Cloudflare Pages
public/app.js        the map and interface
public/sim.js        flying and riding
public/models.js     the vehicles
public/data/         places, districts and borders
```

Run the checks with `node test.mjs`.

## Good to know

- Some positions are the centre of an area, not the exact spot. The page says so.
- There is no free live traffic feed for Nepal, so traffic is not shown.
- Aircraft appear only where volunteers run receivers.
- The simulator is a game, not for real navigation. Neither is the map.
- Every camera is one its owner chose to make public. Please do not add private or unsecured cameras.
- Your browser loads maps, Wikipedia text, weather and radio directly from those services.

Data and licences are listed in [DATA_SOURCES.md](DATA_SOURCES.md).
