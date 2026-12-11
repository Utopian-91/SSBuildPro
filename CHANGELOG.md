# Changelog

All notable changes to SSBuildPro are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## 0.5.2 - 2026-12-11

### Added

- A 10:12 roof pitch. Member sizes are copies of the 2:12 frame and are marked not confirmed, the same way 4:12 is.
- Building width can be as narrow as 12 ft.

## 0.5.1 - 2026-12-11

### Changed

- Standing seam coverage is 16 in and the seam is 1 in tall. Those sizes are confirmed.
- Roof paint reads as even metal. The panel profile stays in the normal map, and a crinkle finish stays a fine, even texture.
- The eave shadow runs the full length of each wall. The shadow map is fitted to the building.

### Added

- A custom roll-up door for special orders. Width and height are whole feet and have to fit the bay and the eave. The list shows the size and does not assign an item code.

### Removed

- Roof skylight panels.

## 0.5.0 - 2026-12-11

### Added

- Roof, wall, and trim each have a panel profile, finish, and color. The catalog is `src/catalog.js`: Rib Panel (36 in coverage), Standing Seam (snap lock, 16 in coverage, 1 in seam), and Board & Batten (walls only). Standing Seam and Board & Batten can be smooth or crinkle.
- Doors from the product list can be added on any wall. They show in the 3D view and the 2D drawings, and they are line items on the sheeting list. A door that does not fit an open bay is reported instead of overlapping a post or another opening.
- The sheeting list includes the trim a plain building needs, closure strips, door trim, and an estimated screw-bag count (one bag per 100 ft of panel). A roof run over 45 ft adds an end lap.
- Choosing a Rib Panel roof at 2:12 shows a note that the manufacturer recommends 3:12 minimum. The 2:12 option stays available.
- A Netlify function emails each `send-to-skylar` submission when `RESEND_API_KEY` and `SSBP_NOTIFY_TO` are set. If either is missing, the submission is still saved.

## 0.4.0 - 2026-12-11

### Added

- Hosted sign-in uses location codes from `SSBP_USERS` instead of one shared passcode. The header shows the signed-in location, and Send to Skylar posts that shop's building through the Netlify Form `send-to-skylar`.

### Removed

- `SSBP_PASSCODE`.

## 0.3.2 - 2026-12-11

### Fixed

- End-wall framing no longer shows through the gable sheeting. The sheets sit outside the girts with a small gap, the end frames and their base plates are tucked inside that plane, and the gable sheet stops under the roof. Sidewall and roof steel are held to the same envelope.

## 0.3.1 - 2026-12-11

### Added

- Hosted Netlify copies ask for a passcode before serving the app. The code is the `SSBP_PASSCODE` environment variable in Netlify, not a value in the repo. A missing variable fails closed. The downloaded `release/SSBuildPro.html` file is not gated.

### Fixed

- Netlify deploy: the edge-function directory is `edge_functions` under `[build]`, and the passcode helper lives in `netlify/lib/` so Netlify does not treat it as a function.

## 0.3.0 - 2026-12-11

### Added

- Phone layout below 820px. The model fills the screen, and building size plus the live takeoff sit on a bottom-sheet handle. Tap or swipe the handle for settings. View buttons and the 3D/2D tabs are sized for fingers.
- Touch on the 3D view: one finger orbits, pinch zooms, two fingers pan. 2D sheets fit the screen width and pinch-zoom and pan. Cut-list tables scroll sideways inside the dialog.
- Web app manifest and icons so the hosted site can be added to a home screen, and an offline service worker for that hosted copy. The single-file release does not register it.
- `netlify.toml` publishes the `site/` folder written by `npm run build`.

## 0.2.1 - 2026-12-11

### Added

- Offline single-file build at `release/SSBuildPro.html`. Download it and double-click; it opens from a `file://` URL in Chrome, Edge, and Firefox with no server and no network. `npm run build` bundles the app, three.js, OrbitControls, jsPDF, svg2pdf, and the stylesheet into that one page.

## 0.2.0 - 2026-12-10

### Added

- Product name SSBuildPro on the page, the drawings, and the package.
- Separate Structure List and Sheeting & Trim List, each with its own copy button and CSV download.
- Panel gauge selector, 29ga (default) or 26ga. The gauge is part of the sheeting and trim labels.
- Structural fastener count: 2 #12 screws at each end of each purlin, girt, and header.
- 2D Drawings tab with six orthographic sheets, dimensioned in feet and inches, and a title block. Exports are per-sheet SVG, a multi-page PDF (vendored jsPDF and svg2pdf), and DXF (LINE, ARC, TEXT on layers FRAME, GIRTS, PURLINS, DIMS, TEXT).

### Changed

- Confirmed in `specs.js`: web spacing max 24" along the chord, purlins at 2'-6" on center, the four rows of 4-1/2" horizontal bracing are the wall girts, and the reference heights 17'-0" / 18'-6" / 20'-6".
- The 12" bent-eave sleeve into the leg and into the chord is marked provisional.

## 0.1.0 - 2026-12-10

### Added

- Static configurator that opens from `index.html` with no build step. three.js r170 is vendored under `vendor/three/`.
- Structural specs in `specs.js`, keyed by roof pitch. 2:12 is filled from the typical frame. 4:12 reuses those member sizes and is marked unverified.
- 2:12 frame model: four-pipe main legs, 8" x 7-1/2" base plates, rounded eave haunch, 10" truss with top and bottom chords and zig-zag webs, purlins, girts, end-wall posts, door jambs, and headers.
- Pitch control limited to 2:12 and 4:12, with a visible "4:12 specs unverified" badge when 4:12 is selected.
- X-ray cutaway so the framing can be inspected from the 3/4 view, the gable, and the eave.
- Shop cut list for column pipes, bent eave tubes, truss chords and webs, purlins, girts, end-wall posts, headers, base plates, anchors, sheeting, and trim, with copy and CSV export.
- Unit tests for bay count, purlin count, and girt count. A 24 x 65 building is 6 bays.
