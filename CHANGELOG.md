# Changelog

All notable changes to Steel Building Configurator are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## 0.1.0 - 2026-12-10

### Added

- Static configurator that opens from `index.html` with no build step. three.js r170 is vendored under `vendor/three/`.
- Structural specs in `specs.js`, keyed by roof pitch. 2:12 is filled from the typical frame. 4:12 reuses those member sizes and is marked unverified.
- 2:12 frame model: four-pipe main legs, 8" x 7-1/2" base plates, rounded eave haunch, 10" truss with top and bottom chords and zig-zag webs, purlins, girts, end-wall posts, door jambs, and headers.
- Pitch control limited to 2:12 and 4:12, with a visible "4:12 specs unverified" badge when 4:12 is selected.
- X-ray cutaway so the framing can be inspected from the 3/4 view, the gable, and the eave.
- Shop cut list for column pipes, bent eave tubes, truss chords and webs, purlins, girts, end-wall posts, headers, base plates, anchors, sheeting, and trim, with copy and CSV export.
- Unit tests for bay count, purlin count, and girt count. A 24 x 65 building is 6 bays.
