/**
 * Quantity math for the steel building. No DOM and no three.js, so the
 * unit tests can run it directly. The viewer draws what this returns.
 *
 * Lengths are decimal feet. Display them with formatFeet().
 */
import {
  BATTEN_TRIM,
  CLOSURES,
  FASTENER_GUIDE,
  PANEL_MAX_FT,
  RIB_PITCH_NOTE,
  RIB_TRIM,
  doorBySku,
  endLapIn,
  profileById,
  profileFor,
} from "./src/catalog.js";
import {
  DEFAULTS,
  FRAME_SPACING,
  PITCHES,
  SHEATHING,
} from "./specs.js";

export function formatFeet(ft) {
  if (!Number.isFinite(ft)) return "—";
  const sign = ft < -1e-9 ? "-" : "";
  const totalIn = Math.round(Math.abs(ft) * 12);
  const feet = Math.floor(totalIn / 12);
  const inches = totalIn % 12;
  return `${sign}${feet}'-${inches}"`;
}

export function formatInches(inches) {
  const sign = inches < 0 ? "-" : "";
  const abs = Math.abs(inches);
  const whole = Math.floor(abs);
  const eighths = Math.round((abs - whole) * 8);
  if (eighths === 0) return `${sign}${whole}"`;
  if (eighths === 8) return `${sign}${whole + 1}"`;
  return `${sign}${whole} ${eighths}/8"`;
}

/**
 * Number of bays along the building length.
 * Frames are placed at both ends, so frame count = bays + 1.
 * Spacing = length / bays, which is <= maxBayFt.
 * 65 ft / 12 ft → ceil(5.416) = 6 bays.
 */
export function bayCount(lengthFt, maxBayFt = FRAME_SPACING.maxBayFt) {
  if (!(lengthFt > 0)) return 1;
  return Math.max(1, Math.ceil(lengthFt / maxBayFt - 1e-9));
}

export function frameCount(lengthFt, maxBayFt = FRAME_SPACING.maxBayFt) {
  return bayCount(lengthFt, maxBayFt) + 1;
}

/** Roof angle from horizontal, radians. rise/run is the pitch (2/12). */
export function roofAngle(rise, run = 12) {
  return Math.atan(rise / run);
}

/**
 * Slope length from eave to ridge along one side, not including overhang.
 * 24 ft at 2:12 → 12 / cos(atan(2/12)) ≈ 12.17 ft.
 */
export function slopeLengthFt(widthFt, rise, run = 12) {
  const theta = roofAngle(rise, run);
  return (widthFt / 2) / Math.cos(theta);
}

/**
 * Purlin lines on one slope.
 *
 * Callout on the 24 ft, 2:12 frame: "PURLINS @ 2'-6" C/C, 5 EACH SIDE".
 * steps = floor(slope / 2.5) full spaces of exactly 2'-6".
 * count = steps + 1 lines.
 * The leftover (slope - steps * 2.5) is split equally at the eave and the ridge,
 * so the on-center spacing stays 2'-6" and every gap, including the margins,
 * is <= 2'-6".
 * A line that lands within 1.5" of the eave or the ridge is dropped; those
 * supports already exist, and dropping it cannot open a gap larger than 2'-6".
 * On the reference slope that leftover is about 1.08 ft, so all 5 lines stay.
 */
export function purlinLayout(slopeFt, maxSpacingFt) {
  const steps = Math.max(0, Math.floor((slopeFt + 1e-9) / maxSpacingFt));
  const marginFt = (slopeFt - steps * maxSpacingFt) / 2;
  const raw = [];
  for (let i = 0; i <= steps; i++) raw.push(marginFt + i * maxSpacingFt);

  const positionsFt = [];
  for (let i = 0; i < raw.length; i++) {
    let d = raw[i];
    const prev = i === 0 ? 0 : raw[i - 1];
    const next = i === raw.length - 1 ? slopeFt : raw[i + 1];
    // A line sitting on the eave or the ridge is not a purlin. Drop it only
    // when the gap it leaves is still within the maximum; otherwise nudge
    // it just inside so the gap cannot grow past 2'-6".
    if (d <= 0.125) {
      if (next - 0 <= maxSpacingFt + 1e-9) continue;
      d = 0.13;
    } else if (slopeFt - d <= 0.125) {
      if (slopeFt - prev <= maxSpacingFt + 1e-9) continue;
      d = slopeFt - 0.13;
    }
    if (d > 0.05 && slopeFt - d > 0.05) positionsFt.push(d);
  }
  if (positionsFt.length === 0 && slopeFt > 1) positionsFt.push(slopeFt / 2);

  let spacingFt = maxSpacingFt;
  if (positionsFt.length >= 2) spacingFt = positionsFt[1] - positionsFt[0];
  return { count: positionsFt.length, positionsFt, spacingFt, marginFt };
}

/**
 * Girt rows between the floor and the eave. Floor and eave are not girts.
 * spaces = ceil(eave / maxSpacing), rows = spaces - 1,
 * actual spacing = eave / spaces <= maxSpacing.
 * 18.5 ft at 45" (3.75 ft): ceil(4.933) = 5 spaces, 4 rows, 44.4" apart.
 */
export function girtLayout(eaveFt, maxSpacingFt) {
  const spaces = Math.max(1, Math.ceil(eaveFt / maxSpacingFt - 1e-9));
  const rows = Math.max(0, spaces - 1);
  const spacingFt = eaveFt / spaces;
  const elevationsFt = [];
  for (let i = 1; i <= rows; i++) elevationsFt.push(spacingFt * i);
  return { rows, spaces, spacingFt, elevationsFt };
}

/**
 * Extra girt lines in the gable, between the eave and the peak.
 * A 2 ft rise (24 ft at 2:12) is shorter than 45", so it adds no row.
 */
export function gableGirtElevations(eaveFt, peakFt, maxSpacingFt) {
  const rise = peakFt - eaveFt;
  if (rise <= 0.05) return [];
  const spaces = Math.max(1, Math.ceil(rise / maxSpacingFt - 1e-9));
  if (spaces < 2) return [];
  const step = rise / spaces;
  const elevations = [];
  for (let i = 1; i < spaces; i++) elevations.push(eaveFt + step * i);
  return elevations;
}

/**
 * Circular haunch from a vertical pipe up onto a sloping chord.
 *
 * The chord line is parallel to the roof and `lowerFt` below it
 * (0 for the top chord). The pipe center is `insetFt` inboard of the
 * nominal eave (x = width/2). The arc starts dropFt below the eave line,
 * tangent to the column, and ends tangent to the chord.
 *
 * R * (cos θ - tanθ * (1 - sin θ)) = drop + tanθ * inset - lower
 */
export function solveBend({ dropFt, theta, insetFt, lowerFt = 0 }) {
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const pitch = Math.tan(theta);
  const denom = c - pitch * (1 - s);
  const rhs = dropFt + pitch * insetFt - lowerFt;
  const radiusFt = rhs / denom;
  const alpha = Math.PI / 2 - theta;
  const arcFt = radiusFt * alpha;
  const runFt = radiusFt * (1 - s);
  const riseFt = radiusFt * c;
  return { radiusFt, arcFt, runFt, riseFt, alpha, ok: radiusFt > 0.2 && riseFt > 0 };
}

/** Pieces shorter than this are the frame-to-opening clearance, not a girt. */
const MIN_CUT_FT = 0.75;

function subtractInterval(spans, cutA, cutB) {
  const next = [];
  for (const [a, b] of spans) {
    if (cutB <= a || cutA >= b) {
      next.push([a, b]);
      continue;
    }
    if (cutA > a) next.push([a, Math.min(cutA, b)]);
    if (cutB < b) next.push([Math.max(cutB, a), b]);
  }
  return next.filter(([a, b]) => b - a >= MIN_CUT_FT);
}

function uniqueSorted(values, eps = 0.08) {
  const sorted = [...values].sort((a, b) => a - b);
  const out = [];
  for (const v of sorted) {
    if (!out.length || Math.abs(v - out[out.length - 1]) > eps) out.push(v);
  }
  return out;
}

function pushRow(rows, row) {
  const sheeting = row.section === "panel" || row.section === "trim" || row.section === "opening" || row.section === "accessory";
  const list = sheeting ? "sheeting" : "structure";
  rows.push({
    totalFt: row.cutFt == null ? null : row.qty * row.cutFt,
    note: "",
    list,
    ...row,
  });
}

export function structureRows(building) {
  return building.rows.filter((row) => row.list === "structure");
}

export function sheetingRows(building) {
  return building.rows.filter((row) => row.list === "sheeting");
}

function listedGauge(profileId, gauge) {
  const profile = profileById(profileId);
  return profile.gauges.includes(gauge) ? gauge : profile.gauges[0];
}

function panelGauge(cfg) {
  const gauge = Number(cfg.gauge);
  return SHEATHING.gauges.includes(gauge) ? gauge : SHEATHING.defaultGauge;
}

/**
 * Full building model: frame geometry, openings, and cut-list rows.
 * `input` overrides DEFAULTS. Pitch comes from specs.js.
 */
export function computeBuilding(input = {}) {
  const cfg = { ...DEFAULTS, ...input };
  const pitch = PITCHES[cfg.pitchId] || PITCHES["2:12"];
  const m = pitch.members;
  const theta = roofAngle(pitch.rise, pitch.run);
  const pitchPerFt = pitch.rise / pitch.run;
  const widthFt = cfg.widthFt;
  const lengthFt = cfg.lengthFt;
  const eaveFt = cfg.eaveFt;
  const overhangFt = cfg.overhangFt;
  const halfW = widthFt / 2;
  const peakFt = eaveFt + halfW * pitchPerFt;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const bays = bayCount(lengthFt);
  const frames = bays + 1;
  const baySpacingFt = lengthFt / bays;

  const odFt = m.pipe.odIn / 12;
  const girtDepthFt = m.girt.depthIn / 12;
  const columnDepthFt = m.column.depthIn / 12;
  const trussDepthFt = m.truss.depthOutToOutIn / 12;
  // Centerline gap between the top-chord pair and the bottom-chord pair
  // when 10" is the out-to-out of the two 2-1/2" pipes.
  const chordCenterFt = trussDepthFt - odFt;
  const lowerFt = chordCenterFt / cosT;

  const dropFt = Math.min(m.bend.dropBelowEaveFt, eaveFt - 4);
  const straightFt = eaveFt - dropFt;
  const sleeveFt = m.bend.sleeveEachEndFt;

  // Pipe 0 is the outside pipe. Centers step inward by one diameter.
  const outerFaceInset = girtDepthFt;
  const pipes = [];
  for (let i = 0; i < m.column.pipesPerLeg; i++) {
    const insetFt = outerFaceInset + odFt / 2 + i * odFt;
    const xFt = halfW - insetFt;
    const role = i < m.truss.topPipes ? "top" : "bottom";
    const bend = solveBend({
      dropFt,
      theta,
      insetFt,
      lowerFt: role === "bottom" ? lowerFt : 0,
    });
    const endX = xFt - bend.runFt;
    const endY = (eaveFt - dropFt) + bend.riseFt;
    const zSign = i % 2 === 0 ? -1 : 1;
    pipes.push({
      index: i,
      role,
      zSign,
      insetFt,
      xFt,
      endX,
      endY,
      ...bend,
      developedFt: bend.arcFt + 2 * sleeveFt,
    });
  }

  const topPipes = pipes.filter((p) => p.role === "top");
  const bottomPipes = pipes.filter((p) => p.role === "bottom");
  // Chord length is the straight run from where that pipe's bend ends
  // to the ridge. Both points sit on the chord line, so length = Δx / cos θ.
  for (const p of pipes) {
    p.chordFt = p.endX / cosT;
  }

  const topChordFt = Math.min(...topPipes.map((p) => p.chordFt));
  const bottomChordFt = Math.min(...bottomPipes.map((p) => p.chordFt));
  const bendRiseFt = Math.max(...topPipes.map((p) => p.riseFt));

  const webPanels = Math.max(1, Math.ceil(topChordFt / m.truss.webMaxPanelFt - 1e-9));
  const webPanelFt = topChordFt / webPanels;
  const webCutFt = Math.hypot(webPanelFt, chordCenterFt);

  const slopeFt = slopeLengthFt(widthFt, pitch.rise, pitch.run);
  const purlins = purlinLayout(slopeFt, m.purlin.maxSpacingFt);
  const purlinPieces = purlins.count * 2 * bays;

  const girtMaxFt = m.girt.maxSpacingIn / 12;
  const sideGirts = girtLayout(eaveFt, girtMaxFt);
  const gableElevations = gableGirtElevations(eaveFt, peakFt, girtMaxFt);

  const openings = layoutOpenings({
    widthFt,
    lengthFt,
    eaveFt,
    bays,
    baySpacingFt,
    door: m.door,
  });
  const doorConflicts = [];
  for (const extra of cfg.extraOpenings || []) {
    const placed = placeOpening(openings, extra, { widthFt, lengthFt, bays, baySpacingFt, eaveFt });
    if (placed.ok) openings.push(placed.opening);
    else doorConflicts.push(placed.reason);
  }

  const endWalls = ["front", "rear"].map((wall) => {
    const wallOpenings = openings.filter((o) => o.wall === wall);
    const posts = layoutEndPosts({
      widthFt,
      openings: wallOpenings,
      peakFt,
      pitchPerFt,
      lowerFt,
      eaveFt,
    });
    return { wall, posts };
  });

  const girtSegments = layoutGirts({
    widthFt,
    lengthFt,
    halfW,
    eaveFt,
    peakFt,
    pitchPerFt,
    bays,
    baySpacingFt,
    sideElevations: sideGirts.elevationsFt,
    gableElevations,
    openings,
    endWalls,
  });

  const headers = layoutHeaders({ openings, baySpacingFt, endWalls });

  const roofProfile = profileFor(cfg.roofProfileId || cfg.profileId, "roof");
  const wallProfile = profileFor(cfg.wallProfileId || cfg.profileId, "wall");
  const profile = roofProfile;
  const gauge = panelGauge(cfg);
  const sheet = layoutSheets({
    widthFt,
    lengthFt,
    eaveFt,
    peakFt,
    pitchPerFt,
    overhangFt,
    theta,
    openings,
    roofProfile,
    wallProfile,
    pitchRise: pitch.rise,
    roofColor: cfg.roofColor,
    wallColor: cfg.wallColor,
  });
  const trims = layoutTrim({
    widthFt,
    lengthFt,
    eaveFt,
    overhangFt,
    theta,
    openings,
    trimColor: cfg.trimColor,
    wallProfile,
  });

  const rows = [];
  const unverifiedNote = pitch.verified
    ? ""
    : `${pitch.id} size is unverified — 2:12 placeholder.`;

  const legs = frames * 2;
  pushRow(rows, {
    section: "frame",
    category: "frame",
    name: "Main column pipe",
    spec: m.pipe.description,
    qty: legs * m.column.pipesPerLeg,
    cutFt: straightFt,
    note: joinNotes(
      `${m.column.pipesPerLeg} pipes × 2 legs × ${frames} frames. Straight cut is the eave height minus the ${formatFeet(dropFt)} haunch drop.`,
      unverifiedNote,
    ),
  });
  // One bent tube and one chord piece per pipe, per eave or slope.
  // Outer and inner pipes of a pair differ by a fraction of an inch, so
  // they group together when they round to the same inch and stay separate
  // when they do not.
  const perSlope = frames * 2;
  groupLinear(rows, {
    section: "frame",
    category: "frame",
    name: "Bent eave tube, top chord",
    spec: `${m.pipe.description}, bent`,
    items: topPipes.map((p) => ({ qty: perSlope, cutFt: p.developedFt })),
    note: joinNotes(
      `Arc plus a provisional ${formatFeet(sleeveFt)} sleeve into the leg and ${formatFeet(sleeveFt)} into the chord. Two tubes per eave continue into the top chord.`,
      unverifiedNote,
    ),
  });
  groupLinear(rows, {
    section: "frame",
    category: "frame",
    name: "Bent eave tube, bottom chord",
    spec: `${m.pipe.description}, bent`,
    items: bottomPipes.map((p) => ({ qty: perSlope, cutFt: p.developedFt })),
    note: joinNotes(
      `Tighter haunch into the bottom chord, with the same provisional ${formatFeet(sleeveFt)} sleeves.`,
      unverifiedNote,
    ),
  });
  groupLinear(rows, {
    section: "frame",
    category: "frame",
    name: "Truss top chord",
    spec: m.pipe.description,
    items: topPipes.map((p) => ({ qty: perSlope, cutFt: p.chordFt })),
    note: joinNotes(
      "Two pipes per slope, from the end of the haunch to the peak.",
      unverifiedNote,
    ),
  });
  groupLinear(rows, {
    section: "frame",
    category: "frame",
    name: "Truss bottom chord",
    spec: m.pipe.description,
    items: bottomPipes.map((p) => ({ qty: perSlope, cutFt: p.chordFt })),
    note: joinNotes(
      `Parallel to the top chord, ${m.truss.depthOutToOutIn}" out-to-out truss depth. The straight bottom piece can run slightly longer than the top because its haunch is tighter.`,
      unverifiedNote,
    ),
  });
  pushRow(rows, {
    section: "frame",
    category: "frame",
    name: "Truss web",
    spec: m.pipe.description,
    qty: frames * 2 * webPanels,
    cutFt: webCutFt,
    note: joinNotes(
      `${webPanels} zig-zag diagonals per slope. Panel length along the chord is ${formatFeet(webPanelFt)} (confirmed max ${formatFeet(m.truss.webMaxPanelFt)}). Centerline length, no weld allowance.`,
      unverifiedNote,
    ),
  });

  const plate = m.column.basePlate;
  pushRow(rows, {
    section: "frame",
    category: "frame",
    name: "Main leg base plate",
    spec: `${plate.lengthIn}" x ${plate.widthIn}" x ${plate.thicknessIn}" plate`,
    qty: legs,
    cutFt: null,
    note: joinNotes("One plate under each 4-pipe leg.", unverifiedNote),
  });
  pushRow(rows, {
    section: "frame",
    category: "frame",
    name: "Main leg anchor",
    spec: `${m.column.anchor.diameterIn}" dia x ${m.column.anchor.lengthIn}" ${m.column.anchor.kind}`,
    qty: legs * m.column.anchorsPerLeg,
    cutFt: null,
    note: joinNotes(
      `${m.column.anchorsPerLeg} anchors per main leg.`,
      unverifiedNote,
    ),
  });

  pushRow(rows, {
    section: "secondary",
    category: "roof",
    name: "Roof purlin",
    spec: m.purlin.description,
    qty: purlinPieces,
    cutFt: baySpacingFt,
    note: joinNotes(
      `${purlins.count} lines per side × 2 sides × ${bays} bays. Cut length is the frame spacing. Confirmed on-center spacing along the slope is ${formatFeet(purlins.spacingFt)}.`,
      unverifiedNote,
    ),
  });

  const endPostPipes = [];
  const doorJambPipes = [];
  for (const wall of endWalls) {
    for (const post of wall.posts) {
      const bucket = post.role === "door-jamb" ? doorJambPipes : endPostPipes;
      bucket.push(post);
    }
  }

  groupLinear(rows, {
    section: "secondary",
    category: "wall",
    name: "End-wall post",
    spec: `${m.pipe.description}, ${m.endPost.pipesPerPost} pipes`,
    items: endPostPipes.map((p) => ({
      qty: m.endPost.pipesPerPost,
      cutFt: p.heightFt,
    })),
    note: joinNotes(
      "Two pipes per post. Cut runs from the base plate to the underside of the bottom chord.",
      unverifiedNote,
    ),
  });
  groupLinear(rows, {
    section: "secondary",
    category: "wall",
    name: "Door jamb post",
    spec: `${m.pipe.description}, ${m.door.pipesPerJamb} pipes`,
    items: doorJambPipes.map((p) => ({
      qty: m.door.pipesPerJamb,
      cutFt: p.heightFt,
    })),
    note: joinNotes(
      "Added only beside an opening that is not already on an end-wall post or a main frame.",
      unverifiedNote,
    ),
  });

  if (endPostPipes.length) {
    const ep = m.endPost.basePlate;
    pushRow(rows, {
      section: "secondary",
      category: "wall",
      name: "End-wall post base plate",
      spec: `${ep.lengthIn}" x ${ep.widthIn}" x ${ep.thicknessIn}" plate`,
      qty: endPostPipes.length,
      cutFt: null,
      note: joinNotes(
        `${m.endPost.anchorsPerPost} anchors each, listed on the next line.`,
        unverifiedNote,
      ),
    });
    pushRow(rows, {
      section: "secondary",
      category: "wall",
      name: "End-wall post anchor",
      spec: `${m.column.anchor.diameterIn}" dia x ${m.column.anchor.lengthIn}" ${m.column.anchor.kind}`,
      qty: endPostPipes.length * m.endPost.anchorsPerPost,
      cutFt: null,
      note: joinNotes(
        `${m.endPost.anchorsPerPost} anchors per end-wall post.`,
        unverifiedNote,
      ),
    });
  }
  if (doorJambPipes.length) {
    const dp = m.door.basePlate;
    pushRow(rows, {
      section: "secondary",
      category: "wall",
      name: "Door jamb base plate",
      spec: `${dp.lengthIn}" x ${dp.widthIn}" x ${dp.thicknessIn}" plate`,
      qty: doorJambPipes.length,
      cutFt: null,
      note: unverifiedNote,
    });
    pushRow(rows, {
      section: "secondary",
      category: "wall",
      name: "Door jamb anchor",
      spec: `${m.column.anchor.diameterIn}" dia x ${m.column.anchor.lengthIn}" ${m.column.anchor.kind}`,
      qty: doorJambPipes.length * m.door.anchorsPerJamb,
      cutFt: null,
      note: joinNotes(
        `${m.door.anchorsPerJamb} anchors per door jamb post.`,
        unverifiedNote,
      ),
    });
  }

  groupLinear(rows, {
    section: "secondary",
    category: "wall",
    name: "Wall girt",
    spec: m.girt.description,
    items: girtSegments.map((g) => ({ qty: 1, cutFt: g.lengthFt })),
    note: joinNotes(
      `${sideGirts.rows} rows on the side walls at ${formatInches(sideGirts.spacingFt * 12)} on center (max ${m.girt.maxSpacingIn}"). End-wall girts are cut between posts and around openings.`,
      unverifiedNote,
    ),
  });

  groupLinear(rows, {
    section: "secondary",
    category: "wall",
    name: "Door header",
    spec: m.door.header.description,
    items: headers.map((h) => ({ qty: 1, cutFt: h.lengthFt })),
    note: joinNotes(
      "Profile is not on the drawing; counted as the girt channel. 6\" weld plate at each jamb is not a separate line.",
      unverifiedNote,
    ),
  });

  const fastenedPieces = purlinPieces + girtSegments.length + headers.length;
  pushRow(rows, {
    section: "secondary",
    category: "frame",
    name: "Structural fastener",
    spec: m.fastener.description,
    qty: fastenedPieces * m.fastener.perEnd * 2,
    cutFt: null,
    note: joinNotes(
      `${m.fastener.perEnd} screws at each end of each purlin, girt, and header (${fastenedPieces} pieces).`,
      unverifiedNote,
    ),
  });

  for (const panel of sheet.panels) {
    pushRow(rows, {
      section: "panel",
      category: panel.category,
      name: panel.name,
      spec: `${panel.profileName}, ${listedGauge(panel.profileId, gauge)}ga`,
      qty: panel.qty,
      cutFt: panel.cutFt,
      note: `${panel.color}. ${panel.note || ""}`.trim(),
    });
  }
  for (const trim of trims) {
    pushRow(rows, {
      section: "trim",
      category: trim.category,
      name: trim.name,
      spec: `${trim.spec}, ${gauge}ga panels`,
      qty: trim.sticks,
      cutFt: null,
      totalFt: trim.netFt,
      note: `${trim.color}. ${formatFeet(trim.netFt)} net run, ${SHEATHING.trim.stockLabel} stock with ${formatFeet(SHEATHING.trim.lapFt)} lap (${SHEATHING.trim.netPerStickFt}' net per stick).`,
    });
  }
  for (const opening of openings) {
    const product = opening.custom ? null : doorBySku(opening.sku);
    pushRow(rows, {
      section: "opening",
      category: "door",
      name: opening.custom ? "Custom roll-up door (special order)" : product ? product.name : opening.kind === "walk" ? "Walk door" : "Door opening",
      spec: opening.custom ? `${opening.widthFt} ft x ${opening.heightFt} ft` : product ? product.sku : `${formatFeet(opening.widthFt)} x ${formatFeet(opening.heightFt)}`,
      qty: 1,
      cutFt: null,
      note: opening.custom ? `${opening.wall} wall. Special order.` : `${opening.wall} wall.`,
    });
  }
  const roofLenFt = lengthFt + overhangFt * 2;
  const closureEach = Math.max(1, Math.ceil(roofLenFt / 3 - 1e-9));
  pushRow(rows, {
    section: "trim",
    category: "roof",
    name: CLOSURES.inside.name,
    spec: `${CLOSURES.inside.sku}, ${CLOSURES.inside.size}, ${gauge}ga`,
    qty: closureEach * 2,
    cutFt: null,
    note: "Inside closures at both eaves, one per 36 in.",
  });
  pushRow(rows, {
    section: "trim",
    category: "roof",
    name: CLOSURES.outside.name,
    spec: `${CLOSURES.outside.sku}, ${CLOSURES.outside.size}, ${gauge}ga`,
    qty: closureEach,
    cutFt: null,
    note: "Outside closures at the ridge, one per 36 in.",
  });
  const panelFeet = sheet.panels.reduce((sum, panel) => sum + panel.qty * panel.cutFt, 0);
  pushRow(rows, {
    section: "accessory",
    category: "fastener",
    name: "Panel screw bag",
    spec: `About ${FASTENER_GUIDE.bagsPer100Ft} bag per 100 ft, ${gauge}ga`,
    qty: Math.max(1, Math.ceil(panelFeet / 100)),
    cutFt: null,
    note: FASTENER_GUIDE.note,
  });

  const roofSlopeFt = (halfW + overhangFt) / cosT;
  const roofRunFt = lengthFt + overhangFt * 2;
  const roofAreaFt = roofSlopeFt * roofRunFt * 2;
  const gableArea = widthFt * (peakFt - eaveFt);
  const grossWall = 2 * eaveFt * (lengthFt + widthFt) + gableArea;
  const openingArea = openings.reduce((sum, o) => sum + o.widthFt * o.heightFt, 0);
  const trimLf = trims.reduce((sum, t) => sum + t.netFt, 0);

  return {
    input: cfg,
    pitchId: pitch.id,
    verified: pitch.verified,
    status: pitch.status,
    badge: pitch.badge || "",
    placeholderNote: pitch.placeholderNote || "",
    widthFt,
    lengthFt,
    eaveFt,
    overhangFt,
    halfW,
    theta,
    pitchPerFt,
    peakFt,
    straightFt,
    dropFt,
    bays,
    frames,
    baySpacingFt,
    slopeFt,
    odFt,
    girtDepthFt,
    columnDepthFt,
    chordCenterFt,
    lowerFt,
    bendRiseFt,
    sleeveFt,
    pipes,
    topChordFt,
    bottomChordFt,
    webPanels,
    webPanelFt,
    webCutFt,
    purlins,
    purlinPieces,
    sideGirts,
    gableElevations,
    openings,
    endWalls,
    girtSegments,
    headers,
    profile,
    roofProfile,
    wallProfile,
    doorConflicts,
    pitchNote: roofProfile.id === "rib" && pitch.rise < 3 ? RIB_PITCH_NOTE : "",
    gauge,
    rows,
    areas: {
      roofFt: roofAreaFt,
      netWallFt: Math.max(0, grossWall - openingArea),
      trimFt: trimLf,
    },
  };
}

function joinNotes(...parts) {
  return parts.filter(Boolean).join(" ");
}

/** Collapse pieces of one member into one row per distinct inch of cut length. */
function groupLinear(rows, { section, category, name, spec, items, note }) {
  if (!items.length) return;
  const groups = new Map();
  for (const item of items) {
    const inches = Math.round(item.cutFt * 12);
    const prev = groups.get(inches) || { qty: 0, cutFt: inches / 12 };
    prev.qty += item.qty;
    groups.set(inches, prev);
  }
  const ordered = [...groups.values()].sort((a, b) => b.cutFt - a.cutFt);
  ordered.forEach((g, index) => {
    pushRow(rows, {
      section,
      category,
      name,
      spec,
      qty: g.qty,
      cutFt: g.cutFt,
      note: index === 0 ? note : "",
    });
  });
}

function layoutOpenings({ widthFt, lengthFt, eaveFt, bays, baySpacingFt, door }) {
  const openings = [];
  let frontW = widthFt - door.frontPierFt * 2;
  frontW = Math.min(door.frontWidthFt, Math.max(8, frontW));
  if (frontW > widthFt - 4) frontW = Math.max(6, widthFt - 4);
  let frontH = Math.min(door.frontHeightFt, eaveFt - 2.5);
  if (frontH < 7) frontH = Math.max(6, eaveFt - 1.5);
  openings.push({
    id: "front-overhead",
    wall: "front",
    kind: "overhead",
    widthFt: frontW,
    heightFt: frontH,
    centerFt: 0,
    animates: true,
  });

  if (eaveFt >= door.walkHeightFt + 1) {
    openings.push({
      id: "rear-walk",
      wall: "rear",
      kind: "walk",
      widthFt: door.walkWidthFt,
      heightFt: door.walkHeightFt,
      centerFt: 0,
      animates: false,
    });
  }

  const sideCount = lengthFt >= 36 ? 2 : 1;
  const indexes = [];
  if (sideCount === 1) {
    indexes.push(Math.max(0, Math.floor((bays - 1) / 2)));
  } else {
    const a = Math.max(0, Math.min(bays - 1, Math.round(bays / 3) - 1));
    let b = bays - 1 - a;
    if (b === a) b = Math.min(bays - 1, a + 1);
    indexes.push(a, b);
  }
  const sideW = Math.min(door.sideWidthFt, Math.max(6, baySpacingFt - door.sideBayClearanceFt));
  const sideH = Math.min(door.sideHeightCapFt, Math.max(7, eaveFt - 2));
  indexes.forEach((bay, i) => {
    const z0 = -lengthFt / 2 + bay * baySpacingFt;
    openings.push({
      id: `side-overhead-${i + 1}`,
      wall: "right",
      kind: "overhead",
      widthFt: sideW,
      heightFt: Math.min(sideH, eaveFt - 1),
      centerFt: z0 + baySpacingFt / 2,
      bay,
      animates: true,
    });
  });
  return openings;
}

function layoutEndPosts({ widthFt, openings, peakFt, pitchPerFt, lowerFt, eaveFt }) {
  const posts = [
    { x: -widthFt / 6, role: "end-wall" },
    { x: widthFt / 6, role: "end-wall" },
  ];
  for (const post of posts) {
    for (const door of openings) {
      const left = door.centerFt - door.widthFt / 2;
      const right = door.centerFt + door.widthFt / 2;
      if (post.x > left + 0.05 && post.x < right - 0.05) {
        const distLeft = Math.abs(post.x - left);
        const distRight = Math.abs(post.x - right);
        post.x = distLeft <= distRight ? left : right;
        post.atJamb = true;
        post.doorId = door.id;
      }
    }
  }
  for (const door of openings) {
    for (const edge of [door.centerFt - door.widthFt / 2, door.centerFt + door.widthFt / 2]) {
      const taken = posts.some((p) => Math.abs(p.x - edge) < 0.2);
      if (!taken) {
        posts.push({ x: edge, role: "door-jamb", atJamb: true, doorId: door.id });
      }
    }
  }
  for (const post of posts) {
    const roofY = peakFt - pitchPerFt * Math.abs(post.x);
    const underside = roofY - lowerFt;
    post.heightFt = Math.max(eaveFt * 0.45, underside);
  }
  posts.sort((a, b) => a.x - b.x);
  return posts;
}

function layoutHeaders({ openings, baySpacingFt, endWalls }) {
  const headers = [];
  for (const door of openings) {
    if (door.wall === "right" || door.wall === "left") {
      headers.push({
        id: door.id,
        wall: door.wall,
        lengthFt: baySpacingFt,
        heightFt: door.heightFt,
        centerFt: door.centerFt,
        widthFt: door.widthFt,
      });
      continue;
    }
    const wall = endWalls.find((w) => w.wall === door.wall);
    const jambs = (wall?.posts || [])
      .filter((p) => p.doorId === door.id || (p.atJamb && Math.abs(p.x - door.centerFt) <= door.widthFt / 2 + 0.3))
      .map((p) => p.x)
      .sort((a, b) => a - b);
    const left = door.centerFt - door.widthFt / 2;
    const right = door.centerFt + door.widthFt / 2;
    const span = jambs.length >= 2 ? jambs[jambs.length - 1] - jambs[0] : right - left;
    headers.push({
      id: door.id,
      wall: door.wall,
      lengthFt: span,
      heightFt: door.heightFt,
      centerFt: door.centerFt,
      widthFt: door.widthFt,
    });
  }
  return headers;
}

function layoutGirts({
  widthFt,
  lengthFt,
  halfW,
  eaveFt,
  peakFt,
  pitchPerFt,
  bays,
  baySpacingFt,
  sideElevations,
  gableElevations,
  openings,
  endWalls,
}) {
  const segments = [];
  for (const wall of ["left", "right"]) {
    const doors = openings.filter((o) => o.wall === wall);
    for (let bay = 0; bay < bays; bay++) {
      const z0 = -lengthFt / 2 + bay * baySpacingFt;
      const z1 = z0 + baySpacingFt;
      for (const y of sideElevations) {
        let spans = [[z0, z1]];
        for (const door of doors) {
          if (y >= door.heightFt - 0.05) continue;
          const a = door.centerFt - door.widthFt / 2;
          const b = door.centerFt + door.widthFt / 2;
          spans = subtractInterval(spans, a, b);
        }
        for (const [a, b] of spans) {
          segments.push({
            wall,
            axis: "z",
            a,
            b,
            y,
            fixed: wall === "right" ? halfW : -halfW,
            lengthFt: b - a,
          });
        }
      }
    }
  }

  for (const end of endWalls) {
    const zSign = end.wall === "front" ? 1 : -1;
    const fixed = zSign * (lengthFt / 2);
    const doors = openings.filter((o) => o.wall === end.wall);
    const xs = uniqueSorted([-halfW, ...end.posts.map((p) => p.x), halfW]);
    const elevations = [...sideElevations, ...gableElevations];
    for (let i = 0; i < xs.length - 1; i++) {
      for (const y of elevations) {
        if (y >= peakFt - 0.05) continue;
        const limit = pitchPerFt > 0 ? (peakFt - y) / pitchPerFt : halfW;
        let spans = [[Math.max(xs[i], -limit), Math.min(xs[i + 1], limit)]];
        spans = spans.filter(([a, b]) => b - a >= MIN_CUT_FT);
        for (const door of doors) {
          if (y >= door.heightFt - 0.05) continue;
          spans = subtractInterval(spans, door.centerFt - door.widthFt / 2, door.centerFt + door.widthFt / 2);
        }
        for (const [a, b] of spans) {
          if (b - a < MIN_CUT_FT) continue;
          // Above the eave the segment must still sit under the roof at both ends.
          if (y > eaveFt) {
            const roofA = peakFt - pitchPerFt * Math.abs(a);
            const roofB = peakFt - pitchPerFt * Math.abs(b);
            if (roofA < y + 0.15 || roofB < y + 0.15) continue;
          }
          segments.push({
            wall: end.wall,
            axis: "x",
            a,
            b,
            y,
            fixed,
            lengthFt: b - a,
          });
        }
      }
    }
  }
  return segments;
}

function layoutSheets({
  widthFt,
  lengthFt,
  eaveFt,
  peakFt,
  pitchPerFt,
  overhangFt,
  theta,
  openings,
  roofProfile,
  wallProfile,
  pitchRise,
  roofColor,
  wallColor,
}) {
  const roofNet = roofProfile.coverageIn / 12;
  const wallNet = wallProfile.coverageIn / 12;
  const panels = [];
  let slopeFt = (widthFt / 2 + overhangFt) / Math.cos(theta);
  const roofLen = lengthFt + overhangFt * 2;
  let roofNote = "Cut length is the slope from the ridge to the eave edge, including overhang.";
  if (slopeFt > PANEL_MAX_FT) {
    const lapFt = endLapIn(pitchRise) / 12;
    slopeFt += lapFt;
    roofNote = `Run is over ${PANEL_MAX_FT} ft, so one end lap of ${endLapIn(pitchRise)} in is added. Panels ship up to ${PANEL_MAX_FT} ft; under 36 ft is preferred. Cut tolerance is 1/8 in.`;
  } else if (slopeFt > 36) {
    roofNote = "Panels ship up to 45 ft; under 36 ft is preferred. Cut tolerance is 1/8 in.";
  }
  const perSide = Math.ceil(roofLen / roofNet - 1e-9);
  panels.push({
    category: "roof",
    name: "Roof panel, both slopes",
    profileId: roofProfile.id,
    profileName: roofProfile.name,
    qty: perSide * 2,
    cutFt: slopeFt,
    color: roofColor,
    note: roofNote,
  });

  const sideDoors = openings.filter((o) => o.wall === "right");
  const leftDoors = openings.filter((o) => o.wall === "left");
  pushWallRun(panels, "Left eave wall panel", leftDoors, lengthFt, eaveFt, wallNet, wallProfile, wallColor);
  pushWallRun(panels, "Right eave wall panel", sideDoors, lengthFt, eaveFt, wallNet, wallProfile, wallColor);

  const halfPanels = Math.ceil((widthFt / 2) / wallNet - 1e-9);
  for (let i = 0; i < halfPanels; i++) {
    const dist = Math.min(widthFt / 2, (i + 1) * wallNet);
    const cutH = eaveFt + dist * pitchPerFt;
    panels.push({
      category: "wall",
      name: `Gable panel, step ${i + 1}`,
      profileId: wallProfile.id,
      profileName: wallProfile.name,
      qty: 4,
      cutFt: cutH,
      color: wallColor,
      note: "Pair-matched: both slopes of both end walls. Door openings are cut from these sheets.",
    });
  }

  return { panels, netFt: wallNet };
}

function pushWallRun(panels, name, doors, lengthFt, eaveFt, wallNet, wallProfile, wallColor) {
  if (doors.length === 0) {
    panels.push({
      category: "wall",
      name,
      profileId: wallProfile.id,
      profileName: wallProfile.name,
      qty: Math.ceil(lengthFt / wallNet - 1e-9),
      cutFt: eaveFt,
      color: wallColor,
      note: "Full height.",
    });
    return;
  }
  const solid = Math.max(0, lengthFt - doors.reduce((sum, door) => sum + door.widthFt, 0));
  if (solid > 0.2) {
    panels.push({
      category: "wall",
      name,
      profileId: wallProfile.id,
      profileName: wallProfile.name,
      qty: Math.ceil(solid / wallNet - 1e-9),
      cutFt: eaveFt,
      color: wallColor,
      note: "Full-height piers beside the doors. Counted by coverage, not nested.",
    });
  }
  for (const door of doors) {
    const hdr = eaveFt - door.heightFt;
    if (hdr > 0.2) {
      panels.push({
        category: "wall",
        name: `Door header panel (${door.id})`,
        profileId: wallProfile.id,
        profileName: wallProfile.name,
        qty: Math.ceil(door.widthFt / wallNet - 1e-9),
        cutFt: hdr,
        color: wallColor,
        note: `Above the ${formatFeet(door.widthFt)} x ${formatFeet(door.heightFt)} opening.`,
      });
    }
  }
}

function customRollup(extra) {
  const width = Number(extra.widthFt);
  const height = Number(extra.heightFt);
  const whole = (value) => Number.isFinite(value) && Math.abs(value - Math.round(value)) < 0.001;
  if (!whole(width) || !whole(height)) return { error: "Custom door width and height must be whole feet." };
  if (width < 4) return { error: "That door is too narrow." };
  if (height < 6) return { error: "That door is too short." };
  return {
    sku: "",
    name: "Custom roll-up door (special order)",
    widthFt: Math.round(width),
    heightFt: Math.round(height),
    kind: "rollup",
    custom: true,
  };
}

function placeOpening(openings, extra, box) {
  const wall = extra.wall;
  if (!["front", "rear", "left", "right"].includes(wall)) return { ok: false, reason: "Pick a wall." };
  let product = extra.custom ? customRollup(extra) : doorBySku(extra.sku);
  if (extra.custom && product && product.error) return { ok: false, reason: product.error };
  if (!product) return { ok: false, reason: "Unknown door." };
  const width = product.widthFt;
  let height = product.heightFt;
  if (extra.custom) {
    if (height > box.eaveFt - 1) return { ok: false, reason: "That door is taller than the eave." };
    if ((wall === "left" || wall === "right") && width > box.baySpacingFt - 0.5) {
      return { ok: false, reason: "That door is wider than the bay." };
    }
    if ((wall === "front" || wall === "rear") && width > box.widthFt - 4) {
      return { ok: false, reason: "That door is wider than the wall." };
    }
  } else {
    height = Math.min(product.heightFt, box.eaveFt - 0.5);
    if (height < 6) return { ok: false, reason: "The wall is too short for that door." };
  }
  const overlaps = (center) => openings.some((opening) => (
    opening.wall === wall && Math.abs(opening.centerFt - center) < (opening.widthFt + width) / 2 + 0.25
  ));
  let center = null;
  if (wall === "left" || wall === "right") {
    if (width > box.baySpacingFt - 0.5) return { ok: false, reason: "That door is wider than the bay." };
    const preferred = Number.isFinite(extra.centerFt) ? extra.centerFt : 0;
    const preferredBay = Math.max(0, Math.min(box.bays - 1, Math.round((preferred + box.lengthFt / 2) / box.baySpacingFt - 0.5)));
    const order = [...Array(box.bays).keys()].sort((a, b) => Math.abs(a - preferredBay) - Math.abs(b - preferredBay));
    for (const bay of order) {
      const candidate = -box.lengthFt / 2 + (bay + 0.5) * box.baySpacingFt;
      if (!overlaps(candidate)) {
        center = candidate;
        break;
      }
    }
    if (center == null) return { ok: false, reason: "That door overlaps another opening." };
  } else {
    const posts = [-box.widthFt / 6, box.widthFt / 6];
    const hitsPost = (candidate) => {
      const left = candidate - width / 2;
      const right = candidate + width / 2;
      return posts.some((x) => x > left + 0.15 && x < right - 0.15);
    };
    const edge = box.widthFt / 2 - width / 2 - 0.3;
    const candidates = [extra.centerFt, 0, edge, -edge].filter((value) => Number.isFinite(value));
    for (const candidate of candidates) {
      const clamped = Math.max(-box.widthFt / 2 + width / 2, Math.min(box.widthFt / 2 - width / 2, candidate));
      if (!overlaps(clamped) && !hitsPost(clamped)) {
        center = clamped;
        break;
      }
    }
    if (center == null) return { ok: false, reason: "That door overlaps a post or another opening." };
  }
  return {
    ok: true,
    opening: {
      id: `${product.custom ? "custom" : product.sku}-${wall}-${openings.filter((opening) => opening.wall === wall).length + 1}`,
      sku: product.custom ? "" : product.sku,
      custom: Boolean(product.custom),
      wall,
      kind: product.kind,
      widthFt: width,
      heightFt: height,
      centerFt: center,
      animates: product.kind !== "walk",
    },
  };
}

function layoutTrim({ widthFt, lengthFt, eaveFt, overhangFt, theta, openings, trimColor, wallProfile }) {
  const netStick = SHEATHING.trim.netPerStickFt;
  const slopeFt = (widthFt / 2 + overhangFt) / Math.cos(theta);
  const roofLen = lengthFt + overhangFt * 2;
  const doorWidthAtFloor = openings.reduce((s, o) => s + o.widthFt, 0);
  const batten = wallProfile && wallProfile.id === "batten";
  const ridge = (batten ? BATTEN_TRIM : RIB_TRIM).find((item) => item.auto === "ridge") || { name: "Ridge cap" };
  const eave = RIB_TRIM.find((item) => item.auto === "eave");
  const rake = RIB_TRIM.find((item) => item.auto === "rake");
  const corner = (batten ? BATTEN_TRIM : RIB_TRIM).find((item) => item.auto === "corners");
  const base = (batten ? BATTEN_TRIM : RIB_TRIM).find((item) => item.auto === "base");
  const items = [
    { category: "roof", name: ridge.name, spec: ridge.name, netFt: roofLen },
    { category: "roof", name: eave.name, spec: eave.name, netFt: roofLen * 2 },
    { category: "roof", name: rake.name, spec: rake.name, netFt: slopeFt * 4 },
    { category: "wall", name: corner.name, spec: corner.name, netFt: eaveFt * 4 },
    {
      category: "wall",
      name: base.name,
      spec: base.name,
      netFt: Math.max(0, 2 * (lengthFt + widthFt) - doorWidthAtFloor),
    },
    {
      category: "wall",
      name: "Door jamb trim",
      spec: "Door jamb trim",
      netFt: openings.filter((o) => o.kind === "walk" || !o.kind).reduce((s, o) => s + o.heightFt * 2 + o.widthFt, 0),
    },
    {
      category: "wall",
      name: "Overhead door adapter trim",
      spec: "Overhead door adapter trim",
      netFt: openings.filter((o) => o.kind === "rollup" || o.kind === "overhead").reduce((s, o) => s + o.heightFt * 2 + o.widthFt, 0),
    },
    {
      category: "wall",
      name: "Track door jamb trim",
      spec: "Track door jamb trim",
      netFt: openings.filter((o) => o.kind === "sliding").reduce((s, o) => s + o.heightFt * 2 + o.widthFt, 0),
    },
    { category: "wall", name: "Gable transition angle", spec: "End-wall angle", netFt: widthFt * 2 },
  ];
  return items.filter((item) => item.netFt > 0.2).map((item) => ({
    ...item,
    color: trimColor,
    sticks: Math.max(1, Math.ceil(item.netFt / netStick - 1e-9)),
  }));
}

export function rowsToCsv(rows) {
  const header = ["Section", "Category", "Member", "Spec", "Qty", "Cut length", "Total ft", "Notes"];
  const lines = [header.join(",")];
  for (const row of rows) {
    const cols = [
      row.section,
      row.category,
      csvEscape(row.name),
      csvEscape(row.spec),
      row.qty,
      row.cutFt == null ? "" : formatFeet(row.cutFt),
      row.totalFt == null ? "" : row.totalFt.toFixed(2),
      csvEscape(row.note || ""),
    ];
    lines.push(cols.join(","));
  }
  return lines.join("\n");
}

function csvEscape(value) {
  const text = String(value ?? "");
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function rowsToText(building, rows = building.rows, heading = "SSBuildPro") {
  const lines = [
    heading,
    summaryLine(building),
    "",
  ];
  let section = "";
  for (const row of rows) {
    if (row.section !== section) {
      section = row.section;
      lines.push(`=== ${section.toUpperCase()} ===`);
    }
    const cut = row.cutFt == null ? "each" : formatFeet(row.cutFt);
    const total = row.totalFt == null ? "" : ` (${row.totalFt.toFixed(1)} ft)`;
    lines.push(`${row.name} | ${row.spec} | Qty ${row.qty} @ ${cut}${total}`);
  }
  return lines.join("\n");
}

export function summaryLine(building) {
  const pitch = building.verified
    ? building.pitchId
    : `${building.pitchId} (unverified)`;
  return [
    `${formatFeet(building.widthFt)} W`,
    `${formatFeet(building.lengthFt)} L`,
    `${formatFeet(building.eaveFt)} eave`,
    pitch,
    `peak ${formatFeet(building.peakFt)}`,
    building.profile.name,
    `${building.gauge}ga`,
  ].join(" · ");
}
