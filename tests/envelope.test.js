import assert from "node:assert/strict";
import test from "node:test";
import { framingOutsideSheeting } from "../envelope.js";
import { computeBuilding } from "../takeoff.js";

const cases = [
  { widthFt: 24, lengthFt: 65, pitchId: "2:12", overhangFt: 1, eaveFt: 18.5 },
  { pitchId: "4:12" },
  { pitchId: "10:12" },
  { widthFt: 12 },
  { widthFt: 12, pitchId: "10:12" },
  { widthFt: 12, pitchId: "4:12" },
  { widthFt: 20 },
  { widthFt: 60 },
  { overhangFt: 0 },
  { overhangFt: 2 },
  { lengthFt: 24 },
  { lengthFt: 120 },
  { eaveFt: 12 },
  { eaveFt: 22 },
];

test("frame stays inside the sheeting on the ends, sides, and roof", () => {
  for (const input of cases) {
    const building = computeBuilding(input);
    const hits = framingOutsideSheeting(building);
    assert.deepEqual(hits, [], `${JSON.stringify(input)}: ${hits.join(", ")}`);
  }
});
