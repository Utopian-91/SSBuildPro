/**
 * SSBuildPro — structural specs.
 *
 * All member sizes the shop list and the 3D frame use live here, keyed by
 * roof pitch. Edit this file to change a size; the viewer and the cut list
 * both read it. Geometry rules (bay count, purlin count, girt count) are
 * implemented in takeoff.js and documented next to the numbers they use.
 *
 * Only 2:12 was taken from a frame drawing. 4:12 and 10:12 reuse those
 * sizes on purpose and are flagged unverified until a drawing exists.
 */

export const APP = {
  name: "SSBuildPro",
  version: "0.5.2",
};

/** Slider limits and the building the viewer opens on. */
export const DEFAULTS = {
  widthFt: 24,
  lengthFt: 65,
  eaveFt: 18.5,
  pitchId: "2:12",
  overhangFt: 1,
  profileId: "rib",
  gauge: 29,
  roofColor: "Ivy Green",
  wallColor: "Light Stone",
  trimColor: "Ivy Green",
};

export const LIMITS = {
  width: { min: 12, max: 60, step: 2 },
  length: { min: 12, max: 120, step: 1 },
  eave: { min: 10, max: 24, step: 0.5 },
  overhang: { min: 0, max: 2, step: 0.5 },
};

/**
 * Member sizes read from the 2:12 typical frame.
 * 4:12 and 10:12 copy this object and mark it unverified.
 */
const MEMBERS_2_12 = {
  pipe: {
    odIn: 2.5,
    gauge: 11,
    description: '2-1/2" OD x 11ga round pipe',
  },

  /**
   * Main frame leg. Four pipes ganged side by side in the plane of the
   * frame. 4 x 2-1/2" = 10" out-to-out, which matches the 10" column
   * depth on the eave detail.
   */
  column: {
    pipesPerLeg: 4,
    depthIn: 10,
    basePlate: { lengthIn: 8, widthIn: 7.5, thicknessIn: 0.5 },
    anchorsPerLeg: 4,
    anchor: { diameterIn: 0.75, lengthIn: 5, kind: "concrete wedge anchor" },
  },

  /**
   * Rounded eave. Straight pipes stop 1'-6" below the eave line
   * (18'-6" eave minus the 17'-0" column height on the 2:12 frame).
   * Bent tubes sleeve into the column pipes and into the truss chords.
   *
   * Heights on the 24 ft frame are confirmed: the straight pipe stops at
   * 17'-0", the eave line is 18'-6", and the peak is 20'-6". The 1'-6"
   * difference is dropBelowEaveFt. The bend zone on the detail is MAX 2'-0".
   *
   * sleeveEachEndFt is provisional: 12" into the leg and 12" into the chord
   * until a drawing dimensions the insertion.
   */
  bend: {
    dropBelowEaveFt: 1.5,
    maxVerticalFt: 2,
    sleeveEachEndFt: 1,
    sleeveProvisional: true,
  },

  /**
   * Roof truss, 10" out-to-out, same 2-1/2" x 11ga pipe.
   * "TOTAL 4 TUBES" is read as the truss cross-section: two pipes in the
   * top chord and two in the bottom chord, the same four pipes that arrive
   * through the eave bend. Web diagonals are additional pieces of the
   * same pipe, one zig-zag in the frame.
   *
   * Web spacing is confirmed: at most 24" along the chord.
   */
  truss: {
    depthOutToOutIn: 10,
    topPipes: 2,
    bottomPipes: 2,
    weldIn: 0.25,
    webMaxPanelFt: 2,
  },

  /**
   * Roof purlins. Confirmed spacing is 2'-6" on center, not 36".
   * On the 24 ft, 2:12 frame that spacing is 5 purlins per side.
   * Count rule (see takeoff.js): keep 2'-6" on center and let the eave
   * and ridge margins take the remainder.
   *
   * Profile is the 4-1/2" x 16ga channel used for purlins and girts.
   * Flange width is not on the drawing; the model draws a 1-1/2" flange
   * so the channel reads on screen.
   */
  purlin: {
    depthIn: 4.5,
    gauge: 16,
    flangeIn: 1.5,
    maxSpacingFt: 2.5,
    description: '4-1/2" x 16ga channel purlin',
    referencePerSide: 5,
    referenceWidthFt: 24,
  },

  /**
   * Wall girts, 4-1/2" x 16ga channel at about 45" on center on the side
   * and end walls. The four rows of 4-1/2" horizontal bracing are these
   * girts, not a separate member. Rows are even spaces that do not exceed
   * 45" (see takeoff.js). An 18'-6" eave is 4 rows.
   */
  girt: {
    depthIn: 4.5,
    gauge: 16,
    flangeIn: 1.5,
    maxSpacingIn: 45,
    description: '4-1/2" x 16ga channel girt',
  },

  /**
   * End-wall post. The "(2)" in "(2) 2-1/2" pipe column" is read the same
   * way as the main leg's "(4)": two pipes per post, not "only two posts
   * in the building". The foundation detail shows two pipes on one plate
   * with two anchors. Each end wall also gets two of these posts; door
   * jambs that are not already one of those posts are added beside the
   * opening (see takeoff.js).
   */
  endPost: {
    pipesPerPost: 2,
    basePlate: { lengthIn: 8, widthIn: 3, thicknessIn: 0.25 },
    anchorsPerPost: 2,
  },

  /**
   * Door-jamb post added only when an opening is not already bounded by
   * an end-wall post or a main frame. Plate matches the door base detail
   * (16" x 3" x 1/4", two anchors). Header profile is NOT dimensioned;
   * it is counted as the same 4-1/2" channel, length = span between the
   * supports. The 6" plate that welds the header to the jamb is noted
   * and not given its own line.
   */
  door: {
    pipesPerJamb: 2,
    basePlate: { lengthIn: 16, widthIn: 3, thicknessIn: 0.25 },
    anchorsPerJamb: 2,
    header: {
      description: '4-1/2" x 16ga channel header',
      depthIn: 4.5,
      gauge: 16,
    },
    /** Clearance used to fit a side-wall door between main frames. */
    sideBayClearanceFt: 0.8,
    /** Reference front opening: 14 ft wide on a 24 ft end wall (5 ft piers). */
    frontWidthFt: 14,
    frontPierFt: 5,
    frontHeightFt: 16,
    walkWidthFt: 3,
    walkHeightFt: 7,
    sideWidthFt: 10,
    sideHeightCapFt: 12,
  },

  /**
   * #12 screws fasten purlins, girts, and headers. The count is 2 screws
   * at each end of each of those pieces.
   */
  fastener: {
    description: "#12 self-drilling screw",
    perEnd: 2,
  },

  /** 2" x 3" base angle along the walls, outside the columns. */
  baseAngle: {
    legAIn: 2,
    legBIn: 3,
    description: '2" x 3" base angle',
  },
};

export const PITCHES = {
  "2:12": {
    id: "2:12",
    rise: 2,
    run: 12,
    verified: true,
    status: "verified",
    /**
     * Heights on the 24 ft typical frame:
     *   17'-0"  top of the straight column pipes
     *   18'-6"  eave line
     *   20'-6"  peak
     * Rise check: (24 / 2) * (2 / 12) = 2'-0", and 18'-6" + 2'-0" = 20'-6".
     */
    reference: {
      widthFt: 24,
      eaveFt: 18.5,
      straightColumnFt: 17,
      peakFt: 20.5,
    },
    members: MEMBERS_2_12,
  },

  "4:12": {
    id: "4:12",
    rise: 4,
    run: 12,
    verified: false,
    /** Shown on the badge and stored so the UI does not invent its own wording. */
    status: "unverified, awaiting drawing",
    badge: "4:12 specs unverified",
    members: MEMBERS_2_12,
    placeholderNote:
      "4:12 member sizes are copies of the 2:12 sizes. Pitch geometry (the steeper roof) is real; the sizes are not confirmed.",
  },

  "10:12": {
    id: "10:12",
    rise: 10,
    run: 12,
    verified: false,
    status: "unverified, awaiting drawing",
    badge: "10:12 specs unverified",
    members: MEMBERS_2_12,
    placeholderNote:
      "10:12 member sizes are copies of the 2:12 sizes. Pitch geometry (the steeper roof) is real; the sizes are not confirmed.",
  },
};

export const PITCH_ORDER = ["2:12", "4:12", "10:12"];

import { PROFILES } from "./src/catalog.js";

/**
 * Sheeting. Coverage comes from the catalog. Trim stock is 10'-6" sticks
 * with a 6" lap (10'-0" net).
 */
export const SHEATHING = {
  defaultGauge: 29,
  gauges: [29, 26],
  profiles: {
    rib: PROFILES.rib,
    seam: PROFILES.seam,
    snap: PROFILES.seam,
    batten: PROFILES.batten,
  },
  trim: {
    stockFt: 10.5,
    lapFt: 0.5,
    netPerStickFt: 10,
    stockLabel: "10'-6\"",
  },
};

export const FRAME_SPACING = {
  /** Main frames are evenly spaced and never more than this far apart. */
  maxBayFt: 12,
};

/**
 * Short notes the cut list prints under the tables. Longer discussion
 * lives in the comments above and in README.md.
 */
export const QUANTITY_NOTES = [
  "Bays = ceil(length / 12 ft), frames = bays + 1, spaced evenly along the length. A 65 ft building is 6 bays at 10'-10\".",
  "Purlins are confirmed at 2'-6\" on center along the slope. The 24 ft, 2:12 slope takes 5 purlins per side.",
  "Girts are the 4-1/2\" horizontal bracing, spaced evenly at no more than 45\". An 18'-6\" eave is 4 rows.",
  "Truss webs are confirmed at 24\" maximum along the chord.",
  "Reference heights are confirmed: 17'-0\" top of straight pipe, 18'-6\" eave, 20'-6\" peak on the 24 ft, 2:12 frame.",
  "Bent eave tubes include a provisional 12\" sleeve into the leg and 12\" into the chord.",
  "Header steel is counted as 4-1/2\" x 16ga channel. The 6\" jamb plate is not a separate line.",
  "Structural screws are 2 at each end of each purlin, girt, and header.",
  "4:12 uses the 2:12 member sizes and is marked unverified until a drawing is available.",
];
