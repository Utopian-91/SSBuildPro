/**
 * Where the 3D shell sits relative to the frame. Sheeting is outside the
 * steel: a small gap, then the girts, then the posts and trusses. The viewer
 * and the tests both use these offsets so a member cannot drift back through
 * a panel.
 */

export const SHEET_THICK = 0.07;
export const CLEARANCE = 0.04;
export const CHANNEL_THICK = 0.045;
export const ENVELOPE_TOLERANCE = 0.02;

export function pipeRadius(building) {
  return (building.odFt / 2) * 0.96;
}

export function mainPlateHalfZ() {
  return (8 / 12) / 2;
}

export function postPlateHalfZ() {
  return (3 / 12) / 2;
}

/** Inset of an end main-frame center so its base plate stays inside the sheet. */
export function endShiftMain() {
  return mainPlateHalfZ() + CLEARANCE;
}

/** Inset of an end-wall post center so its plate and pipes stay inside the sheet. */
export function endShiftPost(building) {
  return Math.max(postPlateHalfZ(), pipeRadius(building)) + CLEARANCE;
}

export function frameZ(building, index) {
  let z = -building.lengthFt / 2 + index * building.baySpacingFt;
  if (index === 0) z += endShiftMain();
  if (index === building.bays) z -= endShiftMain();
  return z;
}

export function postZ(building, wall) {
  const sign = wall === "front" ? 1 : -1;
  return sign * (building.lengthFt / 2 - endShiftPost(building));
}

/** Outside face of a girt or header, just inside the sheeting. */
export function girtOuter(building, wall) {
  const gap = CLEARANCE;
  if (wall === "front") return building.lengthFt / 2 - gap;
  if (wall === "rear") return -(building.lengthFt / 2 - gap);
  if (wall === "right") return building.halfW - gap;
  return -(building.halfW - gap);
}

/**
 * Channel centerline passed to the mesh helper. The outer flange extends
 * half a thickness past that line, and lands on girtOuter.
 */
export function girtLine(building, wall) {
  const sign = wall === "front" || wall === "right" ? 1 : -1;
  return girtOuter(building, wall) - sign * (CHANNEL_THICK / 2);
}

/** Perpendicular distance from the roof slope to the inside face of the panel. */
export function roofInsideOffset(building) {
  return building.odFt / 2 + CHANNEL_THICK / 2 + CLEARANCE;
}

/** Vertical rise of the gable sheet's top edge so it covers the chord pipes. */
export function gableCapRise(building) {
  const cover = pipeRadius(building) + 0.015;
  return cover / Math.cos(building.theta);
}

export function haunchPoint(side, pipe, yStart, z, sleeve, t) {
  const arcLen = pipe.arcFt;
  const total = arcLen + sleeve * 2;
  const alpha = pipe.alpha;
  const radius = pipe.radiusFt;
  const xPipe = side * pipe.xFt;
  const xEnd = side * pipe.endX;
  const yEnd = pipe.endY;
  const theta = Math.PI / 2 - alpha;
  const tx = -side * Math.cos(theta);
  const ty = Math.sin(theta);
  const dist = t * total;
  if (dist <= sleeve) return { x: xPipe, y: yStart - (sleeve - dist), z };
  if (dist >= sleeve + arcLen) {
    const u = dist - sleeve - arcLen;
    return { x: xEnd + tx * u, y: yEnd + ty * u, z };
  }
  const angle = ((dist - sleeve) / arcLen) * alpha;
  const x = side > 0 ? (xPipe - radius) + radius * Math.cos(angle) : (xPipe + radius) - radius * Math.cos(angle);
  const y = yStart + radius * Math.sin(angle);
  return { x, y, z };
}

function expandPoint(box, point, radius) {
  box.minX = Math.min(box.minX, point.x - radius);
  box.maxX = Math.max(box.maxX, point.x + radius);
  box.minY = Math.min(box.minY, point.y - radius);
  box.maxY = Math.max(box.maxY, point.y + radius);
  box.minZ = Math.min(box.minZ, point.z - radius);
  box.maxZ = Math.max(box.maxZ, point.z + radius);
}

function boxFromPoints(points, radius) {
  const box = {
    minX: Infinity, maxX: -Infinity,
    minY: Infinity, maxY: -Infinity,
    minZ: Infinity, maxZ: -Infinity,
    points,
    radius,
  };
  for (const point of points) expandPoint(box, point, radius);
  return box;
}

function plateBox(center, size) {
  const minX = center.x - size.x / 2;
  const maxX = center.x + size.x / 2;
  const minY = center.y;
  const maxY = center.y + size.y;
  const minZ = center.z - size.z / 2;
  const maxZ = center.z + size.z / 2;
  return {
    minX, maxX, minY, maxY, minZ, maxZ,
    points: [
      { x: minX, y: maxY, z: minZ },
      { x: maxX, y: maxY, z: maxZ },
    ],
    radius: 0,
  };
}

/**
 * Outer bounds of the steel the viewer draws. Returns names of members that
 * stick out past the sheeting, allowing ENVELOPE_TOLERANCE.
 */
export function framingOutsideSheeting(building) {
  const radius = pipeRadius(building);
  const members = [];

  const topPipe = building.pipes.find((pipe) => pipe.index === 0);
  const botPipe = building.pipes.find((pipe) => pipe.index === 2);
  const yStart = building.straightFt;
  const plateT = 0.5 / 12;

  for (let i = 0; i <= building.bays; i++) {
    const z = frameZ(building, i);
    for (const side of [-1, 1]) {
      const xs = building.pipes.map((pipe) => side * pipe.xFt);
      const midX = xs.reduce((sum, x) => sum + x, 0) / xs.length;
      members.push(["base plate", plateBox(
        { x: midX, y: 0, z },
        { x: 7.5 / 12, y: plateT, z: 8 / 12 },
      )]);
      for (const pipe of building.pipes) {
        const x = side * pipe.xFt;
        members.push(["column", boxFromPoints(
          [{ x, y: plateT, z }, { x, y: yStart, z }],
          radius,
        )]);
        const samples = [];
        for (let s = 0; s <= 12; s++) {
          samples.push(haunchPoint(side, pipe, yStart, z, building.sleeveFt, s / 12));
        }
        members.push(["eave bend", boxFromPoints(samples, radius)]);
        const peakY = pipe.role === "top" ? building.peakFt : building.peakFt - building.lowerFt;
        members.push(["chord", boxFromPoints(
          [{ x: side * pipe.endX, y: pipe.endY, z }, { x: 0, y: peakY, z }],
          radius,
        )]);
      }
      const top0 = { x: side * topPipe.endX, y: topPipe.endY, z };
      const top1 = { x: 0, y: building.peakFt, z };
      const bot0 = { x: side * botPipe.endX, y: botPipe.endY, z };
      const bot1 = { x: 0, y: building.peakFt - building.lowerFt, z };
      for (let panel = 0; panel < building.webPanels; panel++) {
        const u0 = panel / building.webPanels;
        const u1 = (panel + 1) / building.webPanels;
        const fromTop = panel % 2 === 0;
        const start = fromTop ? top0 : bot0;
        const endLine = fromTop ? top1 : bot1;
        const otherStart = fromTop ? bot0 : top0;
        const otherEnd = fromTop ? bot1 : top1;
        members.push(["web", boxFromPoints([
          {
            x: start.x + (endLine.x - start.x) * u0,
            y: start.y + (endLine.y - start.y) * u0,
            z,
          },
          {
            x: otherStart.x + (otherEnd.x - otherStart.x) * u1,
            y: otherStart.y + (otherEnd.y - otherStart.y) * u1,
            z,
          },
        ], radius)]);
      }
    }
  }

  const upRoof = (side) => ({
    x: side * Math.sin(building.theta),
    y: Math.cos(building.theta),
  });
  for (const side of [-1, 1]) {
    const up = upRoof(side);
    for (const distance of building.purlins.positionsFt) {
      const x = side * (building.halfW - distance * Math.cos(building.theta));
      const y = building.eaveFt + distance * Math.sin(building.theta);
      const lift = building.odFt / 2 + CHANNEL_THICK / 2;
      const px = x + up.x * lift;
      const py = y + up.y * lift;
      for (let bay = 0; bay < building.bays; bay++) {
        members.push(["purlin", boxFromPoints([
          { x: px, y: py, z: frameZ(building, bay) },
          { x: px, y: py, z: frameZ(building, bay + 1) },
        ], 0)]);
      }
    }
  }

  for (const end of building.endWalls) {
    const z = postZ(building, end.wall);
    for (const post of end.posts) {
      const plateLen = post.role === "door-jamb" ? 16 / 12 : 8 / 12;
      const plateWid = 3 / 12;
      members.push(["end post plate", plateBox(
        { x: post.x, y: 0, z },
        { x: plateLen, y: 0.25 / 12, z: plateWid },
      )]);
      for (const dx of [-building.odFt / 2, building.odFt / 2]) {
        members.push(["end post", boxFromPoints([
          { x: post.x + dx, y: 0.25 / 12, z },
          { x: post.x + dx, y: post.heightFt, z },
        ], radius)]);
      }
    }
  }

  for (const girt of building.girtSegments) {
    const fixed = girtOuter(building, girt.wall);
    const start = girt.axis === "z"
      ? { x: fixed, y: girt.y, z: girt.a }
      : { x: girt.a, y: girt.y, z: fixed };
    const end = girt.axis === "z"
      ? { x: fixed, y: girt.y, z: girt.b }
      : { x: girt.b, y: girt.y, z: fixed };
    members.push(["girt", boxFromPoints([start, end], CHANNEL_THICK / 2)]);
  }

  for (const header of building.headers) {
    const y = header.heightFt;
    if (header.wall === "front" || header.wall === "rear") {
      const z = girtOuter(building, header.wall);
      const x0 = header.centerFt - header.lengthFt / 2;
      const x1 = header.centerFt + header.lengthFt / 2;
      members.push(["header", boxFromPoints(
        [{ x: x0, y, z }, { x: x1, y, z }],
        CHANNEL_THICK / 2,
      )]);
    } else {
      const x = girtOuter(building, header.wall);
      const z0 = header.centerFt - header.lengthFt / 2;
      const z1 = header.centerFt + header.lengthFt / 2;
      members.push(["header", boxFromPoints(
        [{ x, y, z: z0 }, { x, y, z: z1 }],
        CHANNEL_THICK / 2,
      )]);
    }
  }

  const xLimit = building.halfW + SHEET_THICK + ENVELOPE_TOLERANCE;
  const zLimit = building.lengthFt / 2 + SHEET_THICK + ENVELOPE_TOLERANCE;
  const roofLimit = roofInsideOffset(building) + SHEET_THICK + ENVELOPE_TOLERANCE;
  const hits = [];
  for (const [name, box] of members) {
    if (box.maxX > xLimit || box.minX < -xLimit) {
      hits.push(`${name} past side sheeting`);
    }
    if (box.maxZ > zLimit || box.minZ < -zLimit) {
      hits.push(`${name} past end sheeting`);
    }
    for (const point of box.points) {
      const slopeY = building.peakFt - Math.abs(point.x) * building.pitchPerFt;
      const above = (point.y + box.radius - slopeY) * Math.cos(building.theta);
      if (above > roofLimit) hits.push(`${name} through the roof`);
    }
  }
  return hits;
}
