/**
 * ASCII DXF (R12) writer. Entities are LINE, ARC, and TEXT.
 * Layers used by the drawings: FRAME, GIRTS, PURLINS, DIMS, TEXT.
 */

const LAYERS = ["FRAME", "GIRTS", "PURLINS", "DIMS", "TEXT"];

export function toDxf(entities) {
  const lines = [];
  const push = (...rows) => lines.push(...rows);
  push("0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1009", "0", "ENDSEC");
  push("0", "SECTION", "2", "TABLES", "0", "TABLE", "2", "LAYER", "70", String(LAYERS.length + 1));
  push("0", "LAYER", "2", "0", "70", "0", "62", "7", "6", "CONTINUOUS");
  for (const name of LAYERS) {
    push("0", "LAYER", "2", name, "70", "0", "62", "7", "6", "CONTINUOUS");
  }
  push("0", "ENDTAB", "0", "ENDSEC");
  push("0", "SECTION", "2", "ENTITIES");
  for (const entity of entities) {
    if (entity.type === "line") writeLine(push, entity);
    else if (entity.type === "arc") writeArc(push, entity);
    else if (entity.type === "text") writeText(push, entity);
  }
  push("0", "ENDSEC", "0", "EOF");
  return lines.join("\n") + "\n";
}

function writeLine(push, entity) {
  push(
    "0", "LINE",
    "8", layer(entity.layer),
    "10", num(entity.x1),
    "20", num(entity.y1),
    "30", "0.0",
    "11", num(entity.x2),
    "21", num(entity.y2),
    "31", "0.0",
  );
}

function writeArc(push, entity) {
  push(
    "0", "ARC",
    "8", layer(entity.layer),
    "10", num(entity.cx),
    "20", num(entity.cy),
    "30", "0.0",
    "40", num(entity.r),
    "50", num(entity.startDeg),
    "51", num(entity.endDeg),
  );
}

function writeText(push, entity) {
  const text = String(entity.text).replace(/[\r\n]/g, " ");
  push(
    "0", "TEXT",
    "8", layer(entity.layer),
    "10", num(entity.x),
    "20", num(entity.y),
    "30", "0.0",
    "40", num(entity.h || 0.12),
    "1", text,
  );
}

function layer(name) {
  return LAYERS.includes(name) ? name : "TEXT";
}

function num(value) {
  return Number(value).toFixed(6);
}
