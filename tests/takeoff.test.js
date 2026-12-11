import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { buildSheet, sheetToSvg } from "../drawings.js";
import { toDxf } from "../dxf.js";
import { APP, PITCHES, SHEATHING } from "../specs.js";
import {
  bayCount,
  computeBuilding,
  formatFeet,
  girtLayout,
  purlinLayout,
  rowsToCsv,
  sheetingRows,
  slopeLengthFt,
  structureRows,
  summaryLine,
} from "../takeoff.js";

const root = join(import.meta.dirname, "..");

test("24 x 65 is 6 bays at 10'-10\"", () => {
  assert.equal(bayCount(65), 6);
  assert.equal(formatFeet(65 / 6), "10'-10\"");
});

test("bay count is ceil(length / 12) and at least 1", () => {
  assert.equal(bayCount(12), 1);
  assert.equal(bayCount(12.01), 2);
  assert.equal(bayCount(24), 2);
  assert.equal(bayCount(36), 3);
  assert.equal(bayCount(48), 4);
  assert.equal(bayCount(0), 1);
});

test("24 ft at 2:12 has 5 purlins per side at 2'-6\"", () => {
  const slope = slopeLengthFt(24, 2, 12);
  assert.ok(slope > 12.1 && slope < 12.2, `slope ${slope}`);
  const layout = purlinLayout(slope, 2.5);
  assert.equal(layout.count, 5);
  assert.equal(layout.spacingFt, 2.5);
  assertGaps(slope, layout.positionsFt, 2.5);
});

test("purlin spacing never exceeds 2'-6\" as the building gets wider", () => {
  for (const width of [20, 24, 30, 36, 48, 60]) {
    for (const rise of [2, 4]) {
      const slope = slopeLengthFt(width, rise, 12);
      const layout = purlinLayout(slope, 2.5);
      assert.ok(layout.count >= 1, `${width} @ ${rise}`);
      assertGaps(slope, layout.positionsFt, 2.5);
      if (layout.count >= 2) assert.ok(layout.spacingFt <= 2.5 + 1e-9);
    }
  }
});

test("18'-6\" eave has 4 girt rows at about 45\"", () => {
  const girts = girtLayout(18.5, 45 / 12);
  assert.equal(girts.rows, 4);
  assert.ok(girts.spacingFt * 12 <= 45 + 1e-6);
  assert.ok(girts.spacingFt * 12 > 40);
  assert.equal(girts.elevationsFt.length, 4);
});

test("shorter wall still keeps girt spacing at or under 45\"", () => {
  const girts = girtLayout(10, 45 / 12);
  assert.equal(girts.rows, 2);
  assert.ok(girts.spacingFt * 12 <= 45 + 1e-6);
});

test("reference 24 x 65 x 18'-6\" at 2:12 matches the frame heights and counts", () => {
  const b = computeBuilding({
    widthFt: 24,
    lengthFt: 65,
    eaveFt: 18.5,
    pitchId: "2:12",
    overhangFt: 1,
  });

  assert.equal(b.verified, true);
  assert.equal(b.peakFt, 20.5);
  assert.equal(b.straightFt, 17);
  assert.equal(b.bays, 6);
  assert.equal(b.frames, 7);
  assert.ok(b.bendRiseFt > 1.5 && b.bendRiseFt < 2, `haunch rise ${b.bendRiseFt}`);

  const columns = row(b, "Main column pipe");
  assert.equal(columns.qty, 7 * 2 * 4);
  assert.equal(formatFeet(columns.cutFt), "17'-0\"");

  assert.equal(row(b, "Main leg anchor").qty, 56);
  assert.equal(row(b, "Main leg base plate").qty, 14);

  assert.equal(b.purlins.count, 5);
  assert.equal(row(b, "Roof purlin").qty, 5 * 2 * 6);
  assert.equal(formatFeet(row(b, "Roof purlin").cutFt), "10'-10\"");

  assert.equal(b.sideGirts.rows, 4);
  assert.ok(row(b, "Wall girt").qty > 0);

  // Haunch lands on the chord line it is supposed to meet.
  const top = b.pipes.find((p) => p.role === "top");
  const bottom = b.pipes.find((p) => p.role === "bottom");
  assert.ok(Math.abs(top.endY - (b.peakFt - b.pitchPerFt * top.endX)) < 0.02);
  assert.ok(Math.abs(bottom.endY - (b.peakFt - b.lowerFt - b.pitchPerFt * bottom.endX)) < 0.02);
  assert.ok(b.topChordFt > 8 && b.topChordFt < 12);
  assert.ok(b.bottomChordFt > 8 && b.bottomChordFt < 13);
  assert.equal(b.webPanels, Math.ceil(b.topChordFt / 2 - 1e-9));
  assert.ok(b.webPanels >= 4 && b.webPanels <= 8);

  assert.equal(qtyOf(b, "Bent eave tube, top chord"), 28);
  assert.equal(qtyOf(b, "Bent eave tube, bottom chord"), 28);
  assert.equal(qtyOf(b, "Truss top chord"), 28);
  assert.equal(qtyOf(b, "Truss bottom chord"), 28);
  const bentTop = row(b, "Bent eave tube, top chord");
  const bentBot = row(b, "Bent eave tube, bottom chord");
  assert.ok(bentTop.cutFt > bentBot.cutFt);

  // Front overhead uses the two end-wall posts as jambs. Rear walk door adds two jambs.
  const front = b.endWalls.find((w) => w.wall === "front");
  const rear = b.endWalls.find((w) => w.wall === "rear");
  assert.equal(front.posts.length, 2);
  assert.ok(front.posts.every((p) => p.role === "end-wall"));
  assert.equal(rear.posts.filter((p) => p.role === "end-wall").length, 2);
  assert.equal(rear.posts.filter((p) => p.role === "door-jamb").length, 2);
  assert.equal(row(b, "End-wall post anchor").qty, 4 * 2);
  assert.equal(row(b, "Door jamb anchor").qty, 2 * 2);
  assert.equal(b.headers.length, 4);

  const frontDoor = b.openings.find((o) => o.id === "front-overhead");
  assert.equal(frontDoor.widthFt, 14);
  assert.equal(frontDoor.heightFt, 16);
});

test("4:12 reuses 2:12 member sizes and is marked unverified", () => {
  assert.equal(PITCHES["4:12"].verified, false);
  assert.match(PITCHES["4:12"].status, /unverified/i);
  assert.equal(PITCHES["4:12"].badge, "4:12 specs unverified");
  assert.equal(PITCHES["4:12"].members.pipe.odIn, PITCHES["2:12"].members.pipe.odIn);
  assert.equal(PITCHES["4:12"].members.column.pipesPerLeg, 4);
  assert.equal(PITCHES["4:12"].members.truss.depthOutToOutIn, 10);

  const b = computeBuilding({
    widthFt: 24,
    lengthFt: 65,
    eaveFt: 18.5,
    pitchId: "4:12",
  });
  assert.equal(b.verified, false);
  assert.equal(b.peakFt, 22.5);
  assert.equal(b.straightFt, 17);
  // The 2'-0" haunch limit is a 2:12 detail. On the steeper placeholder
  // roof the same 1'-6" drop meets the chord higher; that rise is not confirmed.
  assert.ok(b.bendRiseFt > 1);
  assert.match(row(b, "Main column pipe").note, /unverified/i);
  // Steeper slope is longer, so the purlin count can rise. Spacing still holds.
  assertGaps(b.slopeFt, b.purlins.positionsFt, 2.5);
});

test("10:12 reuses 2:12 member sizes and is marked unverified", () => {
  assert.equal(PITCHES["10:12"].rise, 10);
  assert.equal(PITCHES["10:12"].run, 12);
  assert.equal(PITCHES["10:12"].verified, false);
  assert.match(PITCHES["10:12"].status, /unverified/i);
  assert.equal(PITCHES["10:12"].badge, "10:12 specs unverified");
  assert.equal(PITCHES["10:12"].members.pipe.odIn, PITCHES["2:12"].members.pipe.odIn);

  const b = computeBuilding({
    widthFt: 24,
    lengthFt: 65,
    eaveFt: 18.5,
    overhangFt: 1,
    pitchId: "10:12",
  });
  assert.equal(b.peakFt, 18.5 + 12 * (10 / 12));
  assert.equal(b.slopeFt, slopeLengthFt(24, 10, 12));
  assert.ok(b.slopeFt > slopeLengthFt(24, 4, 12));
  assert.equal(b.verified, false);
  assert.equal(b.badge, "10:12 specs unverified");
  assert.ok(b.webPanelFt <= 2 + 1e-9);
  assertGaps(b.slopeFt, b.purlins.positionsFt, 2.5);
  assert.match(row(b, "Main column pipe").note, /10:12 size is unverified/i);
  assert.match(summaryLine(b), /10:12 \(unverified\)/);
  const sheets = sheetingRows(b);
  for (const name of ["Ridge cap", "Eave trim", "Gable rake trim", "Roof panel, both slopes"]) {
    assert.ok(sheets.some((item) => item.name === name), name);
  }
  assert.match(rowsToCsv(structureRows(b)), /10:12 size is unverified/);
  assert.match(rowsToCsv(sheets), /Ridge cap/);

  for (const id of ["plan", "sidewall-right", "endwall-front", "frame"]) {
    const sheet = buildSheet(b, id, { date: "2026-12-11" });
    assert.equal(sheet.width, 17);
    assert.equal(sheet.height, 11);
    for (const entity of sheet.entities) {
      const points = entity.type === "line"
        ? [[entity.x1, entity.y1], [entity.x2, entity.y2]]
        : entity.type === "text"
          ? [[entity.x, entity.y]]
          : entity.samples;
      for (const [x, y] of points) {
        assert.ok(x >= -0.05 && x <= 17.05, `${id} x ${x}`);
        assert.ok(y >= -0.05 && y <= 11.05, `${id} y ${y}`);
      }
    }
    const svg = sheetToSvg(sheet);
    assert.equal(svg.includes("NaN"), false);
    assert.match(svg, /10:12/);
  }
});

test("a 12 ft wide building works at 2:12, 4:12, and 10:12", () => {
  for (const pitchId of ["2:12", "4:12", "10:12"]) {
    const b = computeBuilding({
      widthFt: 12,
      lengthFt: 36,
      eaveFt: 18.5,
      overhangFt: 1,
      pitchId,
    });
    const rise = Number(pitchId.split(":")[0]);
    assert.equal(b.widthFt, 12);
    assert.equal(b.peakFt, 18.5 + 6 * (rise / 12));
    assert.equal(b.slopeFt, slopeLengthFt(12, rise, 12));
    assert.ok(b.webPanelFt <= 2 + 1e-9);
    assertGaps(b.slopeFt, b.purlins.positionsFt, 2.5);
    const front = b.openings.find((opening) => opening.wall === "front");
    assert.ok(front.widthFt <= b.widthFt - 2);
    assert.ok(front.centerFt - front.widthFt / 2 >= -b.halfW);
    assert.ok(front.centerFt + front.widthFt / 2 <= b.halfW);
    for (const opening of b.openings) {
      assert.ok(opening.widthFt > 0);
      assert.ok(opening.heightFt > 0);
      assert.ok(opening.heightFt < b.eaveFt);
    }
    assert.ok(sheetingRows(b).some((item) => item.name.startsWith("Roof panel")));
    assert.ok(sheetingRows(b).some((item) => item.name === "Gable rake trim"));
    const end = buildSheet(b, "endwall-front", { date: "2026-12-11" });
    const svg = sheetToSvg(end);
    assert.equal(svg.includes("NaN"), false);
    assert.match(svg, new RegExp(pitchId.replace(":", "\\:")));
  }
});

test("panel profiles use the catalog coverage widths", () => {
  assert.equal(SHEATHING.profiles.rib.coverageIn, 36);
  assert.equal(SHEATHING.profiles.rib.sheetWidthIn, 38);
  assert.equal(SHEATHING.profiles.rib.ribSpacingIn, 9);
  assert.equal(SHEATHING.profiles.batten.coverageIn, 10);
  assert.equal(SHEATHING.profiles.seam.coverageIn, 16);
  assert.equal(SHEATHING.profiles.seam.seamHeightIn, 1);
  assert.equal(SHEATHING.profiles.seam.unconfirmed, undefined);
  assert.equal(SHEATHING.profiles.seam.unconfirmedNote, undefined);
  assert.match(SHEATHING.profiles.rib.name, /Rib Panel/);
  assert.match(SHEATHING.profiles.seam.name, /Standing Seam/);
});

test("structure and sheeting lists partition every cut-list row", () => {
  const building = computeBuilding({ widthFt: 24, lengthFt: 65, eaveFt: 18.5, pitchId: "2:12" });
  const structure = structureRows(building);
  const sheeting = sheetingRows(building);
  const seen = new Set();
  for (const row of [...structure, ...sheeting]) {
    assert.equal(seen.has(row), false);
    seen.add(row);
  }
  assert.equal(seen.size, building.rows.length);
  for (const row of building.rows) assert.equal(seen.has(row), true);
  assert.ok(structure.length > 0);
  assert.ok(sheeting.length > 0);
  assert.ok(structure.some((row) => row.name === "Structural fastener"));
  assert.ok(sheeting.every((row) => ["panel", "trim", "opening", "accessory"].includes(row.section)));
  assert.ok(sheeting.some((row) => row.name === "Inside closure strip"));
  assert.ok(sheeting.some((row) => row.name === "Panel screw bag"));
  assert.ok(structure.every((row) => row.section !== "panel" && row.section !== "trim"));
});

test("panel gauge changes only sheeting and trim labels", () => {
  const base = { widthFt: 24, lengthFt: 65, eaveFt: 18.5, pitchId: "2:12" };
  const light = computeBuilding({ ...base, gauge: 29 });
  const heavy = computeBuilding({ ...base, gauge: 26 });
  assert.equal(light.gauge, 29);
  assert.equal(heavy.gauge, 26);
  assert.deepEqual(structureRows(light), structureRows(heavy));
  const labeled = (building) => sheetingRows(building).filter((row) => row.section !== "opening").map((row) => row.spec);
  const lightSpecs = labeled(light);
  const heavySpecs = labeled(heavy);
  assert.ok(lightSpecs.every((spec) => spec.includes("29ga")));
  assert.ok(heavySpecs.every((spec) => spec.includes("26ga")));
  assert.notDeepEqual(lightSpecs, heavySpecs);
  assert.deepEqual(
    sheetingRows(light).map((row) => [row.name, row.qty, row.cutFt]),
    sheetingRows(heavy).map((row) => [row.name, row.qty, row.cutFt]),
  );
});

test("plan bay dimensions match the model spacing", () => {
  const building = computeBuilding({ widthFt: 24, lengthFt: 65, eaveFt: 18.5, pitchId: "2:12" });
  const plan = buildSheet(building, "plan", { date: "2026-12-10" });
  assert.equal(plan.baySpacingFt.length, building.bays);
  for (const spacing of plan.baySpacingFt) assert.equal(spacing, building.baySpacingFt);
  const svg = sheetToSvg(plan);
  const label = formatFeet(building.baySpacingFt).replace(/"$/, "");
  const hits = svg.split(label).length - 1;
  assert.ok(hits >= building.bays, `expected ${building.bays} bay labels, found ${hits}`);
  assert.match(svg, /SSBuildPro/);
});

test("frame-section DXF parses and keeps the drawing layers", () => {
  const building = computeBuilding({ widthFt: 24, lengthFt: 65, eaveFt: 18.5, pitchId: "2:12" });
  const sheet = buildSheet(building, "frame", { date: "2026-12-10" });
  const dxf = toDxf(sheet.entities);
  const path = "/tmp/ssbuildpro-frame.dxf";
  writeFileSync(path, dxf);
  const py = spawnSync("python3", ["-c", `
import ezdxf
doc = ezdxf.readfile(${JSON.stringify(path)})
msp = doc.modelspace()
layers = {e.dxf.layer for e in msp}
missing = {"FRAME", "GIRTS", "PURLINS", "DIMS", "TEXT"} - layers
assert not missing, sorted(missing)
assert len(list(msp.query("LINE"))) > 10
assert len(list(msp.query("ARC"))) >= 4
texts = [e.dxf.text for e in msp.query("TEXT")]
assert any("SSBuildPro" in t for t in texts), texts[:8]
assert any("2'-6" in t for t in texts), [t for t in texts if "PURLIN" in t.upper()]
`], { encoding: "utf8" });
  assert.equal(py.status, 0, py.stderr || py.stdout);
  assert.equal(APP.name, "SSBuildPro");
});

test("source tree does not carry the removed product names", () => {
  const banned = [
    /porta\s*\/?\s*grace/i,
    /portagrace/i,
    /exsel/i,
    /pg[\s-]*rib/i,
    /pg[\s-]*snap/i,
    /hopkinsville/i,
    /1-888-267-6782/,
    /888-267-6782/,
    /1-800-458-3464/,
    /270-886-7351/,
    /old concord/i,
  ];
  const files = listSource(root);
  assert.ok(files.length >= 4);
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const pattern of banned) {
      assert.equal(pattern.test(text), false, `${file} matched ${pattern}`);
    }
  }
});

test("a custom roll-up is a special-order line with a size and no item code", () => {
  const base = { widthFt: 24, lengthFt: 48, eaveFt: 18.5, overhangFt: 1, pitchId: "2:12" };
  const placed = computeBuilding({ ...base, extraOpenings: [{ custom: true, wall: "left", widthFt: 11, heightFt: 14 }] });
  assert.deepEqual(placed.doorConflicts, []);
  const line = sheetingRows(placed).find((item) => item.name === "Custom roll-up door (special order)");
  assert.ok(line);
  assert.equal(line.spec, "11 ft x 14 ft");
  assert.equal(line.note.includes("Special order"), true);
  assert.equal(/\bsku\b|MINI-/i.test(`${line.spec} ${line.name}`), false);
  const wide = computeBuilding({ ...base, extraOpenings: [{ custom: true, wall: "left", widthFt: 14, heightFt: 10 }] });
  assert.match(wide.doorConflicts.join(" "), /wider than the bay/i);
  const tall = computeBuilding({ ...base, extraOpenings: [{ custom: true, wall: "left", widthFt: 8, heightFt: 20 }] });
  assert.match(tall.doorConflicts.join(" "), /taller than the eave/i);
});

test("doors, board and batten coverage, closures, and roof laps follow the catalog", () => {
  const base = { widthFt: 24, lengthFt: 65, eaveFt: 18.5, overhangFt: 1 };
  const rib = computeBuilding({ ...base, pitchId: "2:12" });
  assert.equal(rib.pitchNote, "Manufacturer recommends 3:12 minimum for this panel.");
  assert.equal(computeBuilding({ ...base, pitchId: "4:12" }).pitchNote, "");
  assert.equal(computeBuilding({ ...base, pitchId: "2:12", roofProfileId: "seam" }).pitchNote, "");
  const added = computeBuilding({ ...base, extraOpenings: [{ sku: "HM", wall: "left" }] });
  assert.deepEqual(added.doorConflicts, []);
  assert.ok(sheetingRows(added).some((item) => item.section === "opening" && item.spec === "HM"));
  assert.equal(computeBuilding({ ...base, extraOpenings: [{ sku: "NOPE", wall: "left" }] }).doorConflicts.length, 1);
  const batten = computeBuilding({ ...base, wallProfileId: "batten" });
  const ribLeft = sheetingRows(rib).find((item) => item.name === "Left eave wall panel");
  const batLeft = sheetingRows(batten).find((item) => item.name === "Left eave wall panel");
  assert.ok(batLeft.qty > ribLeft.qty);
  assert.ok(sheetingRows(batten).some((item) => item.name === "Square base angle"));
  const roofLen = 65 + 2;
  const each = Math.ceil(roofLen / 3);
  assert.equal(sheetingRows(rib).find((item) => item.name === "Inside closure strip").qty, each * 2);
  assert.equal(sheetingRows(rib).find((item) => item.name === "Outside closure strip").qty, each);
  const wide = { widthFt: 120, lengthFt: 40, eaveFt: 18.5, overhangFt: 1 };
  assert.match(sheetingRows(computeBuilding({ ...wide, pitchId: "2:12" })).find((item) => item.name.startsWith("Roof panel")).note, /9 in/);
  assert.match(sheetingRows(computeBuilding({ ...wide, pitchId: "4:12" })).find((item) => item.name.startsWith("Roof panel")).note, /6 in/);
});

function row(building, name) {
  const found = building.rows.find((r) => r.name === name);
  assert.ok(found, `missing row ${name}`);
  return found;
}

function qtyOf(building, name) {
  return building.rows.filter((r) => r.name === name).reduce((sum, r) => sum + r.qty, 0);
}

function assertGaps(slope, positions, maxSpacing) {
  const pts = [0, ...positions, slope];
  for (let i = 1; i < pts.length; i++) {
    const gap = pts[i] - pts[i - 1];
    assert.ok(gap <= maxSpacing + 1e-6, `gap ${gap} exceeds ${maxSpacing}`);
    assert.ok(gap > 0.05, `gap ${gap} collapsed`);
  }
}

function listSource(dir) {
  const skip = new Set(["node_modules", "vendor", ".git"]);
  const out = [];
  for (const entry of readdirSync(dir)) {
    if (skip.has(entry) || entry === "tests") continue;
    const path = join(dir, entry);
    const info = statSync(path);
    if (info.isDirectory()) out.push(...listSource(path));
    else if (/\.(js|html|md|json|css)$/.test(entry)) out.push(path);
  }
  return out;
}
