# Changelog

All notable changes to SSBuildPro are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
