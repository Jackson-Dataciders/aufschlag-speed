/**
 * Frame clock: maps video time ↔ frame index.
 *
 * Browsers do not expose a video's frame rate, and phone slow-motion files
 * often have variable frame timing or edit lists. When the MP4/MOV sample
 * table can be read we use the real presentation time of every frame
 * ("table" clock). Otherwise the user picks a fixed fps ("fixed" clock).
 *
 * All functions here are pure so they can be unit-tested without a browser.
 */

export type FrameClock =
  | { kind: "table"; times: number[]; duration: number }
  | { kind: "fixed"; fps: number; duration: number };

export interface RawSample {
  /** Composition (presentation) timestamp in track timescale units. */
  cts: number;
  /** Sample duration in track timescale units. */
  duration: number;
}

export interface EditInfo {
  /** media_time of the first non-empty edit, in track timescale units (−1 = empty edit). */
  mediaTime: number;
  /** Total duration of leading empty edits, in seconds. */
  emptyOffset: number;
}

export interface EditListEntry {
  /** In movie timescale units. */
  segment_duration: number;
  /** In track (media) timescale units, −1 for an empty edit. */
  media_time: number;
}

/**
 * Reduces an edit list (elst) to what matters for presentation times:
 * leading empty edits shift the video later, the first real edit says at
 * which media time presentation starts.
 */
export function editInfoFromEntries(entries: EditListEntry[] | undefined, movieTimescale: number): EditInfo {
  let emptyOffset = 0;
  for (const entry of entries ?? []) {
    if (entry.media_time === -1) {
      if (movieTimescale > 0) emptyOffset += entry.segment_duration / movieTimescale;
      continue;
    }
    return { mediaTime: entry.media_time, emptyOffset };
  }
  return { mediaTime: 0, emptyOffset };
}

/** Tolerance (s) when comparing a playback position with frame start times. */
const EPS = 1e-6;

/**
 * Converts the sample table of a video track into sorted presentation start
 * times in seconds, on the same time axis as `HTMLVideoElement.currentTime`.
 *
 * - Samples are sorted by CTS, so B-frame reordering does not matter.
 * - The edit list's media_time is subtracted (e.g. iPhone/ffmpeg files often
 *   start presentation one or two frames into the media).
 * - Frames that start before the edit are dropped.
 */
export function buildFrameTimes(
  samples: RawSample[],
  timescale: number,
  edit: EditInfo = { mediaTime: 0, emptyOffset: 0 },
): number[] {
  if (!(timescale > 0)) return [];
  const mediaTime = edit.mediaTime > 0 ? edit.mediaTime : 0;
  const sorted = samples.map((s) => s.cts).sort((a, b) => a - b);
  const times: number[] = [];
  for (const cts of sorted) {
    const t = (cts - mediaTime) / timescale + edit.emptyOffset;
    if (t < -EPS) continue;
    const rounded = Math.max(0, t);
    if (times.length > 0 && rounded - times[times.length - 1] < EPS) continue;
    times.push(rounded);
  }
  return times;
}

/** Median frame duration (s) of a table clock. */
export function medianFrameDuration(times: number[]): number | null {
  if (times.length < 2) return null;
  const deltas: number[] = [];
  for (let i = 1; i < times.length; i++) deltas.push(times[i] - times[i - 1]);
  deltas.sort((a, b) => a - b);
  const mid = Math.floor(deltas.length / 2);
  return deltas.length % 2 ? deltas[mid] : (deltas[mid - 1] + deltas[mid]) / 2;
}

/** Nominal frames per second, rounded to a whole number. */
export function nominalFps(clock: FrameClock): number | null {
  if (clock.kind === "fixed") return clock.fps;
  const d = medianFrameDuration(clock.times);
  return d ? Math.round(1 / d) : null;
}

export function frameCount(clock: FrameClock): number {
  if (clock.kind === "table") return clock.times.length;
  return Math.max(1, Math.ceil(clock.duration * clock.fps - EPS));
}

/** Index of the frame shown at `time` (the last frame starting at or before it). */
export function frameIndexAt(clock: FrameClock, time: number): number {
  const count = frameCount(clock);
  if (clock.kind === "fixed") {
    return clamp(Math.floor(time * clock.fps + EPS), 0, count - 1);
  }
  const { times } = clock;
  let lo = 0;
  let hi = times.length - 1;
  if (time < times[0]) return 0;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (times[mid] <= time + EPS) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Start time (s) of frame `index`. */
export function frameStart(clock: FrameClock, index: number): number {
  const i = clamp(index, 0, frameCount(clock) - 1);
  return clock.kind === "fixed" ? i / clock.fps : clock.times[i];
}

/** Duration (s) of frame `index`. The last frame lasts until the end of the video. */
export function frameDurationAt(clock: FrameClock, index: number): number {
  if (clock.kind === "fixed") return 1 / clock.fps;
  const { times } = clock;
  const i = clamp(index, 0, times.length - 1);
  if (i < times.length - 1) return times[i + 1] - times[i];
  const fallback = medianFrameDuration(times) ?? 1 / 30;
  const rest = clock.duration - times[i];
  return rest > EPS ? Math.min(rest, fallback * 2) : fallback;
}

/**
 * Time to seek to for showing frame `index`: the middle of the frame.
 * Seeking exactly to a frame boundary can show the previous frame in some
 * browsers because of rounding, the middle is always safe.
 */
export function seekTimeFor(clock: FrameClock, index: number): number {
  const i = clamp(index, 0, frameCount(clock) - 1);
  return frameStart(clock, i) + frameDurationAt(clock, i) / 2;
}

/** Frame index after stepping `delta` frames from the frame at `time`. */
export function stepFrame(clock: FrameClock, time: number, delta: number): number {
  return clamp(frameIndexAt(clock, time) + delta, 0, frameCount(clock) - 1);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
