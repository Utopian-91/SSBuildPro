/**
 * Generic product catalog. Names are not a brand. Finish type is "smooth"
 * or "crinkle"; a later wood-grain finish can use the same field.
 * On-screen colors are approximate and may vary from the metal.
 */

export const COLOR_NOTE = "On-screen colors are approximate and may vary from the finished metal.";

export const PANEL_MAX_FT = 45;
export const PANEL_RECOMMENDED_FT = 36;
export const PANEL_TOLERANCE_IN = 0.125;

export const PROFILES = {
  rib: {
    id: "rib",
    name: "Rib Panel (36in exposed fastener)",
    surfaces: ["roof", "wall"],
    gauges: [29, 26],
    coverageIn: 36,
    sheetWidthIn: 38,
    ribSpacingIn: 9,
    ribHeightIn: 0.75,
    ribShape: "trapezoid",
    minorRibsPerFlat: 2,
    unconfirmed: false,
    finishes: ["smooth"],
  },
  seam: {
    id: "seam",
    name: "Standing Seam (snap lock)",
    surfaces: ["roof", "wall"],
    gauges: [26],
    coverageIn: 16,
    sheetWidthIn: 16,
    seamHeightIn: 1,
    unconfirmed: true,
    unconfirmedNote: "Coverage and seam height are placeholders until the shop confirms them.",
    finishes: ["smooth", "crinkle"],
  },
  batten: {
    id: "batten",
    name: "Board & Batten",
    surfaces: ["wall"],
    gauges: [26],
    coverageIn: 10,
    sheetWidthIn: 10,
    battenWidthIn: 2,
    battenHeightIn: 0.75,
    flatIn: 8,
    unconfirmed: false,
    finishes: ["smooth", "crinkle"],
  },
};

export const RIB_COLORS_29 = [
  { name: "Polar White", hex: "#f7f7f5", alsoNoWarranty: true },
  { name: "Tan", hex: "#c4a574", alsoNoWarranty: false },
  { name: "Brite Red", hex: "#d21f26", alsoNoWarranty: false },
  { name: "Hawaiian Blue", hex: "#2f6fbf", alsoNoWarranty: false },
  { name: "Ivory", hex: "#f3ead2", alsoNoWarranty: false },
  { name: "Clay", hex: "#b7a48a", alsoNoWarranty: false },
  { name: "Barn Red", hex: "#7a1f24", alsoNoWarranty: false, crinkle: true },
  { name: "Gallery Blue", hex: "#1f4e79", alsoNoWarranty: false },
  { name: "Light Stone", hex: "#d9d0c1", alsoNoWarranty: true },
  { name: "Brown", hex: "#6b4423", alsoNoWarranty: false },
  { name: "Burgundy", hex: "#6e2430", alsoNoWarranty: false },
  { name: "Ivy Green", hex: "#2f5d3a", alsoNoWarranty: true, crinkle: true },
  { name: "Antique Bronze", hex: "#6b5a3e", alsoNoWarranty: false, crinkle: true },
  { name: "Charcoal", hex: "#4a4e52", alsoNoWarranty: true, crinkle: true },
  { name: "Light Gray", hex: "#c5c8cc", alsoNoWarranty: true },
  { name: "Black", hex: "#1c1c1c", alsoNoWarranty: true, crinkle: true },
  { name: "Brite White", hex: "#ffffff", alsoNoWarranty: true },
  { name: "Copper Metallic", hex: "#b87333", alsoNoWarranty: false },
  { name: "Galvalume", hex: "#c5ccd1", alsoNoWarranty: false },
];

export const SMOOTH_COLORS = [
  "Polar White", "Brite Red", "Barn Red", "Gallery Blue", "Ivy Green",
  "Antique Bronze", "Charcoal", "Black", "Copper Metallic", "Galvalume",
].map((name) => ({ name, hex: (RIB_COLORS_29.find((c) => c.name === name) || {}).hex || "#cccccc", finish: "smooth" }));

export const CRINKLE_COLORS = [
  { name: "Crinkle Alamo White", hex: "#f4f1e8", finish: "crinkle" },
  { name: "Crinkle Antique Bronze", hex: "#6a5840", finish: "crinkle" },
  { name: "Crinkle Ash Gray", hex: "#9aa0a6", finish: "crinkle" },
  { name: "Crinkle Black", hex: "#2a2a2a", finish: "crinkle" },
  { name: "Crinkle Brite White", hex: "#fbfbfb", finish: "crinkle" },
  { name: "Crinkle Charcoal", hex: "#3e4348", finish: "crinkle" },
  { name: "Crinkle Light Stone", hex: "#d4cbbd", finish: "crinkle" },
];

export const GAUGE_26_NOTE = "Call for 26 ga color availability.";
export const RIB_PITCH_NOTE = "Manufacturer recommends 3:12 minimum for this panel.";

export const RIB_TRIM = [
  { id: "ridge-cap", name: "Ridge cap", auto: "ridge" },
  { id: "eave-trim", name: "Eave trim", auto: "eave" },
  { id: "gable-rake", name: "Gable rake trim", auto: "rake" },
  { id: "outside-corner", name: "Outside corner", auto: "corners" },
  { id: "inside-corner", name: "Inside corner" },
  { id: "base-angle", name: "Base angle (rat guard)", auto: "base" },
  { id: "j-channel", name: "J channel" },
  { id: "fj-channel", name: "F and J channel" },
  { id: "door-jamb", name: "Door jamb trim", auto: "walk-door" },
  { id: "track-jamb", name: "Track door jamb trim" },
  { id: "door-edge", name: "Door edge cap" },
  { id: "window-drip", name: "Window drip cap" },
  { id: "oh-adapter", name: "Overhead door adapter trim", auto: "rollup" },
  { id: "wainscot", name: "Wainscot flashing" },
];

export const BATTEN_TRIM = [
  { id: "band-board", name: "Band board" },
  { id: "bb-base", name: "Square base angle", auto: "base" },
  { id: "bb-wainscot", name: "Wainscot flashing" },
  { id: "bb-drip", name: "Window drip cap" },
  { id: "bb-out-corner", name: "Outside corner", auto: "corners" },
  { id: "bb-in-corner", name: "Inside corner" },
  { id: "fj-78", name: "F and J channel 7/8" },
  { id: "fj-58", name: "F and J channel 5/8" },
  { id: "bb-j", name: "J channel" },
  { id: "utility", name: "Utility trim" },
];

export const CLOSURES = {
  outside: { sku: "CL", name: "Outside closure strip", size: "1 in x 36 in" },
  inside: { sku: "ICL", name: "Inside closure strip", size: "1 in x 36 in" },
};

/** 1 bag per 100 ft of panel, from the screw guide. */
export const FASTENER_GUIDE = {
  bagsPer100Ft: 1,
  note: "Screw guide: about 1 bag of screws per 100 ft of panel. Washer seated, not overdriven.",
};

export const WALK_DOORS = [
  { sku: "HM", name: "Walk door 3 ft x 6 ft 8 in", widthFt: 3, heightFt: 6 + 8 / 12, kind: "walk", glass: false },
  { sku: "HMG", name: "Walk door 3 ft x 6 ft 8 in, 9-lite glass", widthFt: 3, heightFt: 6 + 8 / 12, kind: "walk", glass: true },
  { sku: "HM4", name: "Walk door 4 ft x 6 ft 8 in", widthFt: 4, heightFt: 6 + 8 / 12, kind: "walk", glass: false },
  { sku: "HM4G", name: "Walk door 4 ft x 6 ft 8 in, 9-lite glass", widthFt: 4, heightFt: 6 + 8 / 12, kind: "walk", glass: true },
  { sku: "HM6", name: "Double walk door 6 ft x 6 ft 8 in", widthFt: 6, heightFt: 6 + 8 / 12, kind: "walk", glass: false },
  { sku: "HM6G", name: "Double walk door 6 ft x 6 ft 8 in, 9-lite glass", widthFt: 6, heightFt: 6 + 8 / 12, kind: "walk", glass: true },
  { sku: "P99", name: "Economy walk door 3 ft x 6 ft 8 in", widthFt: 3, heightFt: 6 + 8 / 12, kind: "walk", glass: false },
];

export const MINI_ROLLUPS = [
  { sku: "MINI-4X8", name: "Mini roll-up door 4 x 8", widthFt: 4, heightFt: 8, kind: "rollup" },
  { sku: "MINI-6X8", name: "Mini roll-up door 6 x 8", widthFt: 6, heightFt: 8, kind: "rollup" },
  { sku: "MINI-8X8", name: "Mini roll-up door 8 x 8", widthFt: 8, heightFt: 8, kind: "rollup" },
  { sku: "MINI-9X8", name: "Mini roll-up door 9 x 8", widthFt: 9, heightFt: 8, kind: "rollup" },
  { sku: "MINI-10X10", name: "Mini roll-up door 10 x 10", widthFt: 10, heightFt: 10, kind: "rollup" },
];

function slide(width, height, pair) {
  const tag = pair ? "Double sliding door kit" : "Sliding door kit";
  return {
    sku: `${pair ? "DSLIDE" : "SLIDE"}-${width}X${height}`,
    name: `${tag} ${width} x ${height}`,
    widthFt: width,
    heightFt: height,
    kind: "sliding",
  };
}

const SLIDE_SIZES = [
  [10, 10], [12, 10], [14, 10], [16, 10],
  [10, 12], [12, 12], [14, 12], [16, 12],
  [10, 14], [12, 14], [14, 14], [16, 14],
];
const DOUBLE_SLIDE_SIZES = [
  ...SLIDE_SIZES,
  [20, 10], [20, 12], [20, 14],
];

export const SLIDING_KITS = [
  ...SLIDE_SIZES.map(([w, h]) => slide(w, h, false)),
  ...DOUBLE_SLIDE_SIZES.map(([w, h]) => slide(w, h, true)),
];

export const DOORS = [...WALK_DOORS, ...MINI_ROLLUPS, ...SLIDING_KITS];

export const SLIDING_PARTS = [
  { sku: "CLC", name: "Center latch with chain" },
  { sku: "JL7", name: "Jamb latch 7 in" },
  { sku: "DPW", name: "Door pull" },
  { sku: "SH", name: "Short hanger" },
  { sku: "LH", name: "Long hanger" },
  { sku: "DTB", name: "Double track bracket" },
  { sku: "SPLC", name: "Splice collar" },
  { sku: "TREC", name: "Track end cap" },
  { sku: "TS9", name: "Trolley set 9.5 in" },
  { sku: "OASR", name: "Offset adjustable stay roller" },
  { sku: "ADSW", name: "Adjustable door stop" },
  { sku: "GRB6", name: "Guide rail with bracket 6 ft" },
];

export function profileById(id) {
  return PROFILES[id] || PROFILES.rib;
}

export function profileFor(id, surface) {
  const profile = profileById(id);
  if (!profile.surfaces.includes(surface)) return PROFILES.rib;
  return profile;
}

export function colorsFor(profileId, finish, gauge) {
  const profile = profileById(profileId);
  if (profile.id === "rib") {
    return RIB_COLORS_29.map((color) => ({ ...color, finish: "smooth" }));
  }
  return finish === "crinkle" ? CRINKLE_COLORS : SMOOTH_COLORS;
}

export function colorHex(name) {
  const all = [...RIB_COLORS_29, ...CRINKLE_COLORS, ...SMOOTH_COLORS];
  return (all.find((color) => color.name === name) || RIB_COLORS_29[0]).hex;
}

export function endLapIn(pitchRise) {
  return pitchRise < 4 ? 9 : 6;
}

export function doorBySku(sku) {
  return DOORS.find((door) => door.sku === sku) || null;
}
