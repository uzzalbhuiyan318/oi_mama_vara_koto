# Oi Mama Vara Koto (ওই মামা, ভাড়া কত?)

A free web app for rickshaw and Bangla Tesla passengers. Choose a vehicle and destination, start the journey, watch yourself move through a 3D Dhaka street, then save the vara you paid.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # distance and GPS rules
npm run build    # output in dist/
```

**Try a demo ride** drives from Shahbag to New Market without leaving your chair. Phones only share GPS with `https://` pages, so use the published site to test a real ride.

## Start, move, arrive

- **Use my live location** makes the rider's position the start point. Any other start can be searched or tapped on the map.
- On a phone at the start point, the vehicle follows real GPS. On a computer, or with a start chosen by hand, the ride is driven **on screen**: automatically along the route, or with arrow keys, WASD or the round buttons. A GPS ride can switch to on-screen driving at any time.
- Reaching the destination ends the journey. On-screen rides are labelled and left out of the totals in My trips.

## Features people come for

- **Vara koto?** The expected fare before the ride, from the road distance and the government's Dhaka e-rickshaw rate announced on 23 December 2026: ৳20 up to 0.5 km, ৳30 for the first kilometre, ৳15 for each further one (`src/lib/fare.ts`). Part of a kilometre is shown as a range, because the reports do not say how it is charged. Pedal rickshaws have no official rate.
- **Show to mama:** a large Bangla card with the destination and fare.
- **What people paid:** riders can share a fare with one tap. `netlify/functions/fares.mts` stores only the vehicle, distance, fare, month and the two ~1 km areas in Netlify Blobs, and shows a range once three trips match (`src/lib/community.ts`).
- **New lanes:** after a GPS ride the app looks for stretches that left the mapped roads and came back to them (`src/lib/findLanes.ts`). The rider can add such a lane with one tap. It appears for everyone, as a dashed line, a street in Street view and a possible shortcut, once three trips agree (`src/lib/lanes.ts`, `netlify/functions/roads.mts`). The start and end of a ride are never used.
- **Social sharing** (`src/SocialShare.tsx`): Facebook, WhatsApp, X and others open with a link whose card shows the trip (`netlify/functions/trip.mts`; the trip is in the link, nothing is stored). Instagram, TikTok, Snapchat and imo take no posts from websites, so they get the picture.
- **Everyday help** (`src/lib/extras.ts`): estimated travel time, Home, Work and recent places, monthly totals, splitting a fare. All kept on the phone. During a ride there is a button to call 999.
- **Live location sharing** (`src/LiveShare.tsx`, `src/Watch.tsx`, `src/lib/live.ts`, `netlify/functions/live.mts`): one Share button during a ride opens WhatsApp, Messenger and the rest with a link. Friends who open it see the vehicle move on the map, with the distance left. The rider's app sends a position every 15 seconds from the moment an app is picked until the journey ends or the rider stops it.
- **Start anyway** (`src/lib/findPlace.ts`, `netlify/functions/place.mts`): a destination that was typed but not chosen is looked up when the journey starts. It can be a name, coordinates, a plus code or a Google Maps link. If the exact name is unknown, the closest match is used and the rider is told; if nothing matches, the ride starts without a route and the vara follows the km travelled.
- **Overtaking** (`src/lib/passing.ts`): the rider and the background vehicles look for room, check who is coming, go round slower ones and return to their lane.
- **People on foot** (`src/street/walkers.ts`): they keep to the pavement, look before crossing, and step aside for a vehicle. Drivers brake for people crossing. Nobody can be in the same place as a vehicle.
- **At the end of a road**: driving by hand without steering takes the turn, towards the route if there is one, and stops at a dead end.
- **Streets as wide as they are** (`fitRoads` in `src/street/tiles.ts`): the space between the houses on the map gives the width of small streets. People, waiting rickshaws and tea stalls (`src/street/people.ts`) are scenery, not real.
- **Day, cloudy, rain and night** in Street view (`src/street/mood.ts`): drifting clouds, and in the rain wet roads, puddles and splashes. The rider picks one; it is not the real weather. Night starts by itself at 6 pm Dhaka time.
- **Live meter** during the ride, and a comparison with the rate after paying.
- **Share:** a picture of the trip, made on the device.
- **First-time guide, Privacy page and problem reports** (`src/Help.tsx`): the guide opens once for new riders, and never over a ride or a shared link. A report holds the kind of problem, the text, the app version, the browser and the language, and no location. `netlify/functions/problems.mts` keeps reports for about six months; nobody can read them through the site. To read them: Netlify, your project, **Blobs**, `problem-reports`. They are filed by day and kind.
- **বাংলা / English**, and a bell or horn (B key).

## The three ride views

- **Street**: a low camera behind the vehicle. Roads, road names, buildings, parks, the metro line and place boards come from OpenStreetMap. A building outline that lies across a road is cut back, because outlines on the map are often a few metres off (`src/street/trim.ts`). Ground, plaster, bark and sky are photos (`public/street`, CC0). Shop fronts, trees, poles, footpaths and other traffic are decoration, and the vehicle is drawn on the nearest mapped road. Distance is always measured from the raw GPS path.
- **3D map**: the tilted map. **From above**: straight down.

Slow phones automatically get a simpler Street picture: first fewer pixels, then plain lighting, then no shadows.

## Publish it free on GitHub Pages

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The workflow in `.github/workflows/deploy.yml` tests, builds and publishes.

## Free services used

No API key, account or card is needed. These are shared community servers with fair-use limits and no uptime promise: fine for an MVP, not for thousands of users.

| Job | Service |
|---|---|
| Map and buildings | OpenFreeMap (OpenStreetMap data) |
| Place search | Photon by Komoot, then OpenStreetMap Nominatim |
| Route line | FOSSGIS OSRM, then the OSRM demo server |

All the addresses are in `src/lib/services.ts`. If search or routing is down, you can still tap the map and record a ride.

## Privacy

The app says all of this to riders in plain words, in both languages: the Privacy page (`/?privacy` opens it directly). **When you change what is sent or kept, change that page and its date too.**

Trips stay in the browser on your phone, except what you choose to share.

A live link holds a random 128-bit number. While sharing is on, our server keeps only the latest stretch of the ride, and anyone with the link can read it. Ending the journey or tapping Stop sharing erases the position. If the app closes without ending, the position stops being shown two hours after the last update, and leftovers are erased within days, when others start sharing.

Shared varas, lanes and problem reports get a short code made from the sender's internet address with a secret that is new every month (`netlify/shared/guard.ts`). It only shows that two reports about the same thing came from one connection. Old secrets are erased.

When a real ride is paid, a tick box (on at first, and remembered when turned off) adds the vara to the average for other riders. Only the area, distance, vehicle, vara and month are sent. A Google Maps short link that is pasted in goes through our server to Google, because the browser cannot open it by itself; nothing of it is stored.

Clearing browser data deletes your saved trips. Search text, and the start, end and tapped points, are sent to the services above to find names and routes; the GPS path of the ride is not. Map requests reveal the area being viewed.

## Known limits

- Netlify was seen not to apply the functions' `rateLimit`, so `netlify/shared/guard.ts` counts requests itself. That protects the shared data, but every request still reaches a function and uses a little credit.
- Averages and lanes need three different internet connections. Riders behind one shared address count as one, so an average can take longer to appear. Somebody with several connections could still send false reports.
- Keep the app open during a ride. Browsers stop GPS when the screen locks or you switch apps.
- Many buildings in Bangladesh have no recorded height, so they are drawn at a default height.

## Code map

- `src/App.tsx`: journey flow. `src/panels.tsx`: the screens.
- `src/lib/tracker.ts`: turns noisy GPS into distance and speed.
- `src/lib/motion.ts`: how a three-wheeler speeds up, brakes and turns.
- `src/lib/driver.ts`: moves the vehicle every frame, by route, by hand or through GPS positions.
- `src/map/RideMap.ts`: map and follow camera. `src/map/vehicles.ts`: 3D models.
- `src/street/`: the Street view. `tiles.ts` reads map data, `city.ts` builds the scene, `StreetView.ts` runs it.
- `src/lib/store.ts`: saved trips and the ride in progress.
