# SSBuildPro

## For users

Download [`release/SSBuildPro.html`](release/SSBuildPro.html) and double-click it. The file opens offline in Chrome, Edge, or Firefox. No install and no web server.

On a phone, the model fills the screen. The building size and live takeoff sit on a handle at the bottom; tap or swipe it to open settings. One finger orbits the model, a pinch zooms, and two fingers pan. Drawings fit the width of the screen and pinch to zoom. The same gestures work in the downloaded file.

SSBuildPro is a static configurator for a small steel building: the 3D frame, a structure list, a sheeting and trim list, and 2D shop drawings. Version 0.5.0.

The frame is a round-pipe building. Each main leg is four 2-1/2" OD x 11ga pipes ganged into a column about 10" deep, on an 8" x 7-1/2" base plate. The roof is a 10" truss with a rounded eave, where bent tubes sleeve into the column pipes and the chords. Only the 2:12 pitch is taken from a frame drawing. 4:12 is offered with those same member sizes marked unverified.

## For developers

The source page (`index.html`) is an ES module, so open it through a static server (a browser will block module imports from a `file://` URL). From this directory:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080/`. `npm test` runs the quantity and drawing checks with Node, including a check that `release/SSBuildPro.html` has no external `src` or `href` URLs. Python with `ezdxf` is used to confirm the DXF file parses. There is no package install for the app itself.

```bash
npm test
```

`npm run build` (esbuild, a dev dependency) writes `release/SSBuildPro.html` and the Netlify folder `site/`. The release file is the one users double-click: it inlines the stylesheet and a classic script bundle of the app modules, three.js, OrbitControls, jsPDF, and svg2pdf, with no CDN and no other files. `site/` is the same app plus `manifest.webmanifest`, icons, and a service worker so a hosted copy can be added to a phone home screen. `netlify.toml` publishes `site/`. The release file does not register the service worker and does not ask for a passcode.

## Hosted version

The Netlify site asks for a location code. Set `SSBP_USERS` in the site's Netlify environment variables, with a scope that includes Functions so the edge function can read it. The value looks like `CODE=Location Name;CODE=Location Name`. Codes are 5 or 6 letters or digits. Do not put real codes or names in the repo, in `netlify.toml`, or in the page. If `SSBP_USERS` is missing or empty, the site shows "Site not configured" and does not serve the app.

A correct code sets an HttpOnly cookie for about 30 days. The cookie is signed with `SSBP_COOKIE_KEY` when that variable is set, and otherwise with the text of `SSBP_USERS`, so editing the list signs everyone out. Removing one code locks that location out on the next request even if the signing key stays the same. The old `SSBP_PASSCODE` variable is no longer used.

Signed-in people can use Send to Skylar. That posts the building to the Netlify Form named `send-to-skylar`. In the Netlify UI, turn on form detection if it is off. The function in `netlify/functions/` emails that submission when `RESEND_API_KEY` and `SSBP_NOTIFY_TO` are set on the site (Functions scope). Leave both unset and the form is still saved; nothing in the repo is a key or a recipient. The downloaded file has no login; Send there says it is only on the web version.

```bash
npm install
npm run build
```

A later Android wrapper can load this same folder in a WebView. Keep serving the files over HTTP, or allow the WebView to load local modules. Nothing here calls a paid API or needs a credential.

## Where the specs live

All member sizes and the pitch table are in [`specs.js`](specs.js). Panel profiles, colors, doors, and trim names are in [`src/catalog.js`](src/catalog.js). On-screen colors are approximate. Standing seam coverage is 16 in and the seam is 1 in. A Rib Panel roof at 2:12 shows that the manufacturer recommends 3:12 minimum; 2:12 stays selectable.

- `2:12` is the verified frame. Confirmed heights on a 24 ft span: 17'-0" at the top of the straight pipe, 18'-6" at the eave, 20'-6" at the peak.
- Purlins are confirmed at 2'-6" on center. Truss webs are confirmed at 24" maximum along the chord. The four rows of 4-1/2" horizontal bracing are the wall girts.
- The 12" sleeve at each end of a bent eave tube is provisional.
- `4:12` and `10:12` reuse the 2:12 sizes and are marked `unverified, awaiting drawing`. Choosing either one shows a specs-unverified badge and the pitch button says sizes are not confirmed.

Quantity rules live in [`takeoff.js`](takeoff.js). The 3D view and the 2D sheets both draw that model.

## Drawings

The **2D Drawings** tab prints six orthographic sheets: column layout, both sidewall elevations, both end-wall elevations, and the typical frame section. Each sheet can be saved as SVG or DXF. **Download PDF** writes all six sheets into one file with the vendored jsPDF and svg2pdf builds (MIT, under `vendor/jspdf/` and `vendor/svg2pdf/`). No drawing library is loaded from a CDN.

## three.js

three.js **r170** (0.170.0) is vendored, not loaded from a CDN:

- `vendor/three/three.module.js`
- `vendor/three/addons/controls/OrbitControls.js`
- `vendor/three/LICENSE` (MIT, copyright 2010–2024 three.js authors)

The files were saved from the jsDelivr copy of the `three@0.170.0` package. Vendoring keeps the page usable offline.

## What you can change

Width (12 ft to 60 ft), length, eave height, overhang, pitch (2:12, 4:12, or 10:12), roof and wall panel profiles, finish, panel gauge (29ga or 26ga), colors, and extra doors. Main frames are spaced evenly and never more than 12 ft apart (`ceil(length / 12)` bays). A 65 ft building is 6 bays at 10'-10".

URL parameters: `view` (`iso`, `xray`, `gable`, `eave`, `top`, `roof`, `panel`), `xray=1`, `pitch` (`2`, `4`, `10`, or `2:12`, `4:12`, `10:12`), `cutlist=1`, `mode=2d`, `sheet` (`plan`, `sidewall-left`, `sidewall-right`, `endwall-front`, `endwall-rear`, `frame`), `gauge=26`, `width`, `length`, `eave`, `overhang`, `doors=1`.

## Tests

`tests/takeoff.test.js` checks bay count, the 5-purlin reference, girt rows, the 24 x 65 frame counts, that the structure list and the sheeting list partition every row, that gauge changes only sheeting and trim labels, that plan bay dimensions match the model, and that a frame-section DXF parses in ezdxf. `tests/release.test.js` checks that the committed single-file build does not point at any external `src` or `href`.
