import { describe, expect, it } from "vitest";
import { DRAG_K, CONTACT_HEIGHT, estimateServeSpeed, type ServeType } from "./physics";

/**
 * Accuracy check of the estimator against a "real" flight.
 *
 * The reference flight is simulated numerically with gravity AND quadratic
 * drag in the vertical plane (2D, no spin). For a given launch speed we search
 * the launch angle that lands the ball at distance D, read the flight time and
 * feed distance + time into the estimator. The estimator ignores gravity and
 * assumes a straight path, so this measures the model error.
 */

const G = 9.81;
const DT = 1e-4;

function simulate(speed: number, angle: number, height: number) {
  let vx = speed * Math.cos(angle);
  let vy = speed * Math.sin(angle);
  let x = 0;
  let y = height;
  let t = 0;
  while (y > 0 && t < 10) {
    const v = Math.hypot(vx, vy);
    vx -= DRAG_K * v * vx * DT;
    vy -= (G + DRAG_K * v * vy) * DT;
    x += vx * DT;
    y += vy * DT;
    t += DT;
  }
  return { x, t };
}

/** Flat trajectory (lower angle) that lands at `distance`, or null if unreachable. */
function flightTimeFor(speed: number, distance: number, height: number): number | null {
  let lo = -0.6;
  let hi = 0.6;
  if (simulate(speed, hi, height).x < distance) return null;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (simulate(speed, mid, height).x < distance) lo = mid;
    else hi = mid;
  }
  return simulate(speed, hi, height).t;
}

function relativeError(kmh: number, distance: number, serveType: ServeType) {
  const t = flightTimeFor(kmh / 3.6, distance, CONTACT_HEIGHT[serveType]);
  if (t === null) return null;
  const r = estimateServeSpeed({
    contactTime: 0,
    landingTime: t,
    frameDuration: 1 / 240,
    servePoint: { x: 0, y: 4.5 },
    landingPoint: { x: distance, y: 4.5 },
    serveType,
  });
  return (r.v0.kmh - kmh) / kmh;
}

const DISTANCES = [13, 16, 19];
const TYPES: ServeType[] = ["jump", "float", "standing"];

describe("estimator accuracy vs. simulated flight (gravity + drag)", () => {
  it("is within ±3 % for serves from 80 to 120 km/h", () => {
    for (const type of TYPES) {
      for (const kmh of [80, 90, 100, 110, 120]) {
        for (const d of DISTANCES) {
          const err = relativeError(kmh, d, type);
          expect(err, `${type} ${kmh} km/h ${d} m`).not.toBeNull();
          expect(Math.abs(err!), `${type} ${kmh} km/h ${d} m`).toBeLessThanOrEqual(0.03);
        }
      }
    }
  });

  it("is within ±8 % for serves from 60 to 80 km/h", () => {
    for (const type of TYPES) {
      for (const kmh of [60, 65, 70, 75]) {
        for (const d of DISTANCES) {
          const err = relativeError(kmh, d, type);
          if (err === null) continue; // ball cannot reach this distance on a flat path
          expect(Math.abs(err), `${type} ${kmh} km/h ${d} m`).toBeLessThanOrEqual(0.08);
        }
      }
    }
  });

  it("underestimates slow, high-arc serves (documented limitation)", () => {
    const err = relativeError(55, 19, "standing");
    expect(err).not.toBeNull();
    expect(err!).toBeLessThan(-0.05);
  });
});
