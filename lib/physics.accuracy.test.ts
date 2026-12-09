import { describe, expect, it } from "vitest";
import { CONTACT_HEIGHT, DRAG_K, LONG_FLIGHT_TIME, estimateServeSpeed, type ServeType } from "./physics";

/**
 * Accuracy check of the estimator against a "real" flight.
 *
 * The reference flight is simulated numerically with gravity AND quadratic
 * drag in the vertical plane (2D, no spin). For a given launch speed we search
 * the (flat) launch angle that lands the ball at distance D, read the flight
 * time and feed distance + time into the estimator. The estimator ignores
 * gravity and assumes a straight path, so this measures the model error.
 *
 * Findings (see README): the error depends on how much the ball arcs, which
 * shows in the flight time. Up to ~1.2 s the estimate is within a few
 * percent; longer, loopy serves are underestimated.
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

/** Flight time of the flat trajectory that lands at `distance`, or null if unreachable. */
function flightTimeFor(speed: number, distance: number, height: number): number | null {
  let lo = -0.6;
  let hi = 0.6;
  if (simulate(speed, hi, height).x < distance) return null;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (simulate(speed, mid, height).x < distance) lo = mid;
    else hi = mid;
  }
  return simulate(speed, hi, height).t;
}

interface Case {
  type: ServeType;
  kmh: number;
  distance: number;
  flightTime: number;
  error: number;
}

function evaluate(type: ServeType, kmh: number, distance: number): Case | null {
  const flightTime = flightTimeFor(kmh / 3.6, distance, CONTACT_HEIGHT[type]);
  if (flightTime === null) return null;
  const r = estimateServeSpeed({
    contactTime: 0,
    landingTime: flightTime,
    frameDuration: 1 / 240,
    servePoint: { x: 0, y: 4.5 },
    landingPoint: { x: distance, y: 4.5 },
    serveType: type,
  });
  return { type, kmh, distance, flightTime, error: (r.v0.kmh - kmh) / kmh };
}

const TYPES: ServeType[] = ["jump", "float", "standing"];
const label = (c: Case) => `${c.type} ${c.kmh} km/h ${c.distance} m (t = ${c.flightTime.toFixed(2)} s)`;

describe("estimator accuracy vs. simulated flight (gravity + drag)", () => {
  it("is within ±3 % for fast serves (80–120 km/h) landing 13–19 m away", () => {
    for (const type of TYPES) {
      for (const kmh of [80, 90, 100, 110, 120]) {
        for (const distance of [13, 16, 19]) {
          const c = evaluate(type, kmh, distance);
          expect(c, `${type} ${kmh} km/h ${distance} m`).not.toBeNull();
          expect(Math.abs(c!.error), label(c!)).toBeLessThanOrEqual(0.03);
        }
      }
    }
  });

  it(`is within −4 % … +5 % for every serve with flight time ≤ ${LONG_FLIGHT_TIME} s (10–22 m, 50–130 km/h)`, () => {
    let checked = 0;
    for (const type of TYPES) {
      for (let kmh = 50; kmh <= 130; kmh += 10) {
        for (let distance = 10; distance <= 22; distance += 2) {
          const c = evaluate(type, kmh, distance);
          if (!c || c.flightTime > LONG_FLIGHT_TIME) continue;
          checked++;
          expect(c.error, label(c)).toBeGreaterThanOrEqual(-0.04);
          expect(c.error, label(c)).toBeLessThanOrEqual(0.05);
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it("underestimates long, high-arc serves (documented limitation, shown as a hint in the app)", () => {
    const c = evaluate("standing", 65, 19)!;
    expect(c.flightTime).toBeGreaterThan(LONG_FLIGHT_TIME);
    expect(c.error).toBeLessThan(-0.08);
  });
});
