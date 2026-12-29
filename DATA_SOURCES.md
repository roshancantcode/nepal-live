# Data sources

All feeds are public and keyless. The local server proxies them so the browser stays private.

- **Aircraft** — adsb.lol `/v2/lat/.../lon/.../dist/250`, fallback api.airplanes.live. Community ADS-B, ODbL.
- **Flight details** — adsbdb.com (operator, aircraft type, usual route), looked up per flight.
- **Earthquakes** — USGS FDSN event service, public domain.
- **Rivers, air quality, incidents** — BIPAD Portal (bipadportal.gov.np), Government of Nepal / DHM.
- **Satellites** — SatNOGS DB TLEs, propagated with SGP4 in the browser.
- **Base map** — Esri World Imagery, OpenFreeMap vector tiles (OpenStreetMap), Mapzen/AWS terrain tiles.
- **Road routing** — OSRM demo server (router.project-osrm.org), OpenStreetMap roads.
- **Cameras** — public YouTube live streams, listed in `cameras.json`.

Boundary and district outlines derive from the open nepal-geojson dataset, simplified.
