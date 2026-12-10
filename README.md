# Steel Building Configurator

A static 3D configurator for a small steel building: main frames, purlins, girts, end-wall posts, sheeting, trim, and a shop cut list with CSV export. Version 0.1.0 is the first milestone. The working title is Steel Building Configurator.

The frame is a round-pipe building. Each main leg is four 2-1/2" OD x 11ga pipes ganged into a column about 10" deep, on an 8" x 7-1/2" base plate. The roof is a 10" truss with a rounded eave, where bent tubes sleeve into the column pipes and the chords. Only the 2:12 pitch is taken from a frame drawing. 4:12 is offered with those same member sizes marked unverified.

## Run it

No build step and no install. The page is an ES module, so open it through a static server (a browser will block module imports from a `file://` URL). From this directory:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080/`. `npm test` runs the quantity checks with Node. There is no package install; `package.json` only marks the project as a module and points `npm test` at the test file.

```bash
npm test
```

A later Android wrapper can load this same folder in a WebView. Keep serving the files over HTTP, or allow the WebView to load local modules. Nothing here calls a paid API or needs a credential.

## Where the specs live

All member sizes and the pitch table are in [`specs.js`](specs.js).

- `2:12` is the verified frame: 17'-0" straight column, 18'-6" eave, 20'-6" peak on a 24 ft span.
- `4:12` reuses those sizes and is marked `unverified, awaiting drawing`. Choosing it shows a **4:12 specs unverified** badge. The roof geometry does get steeper; only the member sizes are placeholders.

Quantity rules (bay count, purlin count, girt count, cut lengths) are in [`takeoff.js`](takeoff.js). The viewer draws that model; it does not keep a second set of sizes. Assumptions that are not on the drawing are commented next to the numbers they affect, and the cut list prints a short version of them.

## three.js

three.js **r170** (0.170.0) is vendored, not loaded from a CDN:

- `vendor/three/three.module.js`
- `vendor/three/addons/controls/OrbitControls.js`
- `vendor/three/LICENSE` (MIT, copyright 2010–2024 three.js authors)

The files were saved from the jsDelivr copy of the `three@0.170.0` package. Vendoring keeps the page usable offline, which matters for an APK that should not depend on a network at startup.

## What you can change

Width, length, eave height, overhang, pitch (2:12 or 4:12), panel profile, and colors. Main frames are spaced evenly and never more than 12 ft apart (`ceil(length / 12)` bays). A 65 ft building is 6 bays at 10'-10".

URL parameters, for a direct view: `view` (`iso`, `xray`, `gable`, `eave`, `top`), `xray=1`, `pitch=4`, `cutlist=1`, `width`, `length`, `eave`, `overhang`, `doors=1`.

## Tests

`tests/takeoff.test.js` checks bay count, the 5-purlin reference, girt rows, the 24 x 65 frame counts, and that 4:12 stays flagged unverified.
