import { describe, expect, it } from "vitest";
import {
  CONTACT_HEIGHT,
  DRAG_K,
  EstimateError,
  estimateServeSpeed,
  type EstimateInput,
} from "./physics";

// Reference values below were calculated by hand (and double-checked with a
// calculator) from the formulas in physics.ts:
//   k    = 1.2 · 0.47 · π · 0.105² / (2 · 0.27)        = 0.0361754394 1/m
//   s    = √(d² + h²)
//   vAvg = s / t
//   v0   = (e^(k·s) − 1) / (k·t)
// Range: t ± 2 frames, d ± 1 m.

const base: EstimateInput = {
  contactTime: 1.0,
  landingTime: 1.8,
  frameDuration: 1 / 240,
  servePoint: { x: -1, y: 4.5 },
  landingPoint: { x: 15, y: 4.5 },
  serveType: "jump",
};

function expectRejected(input: EstimateInput, code: string) {
  try {
    estimateServeSpeed(input);
  } catch (error) {
    expect(error).toBeInstanceOf(EstimateError);
    expect((error as EstimateError).code).toBe(code);
    expect((error as EstimateError).message.length).toBeGreaterThan(20);
    return;
  }
  throw new Error(`expected rejection with ${code}`);
}

describe("constants", () => {
  it("computes the drag constant k", () => {
    expect(DRAG_K).toBeCloseTo(0.0361754394, 9);
  });

  it("uses the contact heights from the plan", () => {
    expect(CONTACT_HEIGHT).toEqual({ jump: 2.8, float: 2.5, standing: 2.2 });
  });
});

describe("estimateServeSpeed – hand-calculated examples", () => {
  it("example 1: jump serve, 16 m, 0.8 s, 240 fps", () => {
    // d = 16, h = 2.8 → s = √(256 + 7.84) = 16.2431524 m
    // vAvg = 16.2431524 / 0.8 = 20.3039405 m/s = 73.094 km/h
    // v0 = (e^(0.0361754·16.2431524) − 1) / (0.0361754·0.8)
    //    = (e^0.5876044 − 1) / 0.0289403 = 0.7996766 / 0.0289403 = 27.6316529 m/s
    const r = estimateServeSpeed(base);
    expect(r.distance).toBeCloseTo(16, 9);
    expect(r.contactHeight).toBe(2.8);
    expect(r.path).toBeCloseTo(16.2431524, 6);
    expect(r.flightTime).toBeCloseTo(0.8, 9);
    expect(r.vAvg.ms).toBeCloseTo(20.30394, 4);
    expect(r.vAvg.kmh).toBeCloseTo(73.0942, 3);
    expect(r.v0.ms).toBeCloseTo(27.63165, 4);
    expect(r.v0.kmh).toBeCloseTo(99.4740, 3);

    // Range: t ∈ [0.8 − 2/240, 0.8 + 2/240], d ∈ [15, 17]
    expect(r.vAvg.minMs).toBeCloseTo(18.87723, 4);
    expect(r.vAvg.maxMs).toBeCloseTo(21.76300, 4);
    expect(r.v0.minMs).toBeCloseTo(25.19443, 4);
    expect(r.v0.maxMs).toBeCloseTo(30.20416, 4);
  });

  it("example 2: standing serve, 13 m, 1.0 s, 60 fps", () => {
    // s = √(169 + 4.84) = 13.1848398 m, vAvg = 13.1848398 m/s
    // v0 = (e^(0.0361754·13.1848398) − 1) / 0.0361754 = 16.8949123 m/s
    // min: s = √(144 + 4.84) = 12.2 m over t = 1 + 2/60 → 11.8064516 m/s
    const r = estimateServeSpeed({
      ...base,
      contactTime: 0.5,
      landingTime: 1.5,
      frameDuration: 1 / 60,
      servePoint: { x: 0, y: 0 },
      landingPoint: { x: 13, y: 0 },
      serveType: "standing",
    });
    expect(r.path).toBeCloseTo(13.1848398, 6);
    expect(r.vAvg.ms).toBeCloseTo(13.18484, 4);
    expect(r.v0.ms).toBeCloseTo(16.89491, 4);
    expect(r.vAvg.minMs).toBeCloseTo(11.80645, 4);
    expect(r.vAvg.maxMs).toBeCloseTo(14.66049, 4);
    expect(r.v0.minMs).toBeCloseTo(14.84138, 4);
    expect(r.v0.maxMs).toBeCloseTo(19.15222, 4);
  });

  it("example 3: float serve, diagonal 5-12-13 triangle, 120 fps", () => {
    // d = √(12² + 5²) = 13, h = 2.5 → s = 13.2382023 m, t = 0.9 s
    const r = estimateServeSpeed({
      ...base,
      contactTime: 2,
      landingTime: 2.9,
      frameDuration: 1 / 120,
      servePoint: { x: -2, y: 1 },
      landingPoint: { x: 10, y: 6 },
      serveType: "float",
    });
    expect(r.distance).toBeCloseTo(13, 9);
    expect(r.path).toBeCloseTo(13.2382023, 6);
    expect(r.vAvg.ms).toBeCloseTo(14.70911, 4);
    expect(r.v0.ms).toBeCloseTo(18.86775, 4);
    expect(r.v0.minMs).toBeCloseTo(16.82817, 4);
    expect(r.v0.maxMs).toBeCloseTo(21.05299, 4);
  });

  it("contact height can be overridden", () => {
    const r = estimateServeSpeed({ ...base, contactHeight: 0 });
    expect(r.path).toBeCloseTo(16, 9);
    expect(r.vAvg.ms).toBeCloseTo(20, 9);
  });

  it("without drag (k → 0) v0 would equal vAvg; with drag it is always higher", () => {
    const r = estimateServeSpeed(base);
    expect(r.v0.ms).toBeGreaterThan(r.vAvg.ms);
  });

  it("keeps min ≤ value ≤ max for many inputs", () => {
    for (const fps of [30, 60, 120, 240]) {
      for (const t of [0.5, 0.8, 1.2, 2]) {
        for (const x of [5, 10, 15, 20]) {
          let r;
          try {
            r = estimateServeSpeed({
              ...base,
              contactTime: 0,
              landingTime: t,
              frameDuration: 1 / fps,
              servePoint: { x: -2, y: 3 },
              landingPoint: { x, y: 6 },
            });
          } catch (error) {
            // short time + long distance is rejected as > 150 km/h, that is tested below
            expect((error as EstimateError).code).toBe("speed_too_high");
            continue;
          }
          for (const v of [r.vAvg, r.v0]) {
            expect(v.minMs).toBeLessThanOrEqual(v.ms);
            expect(v.ms).toBeLessThanOrEqual(v.maxMs);
            expect(v.minKmh).toBeCloseTo(v.minMs * 3.6, 9);
          }
        }
      }
    }
  });

  it("clamps the lower distance bound at 0", () => {
    // d = 1.2 m → lower bound max(0, 0.2) = 0.2; d = 1 m → lower bound 0
    const r = estimateServeSpeed({
      ...base,
      contactTime: 0,
      landingTime: 0.5,
      servePoint: { x: 0, y: 0 },
      landingPoint: { x: 1, y: 0 },
    });
    // min path = h = 2.8 m over t = 0.5 + 2/240
    expect(r.vAvg.minMs).toBeCloseTo(2.8 / (0.5 + 2 / 240), 9);
  });
});

describe("estimateServeSpeed – rejections", () => {
  it("rejects t = 0", () => {
    expectRejected({ ...base, landingTime: base.contactTime }, "non_positive_time");
  });

  it("rejects landing before contact", () => {
    expectRejected({ ...base, landingTime: 0.5 }, "non_positive_time");
  });

  it("accepts exactly 3 s and rejects 3.01 s", () => {
    const longServe = {
      ...base,
      contactTime: 0,
      servePoint: { x: -1, y: 4.5 },
      landingPoint: { x: 17, y: 4.5 },
    };
    expect(() => estimateServeSpeed({ ...longServe, landingTime: 3 })).not.toThrow();
    expectRejected({ ...longServe, landingTime: 3.01 }, "time_too_long");
    expect(() => estimateServeSpeed({ ...longServe, landingTime: 3.333 })).toThrow("3,33 s");
  });

  it("rejects speeds above 150 km/h", () => {
    // 22 m in 0.4 s → v0 ≈ 66 m/s ≈ 238 km/h
    expectRejected(
      { ...base, contactTime: 0, landingTime: 0.4, servePoint: { x: -4, y: 0 }, landingPoint: { x: 18, y: 0 } },
      "speed_too_high",
    );
  });

  it("rejects points that are (almost) identical", () => {
    expectRejected({ ...base, landingPoint: { ...base.servePoint } }, "distance_too_small");
  });

  it("rejects flight times shorter than two frames", () => {
    expectRejected({ ...base, contactTime: 0, landingTime: 0.06, frameDuration: 1 / 30 }, "time_too_short");
  });

  it("rejects non-finite numbers", () => {
    expectRejected({ ...base, landingTime: Number.NaN }, "invalid_number");
    expectRejected({ ...base, frameDuration: 0 }, "invalid_number");
  });
});
