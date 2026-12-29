# Data sources

All feeds are public and need no key.

- **Aircraft** — adsb.lol `/v2/lat/.../lon/.../dist/250`, fallback api.airplanes.live. Community ADS-B, ODbL.
- **Flight details** — adsbdb.com (operator, aircraft type, usual route), looked up per flight.
- **Earthquakes** — USGS FDSN event service, public domain.
- **Rivers, air quality, incidents** — BIPAD Portal (bipadportal.gov.np), Government of Nepal / DHM.
- **Satellites** — SatNOGS DB TLEs, propagated with SGP4 in the browser.
- **Imagery** — Esri World Imagery.
- **Roads, water, names** — OpenFreeMap vector tiles, OpenStreetMap (ODbL).
- **Buildings** — Overture Maps Foundation (ODbL), newest release picked automatically.
- **Terrain** — Mapterhorn (Copernicus GLO-30 in Nepal), fallback Mapzen/AWS terrain tiles.
- **Towns and villages** — Wikidata (CC0), bundled in `public/data/towns.json`.
- **Road routing** — OSRM demo server (router.project-osrm.org), OpenStreetMap roads.
- **Cameras** — public YouTube live streams, listed in `cameras.json`.

Boundary and district outlines derive from the open nepal-geojson dataset, simplified.
- **Tourist places** — Wikidata (CC0). Extra positions from OpenStreetMap via Nominatim (ODbL). Short descriptions written for this project.
- **Place and district text and photos** — Wikipedia, CC BY-SA, loaded when a page is opened.
- **District area and population** — Wikidata (CC0).
- **Weather** — Open-Meteo, CC BY 4.0, non-commercial use.
- **Radio** — Radio Browser community directory. Streams belong to the stations.
- **Libraries** — MapLibre GL, three.js, satellite.js, PMTiles, fflate and hls.js, bundled with their licences in `public/vendor`.
