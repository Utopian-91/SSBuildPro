/**
 * Orthographic shop drawings driven by the same building model as the
 * 3D view and the cut lists. Paper coordinates are inches, Y up.
 */
import { APP, PITCHES } from "./specs.js";
import { formatFeet } from "./takeoff.js";

export const SHEETS = [
  { id: "plan", number: "1", title: "Column layout" },
  { id: "sidewall-left", number: "2", title: "Left sidewall framing" },
  { id: "sidewall-right", number: "3", title: "Right sidewall framing" },
  { id: "endwall-front", number: "4", title: "Front end-wall framing" },
  { id: "endwall-rear", number: "5", title: "Rear end-wall framing" },
  { id: "frame", number: "6", title: "Typical frame section" },
];

const PAPER = { w: 17, h: 11 };
const WINDOW = { x: 0.45, y: 1.45, w: 16.1, h: 9.15 };

export function buildAllSheets(building, options = {}) {
  return SHEETS.map((sheet) => buildSheet(building, sheet.id, options));
}

export function buildSheet(building, id, options = {}) {
  const meta = SHEETS.find((sheet) => sheet.id === id);
  if (!meta) throw new Error(`Unknown sheet ${id}`);
  const date = options.date || new Date().toISOString().slice(0, 10);
  const draw = createDraw();
  let baySpacingFt = [];
  if (id === "plan") baySpacingFt = drawPlan(draw, building);
  else if (id === "sidewall-left") drawSidewall(draw, building, "left");
  else if (id === "sidewall-right") drawSidewall(draw, building, "right");
  else if (id === "endwall-front") drawEndwall(draw, building, "front");
  else if (id === "endwall-rear") drawEndwall(draw, building, "rear");
  else drawFrame(draw, building);
  titleBlock(draw, building, meta, date);
  return {
    id,
    number: meta.number,
    title: meta.title,
    width: PAPER.w,
    height: PAPER.h,
    entities: draw.entities,
    baySpacingFt,
    date,
  };
}

export function sheetToSvg(sheet) {
  const { width, height, entities } = sheet;
  const geometry = [];
  const labels = [];
  for (const entity of entities) {
    const stroke = strokeWidth(entity.layer);
    if (entity.type === "line") {
      geometry.push(
        `<line x1="${n(entity.x1)}" y1="${n(entity.y1)}" x2="${n(entity.x2)}" y2="${n(entity.y2)}" stroke-width="${stroke}"/>`,
      );
    } else if (entity.type === "arc" && entity.samples) {
      const points = entity.samples.map((point) => `${n(point[0])},${n(point[1])}`).join(" ");
      geometry.push(`<polyline points="${points}" stroke-width="${stroke}" fill="none"/>`);
    } else if (entity.type === "text") {
      const anchor = entity.anchor === "middle" ? "middle" : entity.anchor === "end" ? "end" : "start";
      labels.push(
        `<text x="${n(entity.x)}" y="${n(height - entity.y)}" font-size="${n(entity.h || 0.14)}" text-anchor="${anchor}">${escapeXml(entity.text)}</text>`,
      );
    }
  }
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="100%">`,
    `<rect width="${width}" height="${height}" fill="#ffffff"/>`,
    `<g transform="translate(0 ${height}) scale(1 -1)" fill="none" stroke="#1c1c1c" stroke-linecap="square" stroke-linejoin="miter">`,
    geometry.join(""),
    `</g>`,
    `<g fill="#1c1c1c" font-family="Arial, Helvetica, sans-serif">`,
    labels.join(""),
    `</g>`,
    `</svg>`,
  ].join("");
}

function drawPlan(draw, building) {
  const halfW = building.halfW;
  const halfL = building.lengthFt / 2;
  const baySpacingFt = [];
  const map = makeMap(
    { minX: -halfL - 10, maxX: halfL + 4, minY: -halfW - 6.5, maxY: halfW + 3 },
    WINDOW,
  );
  const pt = (z, x) => map.p(z, x);
  const box = (z0, x0, z1, x1, layer) => {
    const a = pt(z0, x0);
    const b = pt(z1, x0);
    const c = pt(z1, x1);
    const d = pt(z0, x1);
    draw.line(layer, a[0], a[1], b[0], b[1]);
    draw.line(layer, b[0], b[1], c[0], c[1]);
    draw.line(layer, c[0], c[1], d[0], d[1]);
    draw.line(layer, d[0], d[1], a[0], a[1]);
  };
  box(-halfL, -halfW, halfL, halfW, "FRAME");
  for (let i = 0; i <= building.bays; i++) {
    const z = -halfL + i * building.baySpacingFt;
    const a = pt(z, -halfW);
    const b = pt(z, halfW);
    draw.line("FRAME", a[0], a[1], b[0], b[1]);
  }
  for (let i = 0; i < building.bays; i++) {
    const z0 = -halfL + i * building.baySpacingFt;
    const z1 = z0 + building.baySpacingFt;
    baySpacingFt.push(building.baySpacingFt);
    const a = pt(z0, -halfW - 1.6);
    const b = pt(z1, -halfW - 1.6);
    dimBetween(draw, a, b, formatFeet(building.baySpacingFt));
  }
  const lengthA = pt(-halfL, -halfW - 3.2);
  const lengthB = pt(halfL, -halfW - 3.2);
  dimBetween(draw, lengthA, lengthB, formatFeet(building.lengthFt));
  const widthA = pt(-halfL - 4.5, -halfW);
  const widthB = pt(-halfL - 4.5, halfW);
  dimBetween(draw, widthA, widthB, formatFeet(building.widthFt));

  for (const end of building.endWalls) {
    const z = end.wall === "front" ? halfL : -halfL;
    for (const post of end.posts) {
      const center = pt(z, post.x);
      draw.line("FRAME", center[0] - 0.08, center[1] - 0.08, center[0] + 0.08, center[1] + 0.08);
      draw.line("FRAME", center[0] - 0.08, center[1] + 0.08, center[0] + 0.08, center[1] - 0.08);
    }
  }
  for (const opening of building.openings) {
    if (opening.wall === "front" || opening.wall === "rear") {
      const z = opening.wall === "front" ? halfL : -halfL;
      const inset = opening.wall === "front" ? -0.7 : 0.7;
      box(z, opening.centerFt - opening.widthFt / 2, z + inset, opening.centerFt + opening.widthFt / 2, "FRAME");
    } else if (opening.wall === "right" || opening.wall === "left") {
      const x = opening.wall === "right" ? halfW : -halfW;
      const inset = opening.wall === "right" ? -0.7 : 0.7;
      box(opening.centerFt - opening.widthFt / 2, x, opening.centerFt + opening.widthFt / 2, x + inset, "FRAME");
    }
  }
  const front = pt(halfL + 2.2, 0);
  const rear = pt(-halfL - 7.4, 0);
  draw.text("TEXT", front[0], front[1], "FRONT", 0.16, "middle");
  draw.text("TEXT", rear[0], rear[1], "REAR", 0.16, "middle");
  const right = pt(0, halfW + 1.8);
  const left = pt(0, -halfW - 5.2);
  draw.text("TEXT", right[0], right[1], "RIGHT", 0.14, "middle");
  draw.text("TEXT", left[0], left[1], "LEFT", 0.14, "middle");
  draw.text("TEXT", WINDOW.x, WINDOW.y + WINDOW.h - 0.2, "FRAME LINES AT MAIN FRAMES. X MARKS END-WALL POSTS. OPENINGS ARE THE DOOR BOXES.", 0.13);
  return baySpacingFt;
}

function drawSidewall(draw, building, wall) {
  const halfL = building.lengthFt / 2;
  const map = makeMap(
    { minX: -halfL - 6, maxX: halfL + 2, minY: -3.5, maxY: building.eaveFt + 1.5 },
    WINDOW,
  );
  const outlineA = map.p(-halfL, 0);
  const outlineB = map.p(halfL, 0);
  const outlineC = map.p(halfL, building.eaveFt);
  const outlineD = map.p(-halfL, building.eaveFt);
  draw.line("FRAME", outlineA[0], outlineA[1], outlineB[0], outlineB[1]);
  draw.line("FRAME", outlineB[0], outlineB[1], outlineC[0], outlineC[1]);
  draw.line("FRAME", outlineC[0], outlineC[1], outlineD[0], outlineD[1]);
  draw.line("FRAME", outlineD[0], outlineD[1], outlineA[0], outlineA[1]);
  const col = 0.42;
  for (let i = 0; i <= building.bays; i++) {
    const z = -halfL + i * building.baySpacingFt;
    const a = map.p(z - col, 0);
    const b = map.p(z + col, 0);
    const c = map.p(z + col, building.eaveFt);
    const d = map.p(z - col, building.eaveFt);
    draw.line("FRAME", a[0], a[1], b[0], b[1]);
    draw.line("FRAME", b[0], b[1], c[0], c[1]);
    draw.line("FRAME", c[0], c[1], d[0], d[1]);
    draw.line("FRAME", d[0], d[1], a[0], a[1]);
  }
  for (const girt of building.girtSegments.filter((segment) => segment.wall === wall)) {
    const a = map.p(girt.a, girt.y);
    const b = map.p(girt.b, girt.y);
    draw.line("GIRTS", a[0], a[1], b[0], b[1]);
  }
  for (const opening of building.openings.filter((item) => item.wall === wall)) {
    const z0 = opening.centerFt - opening.widthFt / 2;
    const z1 = opening.centerFt + opening.widthFt / 2;
    rectMapped(draw, map, z0, 0, z1, opening.heightFt, "FRAME");
  }
  for (const header of building.headers.filter((item) => item.wall === wall)) {
    const a = map.p(header.centerFt - header.lengthFt / 2, header.heightFt);
    const b = map.p(header.centerFt + header.lengthFt / 2, header.heightFt);
    draw.line("FRAME", a[0], a[1], b[0], b[1]);
  }
  const base = map.p(-halfL, 0);
  const eave = map.p(-halfL, building.eaveFt);
  dimBetween(draw, [base[0] - 0.45, base[1]], [eave[0] - 0.45, eave[1]], formatFeet(building.eaveFt));
  const lengthA = map.p(-halfL, -1.8);
  const lengthB = map.p(halfL, -1.8);
  dimBetween(draw, lengthA, lengthB, formatFeet(building.lengthFt));
  const spacingIn = Math.round(building.sideGirts.spacingFt * 12);
  const members = membersOf(building);
  draw.text(
    "GIRTS",
    WINDOW.x,
    WINDOW.y + WINDOW.h - 0.22,
    `${members.girt.description.toUpperCase()} @ ${spacingIn}" C/C  (${building.sideGirts.rows} ROWS)`,
    0.16,
  );
  draw.text("TEXT", WINDOW.x, WINDOW.y + 0.05, wall === "left" ? "LEFT SIDE, VIEWED FROM OUTSIDE" : "RIGHT SIDE, VIEWED FROM OUTSIDE", 0.13);
}

function drawEndwall(draw, building, wall) {
  const halfW = building.halfW;
  const map = makeMap(
    { minX: -halfW - 8, maxX: halfW + 2, minY: -3.2, maxY: building.peakFt + 1.2 },
    WINDOW,
  );
  const points = [
    [-halfW, 0],
    [halfW, 0],
    [halfW, building.eaveFt],
    [0, building.peakFt],
    [-halfW, building.eaveFt],
    [-halfW, 0],
  ];
  for (let i = 1; i < points.length; i++) {
    const a = map.p(points[i - 1][0], points[i - 1][1]);
    const b = map.p(points[i][0], points[i][1]);
    draw.line("FRAME", a[0], a[1], b[0], b[1]);
  }
  const end = building.endWalls.find((item) => item.wall === wall);
  for (const post of end.posts) {
    const a = map.p(post.x - 0.1, 0);
    const b = map.p(post.x + 0.1, 0);
    const c = map.p(post.x + 0.1, post.heightFt);
    const d = map.p(post.x - 0.1, post.heightFt);
    draw.line("FRAME", a[0], a[1], b[0], b[1]);
    draw.line("FRAME", b[0], b[1], c[0], c[1]);
    draw.line("FRAME", c[0], c[1], d[0], d[1]);
    draw.line("FRAME", d[0], d[1], a[0], a[1]);
  }
  for (const girt of building.girtSegments.filter((segment) => segment.wall === wall)) {
    const a = map.p(girt.a, girt.y);
    const b = map.p(girt.b, girt.y);
    draw.line("GIRTS", a[0], a[1], b[0], b[1]);
  }
  for (const opening of building.openings.filter((item) => item.wall === wall)) {
    rectMapped(draw, map, opening.centerFt - opening.widthFt / 2, 0, opening.centerFt + opening.widthFt / 2, opening.heightFt, "FRAME");
  }
  for (const header of building.headers.filter((item) => item.wall === wall)) {
    const a = map.p(header.centerFt - header.lengthFt / 2, header.heightFt);
    const b = map.p(header.centerFt + header.lengthFt / 2, header.heightFt);
    draw.line("FRAME", a[0], a[1], b[0], b[1]);
  }
  const xDim = map.p(-halfW, 0)[0] - 0.35;
  const ground = map.p(0, 0)[1];
  const straight = map.p(0, building.straightFt)[1];
  const eave = map.p(0, building.eaveFt)[1];
  const peak = map.p(0, building.peakFt)[1];
  dimBetween(draw, [xDim, ground], [xDim, straight], formatFeet(building.straightFt));
  dimBetween(draw, [xDim - 0.7, ground], [xDim - 0.7, eave], formatFeet(building.eaveFt));
  dimBetween(draw, [xDim - 1.4, ground], [xDim - 1.4, peak], formatFeet(building.peakFt));
  const widthA = map.p(-halfW, -1.6);
  const widthB = map.p(halfW, -1.6);
  dimBetween(draw, widthA, widthB, formatFeet(building.widthFt));
  const members = membersOf(building);
  draw.text("GIRTS", WINDOW.x, WINDOW.y + WINDOW.h - 0.22, `${members.girt.description.toUpperCase()}  ·  (2) PIPE END-WALL POSTS`, 0.15);
  draw.text("TEXT", WINDOW.x, WINDOW.y + 0.05, wall === "front" ? "FRONT END WALL" : "REAR END WALL", 0.14);
}

function drawFrame(draw, building) {
  const halfW = building.halfW;
  const map = makeMap(
    { minX: -halfW - 6, maxX: halfW + 3, minY: -2.5, maxY: building.peakFt + 2 },
    WINDOW,
  );
  for (const side of [-1, 1]) {
    for (const pipe of building.pipes) {
      const x = side * pipe.xFt;
      const base = map.p(x, 0);
      const top = map.p(x, building.straightFt);
      draw.line("FRAME", base[0], base[1], top[0], top[1]);
      const radiusFt = pipe.radiusFt;
      const alphaDeg = (pipe.alpha * 180) / Math.PI;
      if (side > 0) {
        const center = map.p(pipe.xFt - radiusFt, building.straightFt);
        draw.arc("FRAME", center[0], center[1], radiusFt * map.s, 0, alphaDeg);
      } else {
        const center = map.p(-pipe.xFt + radiusFt, building.straightFt);
        draw.arc("FRAME", center[0], center[1], radiusFt * map.s, 180 - alphaDeg, 180);
      }
      const peakY = pipe.role === "top" ? building.peakFt : building.peakFt - building.lowerFt;
      const chordA = map.p(side * pipe.endX, pipe.endY);
      const chordB = map.p(0, peakY);
      draw.line("FRAME", chordA[0], chordA[1], chordB[0], chordB[1]);
    }
  }
  const topPipe = building.pipes.find((pipe) => pipe.index === 0);
  const bottomPipe = building.pipes.find((pipe) => pipe.index === 2);
  for (const side of [-1, 1]) {
    const top0 = [side * topPipe.endX, topPipe.endY];
    const top1 = [0, building.peakFt];
    const bot0 = [side * bottomPipe.endX, bottomPipe.endY];
    const bot1 = [0, building.peakFt - building.lowerFt];
    for (let panel = 0; panel < building.webPanels; panel++) {
      const u0 = panel / building.webPanels;
      const u1 = (panel + 1) / building.webPanels;
      const fromTop = panel % 2 === 0;
      const start = lerp(fromTop ? top0 : bot0, fromTop ? top1 : bot1, u0);
      const end = lerp(fromTop ? bot0 : top0, fromTop ? bot1 : top1, u1);
      const a = map.p(start[0], start[1]);
      const b = map.p(end[0], end[1]);
      draw.line("FRAME", a[0], a[1], b[0], b[1]);
    }
    for (const distance of building.purlins.positionsFt) {
      const x = side * (halfW - distance * Math.cos(building.theta));
      const y = building.eaveFt + distance * Math.sin(building.theta);
      const nx = side * Math.sin(building.theta);
      const ny = Math.cos(building.theta);
      const a = map.p(x, y);
      const b = map.p(x + nx * 0.45, y + ny * 0.45);
      draw.line("PURLINS", a[0], a[1], b[0], b[1]);
    }
  }
  const girtY = building.sideGirts.elevationsFt[1] || building.sideGirts.elevationsFt[0] || building.eaveFt / 2;
  for (const side of [-1, 1]) {
    const a = map.p(side * halfW, girtY);
    const b = map.p(side * (halfW + 0.8), girtY);
    draw.line("GIRTS", a[0], a[1], b[0], b[1]);
  }
  const ground = map.p(-halfW, 0);
  const straight = map.p(-halfW, building.straightFt);
  const eave = map.p(-halfW, building.eaveFt);
  const peak = map.p(0, building.peakFt);
  dimBetween(draw, [ground[0] - 0.4, ground[1]], [ground[0] - 0.4, straight[1]], formatFeet(building.straightFt));
  dimBetween(draw, [ground[0] - 1.15, ground[1]], [ground[0] - 1.15, eave[1]], formatFeet(building.eaveFt));
  dimBetween(draw, [ground[0] - 1.9, ground[1]], [ground[0] - 1.9, peak[1]], formatFeet(building.peakFt));
  const widthA = map.p(-halfW, -1.4);
  const widthB = map.p(halfW, -1.4);
  dimBetween(draw, widthA, widthB, formatFeet(building.widthFt));

  const members = membersOf(building);
  const pitch = PITCHES[building.pitchId];
  const noteX = WINDOW.x + WINDOW.w - 5.3;
  const noteY = WINDOW.y + WINDOW.h - 0.25;
  draw.text("TEXT", noteX, noteY, `(4) ${members.pipe.description.toUpperCase()} COLUMN`, 0.14);
  draw.text("TEXT", noteX, noteY - 0.28, `${members.truss.depthOutToOutIn}" DEEP ROOF TRUSS, ${members.pipe.description.toUpperCase()}`, 0.14);
  draw.text(
    "PURLINS",
    noteX,
    noteY - 0.56,
    `PURLINS ${building.purlins.count} EACH SIDE @ ${formatFeet(building.purlins.spacingFt)} C/C`,
    0.15,
  );
  draw.text("GIRTS", noteX, noteY - 0.84, members.girt.description.toUpperCase(), 0.14);
  const symbol = map.p(halfW * 0.35, building.eaveFt + (building.peakFt - building.eaveFt) * 0.55);
  draw.line("DIMS", symbol[0], symbol[1], symbol[0] + 0.7, symbol[1]);
  draw.line("DIMS", symbol[0] + 0.7, symbol[1], symbol[0] + 0.7, symbol[1] + 0.7 * (pitch.rise / 12));
  draw.line("DIMS", symbol[0], symbol[1], symbol[0] + 0.7, symbol[1] + 0.7 * (pitch.rise / 12));
  draw.text("TEXT", symbol[0] + 0.74, symbol[1] + 0.02, "12", 0.13);
  draw.text("TEXT", symbol[0] + 0.28, symbol[1] + 0.18, String(pitch.rise), 0.13);
}

function titleBlock(draw, building, meta, date) {
  const x = 0.3;
  const y = 0.28;
  const w = PAPER.w - 0.6;
  const h = 1.02;
  draw.line("TEXT", x, y, x + w, y);
  draw.line("TEXT", x + w, y, x + w, y + h);
  draw.line("TEXT", x + w, y + h, x, y + h);
  draw.line("TEXT", x, y + h, x, y);
  draw.line("TEXT", x + 3.4, y, x + 3.4, y + h);
  draw.text("TEXT", x + 0.15, y + 0.62, APP.name, 0.28);
  draw.text("TEXT", x + 0.15, y + 0.28, `SHEET ${meta.number} OF ${SHEETS.length}`, 0.14);
  draw.text("TEXT", x + 3.55, y + 0.7, meta.title.toUpperCase(), 0.2);
  const size = `${formatFeet(building.widthFt)} W  x  ${formatFeet(building.lengthFt)} L  x  ${formatFeet(building.eaveFt)} EAVE`;
  draw.text("TEXT", x + 3.55, y + 0.4, size, 0.14);
  draw.text("TEXT", x + 3.55, y + 0.14, `PITCH ${building.pitchId}    ${date}    PEAK ${formatFeet(building.peakFt)}`, 0.14);
  draw.line("TEXT", 0.25, 0.22, PAPER.w - 0.25, 0.22);
  draw.line("TEXT", PAPER.w - 0.25, 0.22, PAPER.w - 0.25, PAPER.h - 0.22);
  draw.line("TEXT", PAPER.w - 0.25, PAPER.h - 0.22, 0.25, PAPER.h - 0.22);
  draw.line("TEXT", 0.25, PAPER.h - 0.22, 0.25, 0.22);
}

function membersOf(building) {
  return PITCHES[building.pitchId].members;
}

function rectMapped(draw, map, x0, y0, x1, y1, layer) {
  const a = map.p(x0, y0);
  const b = map.p(x1, y0);
  const c = map.p(x1, y1);
  const d = map.p(x0, y1);
  draw.line(layer, a[0], a[1], b[0], b[1]);
  draw.line(layer, b[0], b[1], c[0], c[1]);
  draw.line(layer, c[0], c[1], d[0], d[1]);
  draw.line(layer, d[0], d[1], a[0], a[1]);
}

function dimBetween(draw, a, b, label) {
  draw.line("DIMS", a[0], a[1], b[0], b[1]);
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const px = (-dy / len) * 0.07;
  const py = (dx / len) * 0.07;
  draw.line("DIMS", a[0] - px, a[1] - py, a[0] + px, a[1] + py);
  draw.line("DIMS", b[0] - px, b[1] - py, b[0] + px, b[1] + py);
  draw.text("DIMS", (a[0] + b[0]) / 2 + px * 1.8, (a[1] + b[1]) / 2 + py * 1.8, label, 0.13, "middle");
}

function lerp(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function makeMap(bounds, dest) {
  const bw = bounds.maxX - bounds.minX;
  const bh = bounds.maxY - bounds.minY;
  const s = Math.min(dest.w / bw, dest.h / bh);
  const ox = dest.x + (dest.w - bw * s) / 2 - bounds.minX * s;
  const oy = dest.y + (dest.h - bh * s) / 2 - bounds.minY * s;
  return {
    s,
    p(x, y) {
      return [ox + x * s, oy + y * s];
    },
  };
}

function createDraw() {
  const entities = [];
  return {
    entities,
    line(layer, x1, y1, x2, y2) {
      if (Math.hypot(x2 - x1, y2 - y1) < 1e-4) return;
      entities.push({ type: "line", layer, x1, y1, x2, y2 });
    },
    arc(layer, cx, cy, r, startDeg, endDeg) {
      const sweep = ((endDeg - startDeg) % 360 + 360) % 360;
      const samples = [];
      const steps = Math.max(8, Math.ceil(sweep / 8));
      for (let i = 0; i <= steps; i++) {
        const angle = (startDeg + (sweep * i) / steps) * Math.PI / 180;
        samples.push([cx + r * Math.cos(angle), cy + r * Math.sin(angle)]);
      }
      entities.push({ type: "arc", layer, cx, cy, r, startDeg, endDeg, samples });
    },
    text(layer, x, y, text, h = 0.14, anchor = "start") {
      entities.push({ type: "text", layer, x, y, text: String(text), h, anchor });
    },
  };
}

function strokeWidth(layer) {
  if (layer === "FRAME") return "0.018";
  if (layer === "PURLINS") return "0.016";
  if (layer === "GIRTS") return "0.014";
  if (layer === "DIMS") return "0.008";
  return "0.012";
}

function n(value) {
  return Number(value).toFixed(4);
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
