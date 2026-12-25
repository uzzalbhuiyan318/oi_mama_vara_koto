# Oi Mama Vara Koto (ওই মামা, ভাড়া কত?)

A free web app for rickshaw and Bangla Tesla passengers. Choose a vehicle and destination, start the journey, watch yourself move through a 3D Dhaka street, then save the vara you paid.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # distance and GPS rules
npm run build    # output in dist/
```

**Try a demo ride** plays a ride from Shahbag without leaving your chair. Phones only share GPS with `https://` pages, so use the published site to test a real ride.

## The three ride views

- **Street**: a low camera behind the vehicle. Roads, road names, buildings, parks, the metro line and place boards come from OpenStreetMap. Shop fronts, trees, poles, footpaths and other traffic are decoration, and the vehicle is drawn on the nearest mapped road. Distance is always measured from the raw GPS path.
- **3D map**: the tilted map. **From above**: straight down.

Slow phones automatically get a simpler Street picture.

## Publish it free on GitHub Pages

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The workflow in `.github/workflows/deploy.yml` tests, builds and publishes.

## Free services used

No API key, account or card is needed. These are shared community servers with fair-use limits and no uptime promise: fine for an MVP, not for thousands of users.

| Job | Service |
|---|---|
| Map and buildings | OpenFreeMap (OpenStreetMap data) |
| Place search | Photon by Komoot |
| Route line | FOSSGIS OSRM, then the OSRM demo server |

All the addresses are in `src/lib/services.ts`. If search or routing is down, you can still tap the map and record a ride.

## Privacy

Trips stay in the browser on your phone. Clearing browser data deletes them. Search text, and the start, end and tapped points, are sent to the services above to find names and routes; the GPS path of the ride is not. Map requests reveal the area being viewed.

## Known limits

- Keep the app open during a ride. Browsers stop GPS when the screen locks or you switch apps.
- Many buildings in Bangladesh have no recorded height, so they are drawn at a default height.

## Code map

- `src/App.tsx`: journey flow. `src/panels.tsx`: the screens.
- `src/lib/tracker.ts`: turns noisy GPS into distance and speed.
- `src/map/RideMap.ts`: map and follow camera. `src/map/vehicles.ts`: 3D models.
- `src/street/`: the Street view. `tiles.ts` reads map data, `city.ts` builds the scene, `StreetView.ts` runs it.
- `src/lib/store.ts`: saved trips and the ride in progress.
