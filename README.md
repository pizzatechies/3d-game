# Civitas

*Civitas* is Latin for a city and its citizens together: the community you build, and then govern.

A small 3D city-building game that runs in the browser. You name your city and its mayor, then lay roads, zone homes, shops and industry, keep the power on, and watch a low-poly town grow into a skyline. The sun sets, windows and street lamps light up, and cars drive with their headlights on.

You can win elections and climb from Mayor to Governor to President. You can also link your city by highway to your friends' cities in a shared region, and trade power and commuters with them. Everything works offline as well.

Homes are detailed houses on landscaped lots: colonial, ranch, craftsman, Cape Cod, modern and Mediterranean. Each has its own driveway, garden, fence and car, and brick, siding, shingles and tile drawn in the shader.

Built by [Pizza Technologies](https://pizzatechnologies.dpdns.org/) with [three.js](https://threejs.org/). All models and materials are made in code, so the game needs no art files. It also comes as an Android app and an iPhone/iPad app.

Civitas plays in landscape. The apps lock the screen sideways; in a phone's browser held upright, the game asks you to turn the phone, or offers full screen locked sideways where the browser allows it.

## Play

```bash
npm install
npm start
```

Then open http://localhost:8080. `npm start` builds the game and runs the Civitas server, which also hosts online regions for your friends. They connect to the same address.

Other ways to run it:

- `npm run dev` gives a dev server with live rebuilds at http://localhost:8000. Regions are offline-only there.
- `npm run build` writes a single self-contained `dist/index.html`. It works from any web host or straight from disk, with offline regions.

### Android app

`npm run apk` builds two files, both signed with your release key:

- `dist/civitas.apk` installs straight onto a phone: copy it over and open it. Android asks you to allow installs from that source the first time.
- `dist/civitas.aab` is the App Bundle that Google Play takes. In the [Play Console](https://play.google.com/console), create the app, then upload it under *Test and release*. Turn on Play App Signing when asked: your key becomes the upload key, and Google signs what players download.

It needs a JDK (17 or newer) and the Android SDK: set `ANDROID_HOME`, or put `sdk.dir=...` in `android/local.properties`. Gradle comes from the wrapper in `android/`.

- The first release build makes the key in `android/keystore/`, which git ignores. Keep it and its `keystore.properties` safe, with a copy somewhere else. An update installs over the old app only if it is signed with the same key.
- The app ID is `app.gridhaven` (`applicationId` in `android/app/build.gradle`), from the game's first name, kept so that installed copies update in place and keep their cities. Play needs an ID that no other app uses, and it can't change after the first upload, so this is the moment to pick your own if you'd rather, such as one based on your web domain. A new ID installs as a separate app.
- `npm run apk -- debug` builds `dist/civitas-debug.apk` instead, signed with your debug key.
- To play online, open **Region** in the app and enter the address of a Civitas server (yours from `npm start`, or a hosted one). On the same Wi-Fi, a PC's address such as `192.168.1.20:8080` works.
- The Android back button closes the open panel or tool. Pressed twice on the map, it leaves the game, which saves first.
- The Android project is in `android/`; you can also open it in Android Studio.

### iPhone and iPad app

The *iOS app* GitHub workflow (`.github/workflows/ios.yml`) builds the app on a macOS runner whenever `ios/` changes, or when you run it by hand from the Actions tab. Download `civitas-ios` from the run's Summary page. On a Mac with Xcode and XcodeGen (`brew install xcodegen`), `npm run ipa` does the same build.

An iPhone installs only apps signed by an Apple developer, so there are two ways to get it on a phone.

**With a free Apple ID: unsigned IPA.** With no signing secrets, the workflow builds `civitas-unsigned.ipa`. Open it in [Sideloadly](https://sideloadly.io/) or [AltStore](https://altstore.io/) on a Windows PC or Mac, sign in with your Apple ID, and send it to your phone over USB. With a free Apple ID the app runs for 7 days, then needs signing again.

**With an Apple Developer Program membership ($99 a year): signed IPA.** Give the workflow your certificate and a provisioning profile as repository secrets, and it builds `civitas.ipa`, signed and ready. You can do all of this from Windows.

1. **Certificate.** Make a key and a signing request (OpenSSL comes with Git for Windows):

   ```bash
   openssl req -new -newkey rsa:2048 -nodes -keyout distribution.key -out distribution.csr -subj "/CN=Pizza Technologies/O=Pizza Technologies"
   ```

   In [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources/certificates/list), add an **Apple Distribution** certificate, upload `distribution.csr` and download `distribution.cer`. Then make the `.p12`, choosing a password when asked:

   ```bash
   openssl x509 -inform der -in distribution.cer -out distribution.pem
   ```

   ```bash
   openssl pkcs12 -export -legacy -inkey distribution.key -in distribution.pem -out distribution.p12
   ```

2. **App ID.** Under *Identifiers*, register an App ID for the app, such as `app.gridhaven`, or one of your own if that is taken. The build takes the app's ID from the profile.
3. **Profile.** Under *Profiles*, make one for that App ID and certificate:
   - **Ad Hoc**: installs straight onto the iPhones you list. Add each phone under *Devices* first, by its UDID (Finder, iTunes or Sideloadly shows it). Install the IPA with Sideloadly, Apple Configurator or Finder, or share it through a site such as Diawi.
   - **App Store Connect**: for TestFlight, where testers install the app from Apple's TestFlight app with no UDIDs, and for the App Store.
4. **Secrets.** In the GitHub repository, under *Settings > Secrets and variables > Actions*, add:
   - `IOS_CERTIFICATE_P12`: `distribution.p12` in base64 (`base64 -w0 distribution.p12` in Git Bash);
   - `IOS_CERTIFICATE_PASSWORD`: its password;
   - `IOS_PROVISIONING_PROFILE`: the `.mobileprovision` in base64.
5. **Build.** Run the workflow from the Actions tab. `civitas.ipa` is in the run's `civitas-ios` download.

**TestFlight.** First create the app in [App Store Connect](https://appstoreconnect.apple.com/) (*Apps > +*) with the same bundle ID, and use an App Store profile. Then make an API key under *Users and Access > Integrations* with the App Manager role, and add three more secrets:
- `ASC_KEY_ID`: the key's ID;
- `ASC_ISSUER_ID`: the issuer ID shown above the keys;
- `ASC_KEY_P8`: the downloaded `.p8` file's text.

Run the workflow by hand with **Upload to TestFlight** ticked. Each run gets its own build number (`10200.7` is version 1.2.0, run 7), so you can upload as often as you like.

- **With Xcode:** after `npm run ipa` (or `cd ios && xcodegen generate`), open `ios/Civitas.xcodeproj`, choose your team under *Signing & Capabilities*, and run it on your phone.
- The app works offline, keeps the screen on and saves when you leave it. To play online, enter a Civitas server address in **Region**, as on Android.

## How it plays

- **Found your city.** The first time you play, you name the city and its mayor and choose a starter town or empty land. Rename either one from the city menu (click the city name).
- **Roads** carry traffic and power. Roads can cross water as bridges.
- **Zones** grow buildings by themselves when three things are true: there is a road within 3 tiles, the zone is powered, and there is demand.
  - Homes (R) need jobs nearby. Shops (C) need residents. Industry (I) needs workers.
  - The R/C/I bars in the top bar show demand.
- **Power** flows from plants through roads, zones and buildings. A coal plant is cheap and strong but pollutes. Wind is clean but weak. If demand is higher than supply, the buildings furthest from a plant go dark.
- **Land value** rises near water, trees, parks and schools, and falls near pollution. High value plus a large population lets buildings grow to level 2 and 3 (apartments and towers, offices and skyscrapers).
- **Money:** taxes come in every month, and roads and services cost upkeep. 9% tax is neutral. Going higher earns more but slows growth.
- **Upgrades:** tap anything with Inspect and press *Upgrade*, or pick the Upgrade tool (`U`) and tap. With the tool, drag to upgrade everything in a rectangle, such as a stretch of street.

### Upgrades

| What | Steps | What you get |
| --- | --- | --- |
| Roads | Street → Avenue ($40 a tile, $110 a bridge) → Boulevard ($90, $240) | Zones get road access from further away (3, 4, then 5 tiles). Nearby land is worth more. Traffic fumes drop to 70% and then 45%. Cars drive faster. Upkeep rises. Avenues get trees, lamps and a double yellow line. Boulevards get a planted median and tree-lined paving. *Whole street* in the Inspect panel upgrades the whole straight road in one go. |
| Homes, shops, industry | Empty lot → level 1 → 2 → 3 | Build up now instead of waiting for demand. The lot needs a road and power. A level you paid for is kept when demand or land value dips. |
| Coal plant | Twin boilers → Clean-coal scrubbers | 900 → 1,300 → 1,700 MW, and less pollution |
| Wind turbine | Taller tower → Giant rotor | 90 → 130 → 180 MW |
| Park | Playground → Fountain garden | Wider reach and a bigger land value boost |
| School | New storey → High school campus | Reach 9 → 11 → 13 tiles |
| Capitol | Grand plaza → Golden dome | More land value and more approval |

Undo (`Ctrl`+`Z`) takes an upgrade back and refunds it. Bulldozing an upgraded building and building again starts from scratch.
- **Day and night:** a day passes in about five minutes at normal speed. Views (`V`) has *Day and night*, *Always day* and *Always night*. `N` switches between them.
- **Map views** (`V`) tint the map to show the power grid, pollution or land value.
- The city saves itself in the browser every game year. You can also save from the city menu.

### Politics

The **Office** panel (`O`, or click Approval in the top bar) shows your approval rating and what drives it:

- **Lowers approval:** taxes above 9%, unemployment, power cuts, pollution at home, debt.
- **Raises approval:** taxes below 9%, nice neighbourhoods, parks and schools near homes, a healthy budget, a growing city.

Elections are held in November:

| Office | Re-election | How to get it | Perks |
| --- | --- | --- | --- |
| Mayor | Years 4, 8, 12… | You start here | — |
| Governor | Years 2, 6, 10… | Run from the Office panel with 2,000 people and 55% approval | Monthly state grant; set a regional policy |
| President | Years 4, 8, 12… | Run as Governor with 8,000 people and 60% approval | Federal funding; build the Capitol (`C`) |

In September a named rival starts campaigning on your weakest issue. As Mayor, your vote share follows your approval. Races for Governor and President also count population, highways and endorsements from neighbours.

- **Losing re-election as Mayor:** you can start a new city, or stay on with approval reset to 50%.
- **Losing a higher office:** you go back to being Mayor.

The regional policies are:

- **Road fund:** half-price road upkeep.
- **Clean air act:** 20% less pollution.
- **Industrial zones:** more industry demand.
- **Tourism drive:** more shop demand.

### Regions and friends

The **Region** panel (`G`) shows your neighbours. They also appear as small cities floating around your map.

- **Offline (solo):** four computer-run towns grow next to you. They offer power deals when one of you runs short, back you for Governor once you are friends, and may send money when you are in debt.
- **Online:** press *Create online region* and share the code (for example `MAPLE-RIVER-482`). Friends press *Join* and enter it. Each player's city becomes a neighbour of everyone else's.

With any neighbour you can:

- **Build a highway.** It costs $1,500 plus $25 a month. A highway brings trade income and lets workers commute both ways, which lifts demand for homes and industry.
- **Sell or buy power** at $0.50 per MW a month. Power you import feeds your biggest grid.
- **Send a gift** of $500 or $2,000, or **endorse** a friend for Governor.
- **Chat** with the region (online only).

An online region has one Governor, and their policy applies to every city in it.

When the connection drops, the game keeps going on the last thing it heard from the region. Your own changes are queued and sent once you are back online. The status pill in the Region panel says when you are offline.

**Where online regions live:**

- **Self-hosted:** run `npm start` and share the server address. Players of the Android app enter that address in the Region panel. The server keeps regions in `server/data.json`; set `DATA_FILE` to put it somewhere else. Anyone who knows a region code can join it, so share codes like an invitation. Served this way, the game can also be installed as an app and opened with no connection.
- **Claude artifact:** the published game page uses the artifact's shared storage. Friends open the same link. They need Contributor or Editor access to take part; with view-only access they can watch but not play.

## Controls

| Action | Mouse / keyboard | Touch |
| --- | --- | --- |
| Pick a tool | `1`–`0`, `U` (Upgrade) or the toolbar | Tap the toolbar |
| Upgrade something | Click it with Inspect, then *Upgrade*; or `U` and click | Tap it, then *Upgrade*; or pick Upgrade and tap |
| Build | Click or drag | Drag with one finger |
| Move the camera | `WASD`, arrow keys, middle-drag, or drag with Inspect | Two-finger drag |
| Rotate | Right-drag or `Q` / `E` | Two-finger twist |
| Zoom | Scroll or `R` / `F` | Pinch |
| Pause | `P` | Pause button |
| Office / Region / Budget / Views | `O` / `G` / `B` / `V` | Top bar buttons |
| Day and night | `N` | Views panel |
| Undo | `Ctrl`+`Z` | Undo button |
| Cancel / close | `Esc` | |

## Code map

| File | What it does |
| --- | --- |
| `src/config.js` | Map size, costs, building stats, tool list |
| `src/world.js` | Tile data, terrain generation, edit and upgrade plans, undo, save/load |
| `src/sim.js` | Road access, power grid, pollution, land value, demand, growth, budget |
| `src/politics.js` | Approval, elections, offices, perks and policies |
| `src/region/region.js` | Neighbours, highways, power deals, gifts, chat, governor; computer towns for solo play |
| `src/region/store.js` | Online storage (artifact `db` or the WebSocket server) with an offline outbox |
| `src/daynight.js` | Sun and moon, sky colours, stars, and the night-light shader patch |
| `src/names.js` | Random town, person and region-code names |
| `src/starter.js` | Builds the starter town and lets it grow for a while |
| `src/render/models.js` | Procedural buildings, trees, cars, lamps, Capitol |
| `src/render/houses.js` | The six house styles and their lots, each with a light version for distant views |
| `src/render/kit.js`, `surfaces.js` | Geometry kit with material tags; shader patterns for brick, siding, shingles, windows, lawn... |
| `src/render/view.js` | Keeps the 3D scene in step with the world |
| `src/render/neighbors.js` | Neighbour cities as floating islands with highways and labels |
| `src/render/traffic.js`, `smoke.js` | Cars and chimney smoke |
| `src/controls.js`, `input.js`, `tools.js` | Camera, pointer/keyboard handling, build tools |
| `src/ui.js`, `style.css` | HUD, panels and dialogs |
| `server/index.mjs` | Static file server and region document store over WebSocket |
| `public/` | App manifest, icons and offline service worker (copied into `dist/`) |
| `scripts/logo.mjs` | Draws the logo (an isometric city tile) and writes every icon: `public/icon.svg` and PNGs, the page's mark, the Android adaptive and themed icons, the iOS icon |
| `src/rotate.js` | Asks for landscape in a phone browser held upright |
| `android/`, `scripts/apk.mjs` | Android app: a full-screen WebView around the built game |
| `ios/`, `scripts/ipa.mjs` | iPhone/iPad app: a SwiftUI shell with a WebKit view (XcodeGen spec) |
| `scripts/app-web.mjs`, `apps/fonts/` | Packs the built game with its fonts for both apps |

Checks:

- `npm run check` runs the simulation for a few game years with no browser, and prints population, money and demand. Use it to check balance changes.
- `npm run check:politics` plays a city through several election cycles against the computer towns.
- `npm run check:upgrades` tests upgrades: costs, road reach, power, paid-for levels, undo, and saves.
