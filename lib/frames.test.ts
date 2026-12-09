import { describe, expect, it } from "vitest";
import {
  buildFrameTimes,
  editInfoFromEntries,
  frameCount,
  frameDurationAt,
  frameIndexAt,
  frameStart,
  medianFrameDuration,
  nominalFps,
  seekTimeFor,
  stepFrame,
  type FrameClock,
} from "./frames";

/** Constant-rate samples: n frames, `delta` units each. */
function constantSamples(n: number, delta: number) {
  return Array.from({ length: n }, (_, i) => ({ cts: i * delta, duration: delta }));
}

describe("buildFrameTimes", () => {
  it("converts a 240 fps table (timescale 600) to seconds", () => {
    // iPhone uses timescale 600; 240 fps → 2.5 units per frame is not an
    // integer, so use timescale 2400 with 10 units per frame instead.
    const times = buildFrameTimes(constantSamples(5, 10), 2400);
    expect(times).toEqual([0, 10 / 2400, 20 / 2400, 30 / 2400, 40 / 2400]);
  });

  it("sorts B-frame reordered samples by presentation time", () => {
    const samples = [0, 3, 1, 2, 6, 4, 5].map((i) => ({ cts: i * 100, duration: 100 }));
    expect(buildFrameTimes(samples, 3000)).toEqual([0, 1, 2, 3, 4, 5, 6].map((i) => (i * 100) / 3000));
  });

  it("subtracts the edit list media_time and drops frames before it", () => {
    // Typical ffmpeg/iPhone file: presentation starts 2 frames into the media
    const times = buildFrameTimes(constantSamples(6, 512), 15360, { mediaTime: 1024, emptyOffset: 0 });
    expect(times).toHaveLength(4);
    expect(times[0]).toBe(0);
    expect(times[1]).toBeCloseTo(512 / 15360, 12);
  });

  it("adds leading empty edits", () => {
    const times = buildFrameTimes(constantSamples(3, 100), 1000, { mediaTime: 0, emptyOffset: 0.5 });
    expect(times).toEqual([0.5, 0.6, 0.7]);
  });

  it("keeps variable frame timing", () => {
    const samples = [0, 100, 140, 180, 280].map((cts) => ({ cts, duration: 0 }));
    expect(buildFrameTimes(samples, 1000)).toEqual([0, 0.1, 0.14, 0.18, 0.28]);
  });

  it("ignores duplicate timestamps and invalid timescales", () => {
    expect(buildFrameTimes([{ cts: 0, duration: 1 }, { cts: 0, duration: 1 }], 30)).toEqual([0]);
    expect(buildFrameTimes(constantSamples(3, 1), 0)).toEqual([]);
  });
});

describe("editInfoFromEntries", () => {
  it("returns zero without an edit list", () => {
    expect(editInfoFromEntries(undefined, 1000)).toEqual({ mediaTime: 0, emptyOffset: 0 });
  });

  it("uses the media_time of the first real edit", () => {
    expect(editInfoFromEntries([{ segment_duration: 5000, media_time: 1024 }], 1000)).toEqual({
      mediaTime: 1024,
      emptyOffset: 0,
    });
  });

  it("adds leading empty edits in movie timescale", () => {
    expect(
      editInfoFromEntries(
        [
          { segment_duration: 250, media_time: -1 },
          { segment_duration: 4000, media_time: 0 },
        ],
        1000,
      ),
    ).toEqual({ mediaTime: 0, emptyOffset: 0.25 });
  });
});

describe("table clock (120 fps)", () => {
  const times = buildFrameTimes(constantSamples(120, 1), 120);
  const clock: FrameClock = { kind: "table", times, duration: 1 };

  it("detects fps and frame duration", () => {
    expect(nominalFps(clock)).toBe(120);
    expect(medianFrameDuration(times)).toBeCloseTo(1 / 120, 12);
    expect(frameCount(clock)).toBe(120);
  });

  it("finds the frame shown at a time", () => {
    expect(frameIndexAt(clock, 0)).toBe(0);
    expect(frameIndexAt(clock, 0.5)).toBe(60);
    expect(frameIndexAt(clock, 0.5 - 1e-4)).toBe(59);
    expect(frameIndexAt(clock, 60 / 120 + 1e-9)).toBe(60); // float noise at a boundary
    expect(frameIndexAt(clock, 5)).toBe(119);
    expect(frameIndexAt(clock, -1)).toBe(0);
  });

  it("steps exactly 1 and 10 frames and clamps at the ends", () => {
    const t = seekTimeFor(clock, 50);
    expect(stepFrame(clock, t, 1)).toBe(51);
    expect(stepFrame(clock, t, -1)).toBe(49);
    expect(stepFrame(clock, t, 10)).toBe(60);
    expect(stepFrame(clock, t, -10)).toBe(40);
    expect(stepFrame(clock, seekTimeFor(clock, 2), -10)).toBe(0);
    expect(stepFrame(clock, seekTimeFor(clock, 115), 10)).toBe(119);
  });

  it("seeks to the middle of a frame, which maps back to the same frame", () => {
    for (let i = 0; i < 120; i++) {
      const t = seekTimeFor(clock, i);
      expect(t).toBeCloseTo(frameStart(clock, i) + 1 / 240, 12);
      expect(frameIndexAt(clock, t)).toBe(i);
    }
  });

  it("stepping 1 frame repeatedly visits every frame", () => {
    let t = seekTimeFor(clock, 0);
    for (let i = 1; i < 120; i++) {
      const next = stepFrame(clock, t, 1);
      expect(next).toBe(i);
      t = seekTimeFor(clock, next);
    }
  });
});

describe("variable frame timing", () => {
  const clock: FrameClock = { kind: "table", times: [0, 0.1, 0.14, 0.18, 0.22, 0.32], duration: 0.42 };

  it("uses the real duration of each frame", () => {
    expect(medianFrameDuration(clock.times)).toBeCloseTo(0.04, 12);
    expect(frameDurationAt(clock, 0)).toBeCloseTo(0.1, 12);
    expect(frameDurationAt(clock, 1)).toBeCloseTo(0.04, 12);
    expect(frameDurationAt(clock, 5)).toBeCloseTo(0.08, 12); // last frame: capped at 2 × median
    expect(seekTimeFor(clock, 1)).toBeCloseTo(0.12, 12);
    expect(stepFrame(clock, 0.12, 2)).toBe(3);
  });
});

describe("fixed clock fallback", () => {
  const clock: FrameClock = { kind: "fixed", fps: 60, duration: 2 };

  it("steps in 1/fps increments", () => {
    expect(frameCount(clock)).toBe(120);
    expect(frameIndexAt(clock, 1)).toBe(60);
    expect(frameStart(clock, 61)).toBeCloseTo(61 / 60, 12);
    expect(frameDurationAt(clock, 3)).toBeCloseTo(1 / 60, 12);
    expect(stepFrame(clock, seekTimeFor(clock, 30), 10)).toBe(40);
    expect(stepFrame(clock, seekTimeFor(clock, 119), 1)).toBe(119);
    expect(nominalFps(clock)).toBe(60);
  });
});
