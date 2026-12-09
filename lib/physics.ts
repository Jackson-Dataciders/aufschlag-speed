/**
 * Serve speed estimation for indoor volleyball.
 *
 * Model: the ball travels along the straight line from the contact point
 * (at contact height h) to the landing point on the floor. Gravity is ignored,
 * air drag is quadratic: dv/dt = -k·v². Integrating gives
 *   x(t) = ln(1 + k·v0·t) / k   →   v0 = (e^(k·s) − 1) / (k·t)
 * for path length s and flight time t.
 */

import { formatNumber } from "./format";

export const SERVE_TYPES = ["jump", "float", "standing"] as const;
export type ServeType = (typeof SERVE_TYPES)[number];

/** Typical contact height in metres per serve type. */
export const CONTACT_HEIGHT: Record<ServeType, number> = {
  jump: 2.8,
  float: 2.5,
  standing: 2.2,
};

export const BALL = {
  /** Air density in kg/m³. */
  airDensity: 1.2,
  /** Drag coefficient of a sphere. */
  dragCoefficient: 0.47,
  /** Ball radius in m (circumference ≈ 66 cm). */
  radius: 0.105,
  /** Ball mass in kg. */
  mass: 0.27,
} as const;

/** Drag constant k = ρ·Cd·A / (2m) in 1/m. */
export const DRAG_K =
  (BALL.airDensity * BALL.dragCoefficient * Math.PI * BALL.radius ** 2) /
  (2 * BALL.mass);

export const LIMITS = {
  maxFlightTime: 3,
  maxSpeedKmh: 150,
  minDistance: 1,
  /** Tolerance per tapped point in m. */
  positionTolerance: 0.5,
  /** Tolerance per time mark in frames. */
  frameTolerance: 1,
} as const;

export const MS_TO_KMH = 3.6;

/**
 * Above this flight time (s) the ball usually flew a noticeable arc and the
 * straight-line model underestimates the speed (see physics.accuracy.test.ts).
 */
export const LONG_FLIGHT_TIME = 1.2;

export interface Point {
  x: number;
  y: number;
}

export interface EstimateInput {
  contactTime: number;
  landingTime: number;
  /** Duration of one frame in seconds (used for the uncertainty range). */
  frameDuration: number;
  servePoint: Point;
  landingPoint: Point;
  serveType: ServeType;
  /** Overrides the default contact height of the serve type (metres). */
  contactHeight?: number;
}

export interface SpeedValue {
  ms: number;
  kmh: number;
  minMs: number;
  maxMs: number;
  minKmh: number;
  maxKmh: number;
}

export interface EstimateResult {
  distance: number;
  contactHeight: number;
  path: number;
  flightTime: number;
  frameDuration: number;
  vAvg: SpeedValue;
  v0: SpeedValue;
}

export type EstimateErrorCode =
  | "invalid_number"
  | "non_positive_time"
  | "time_too_long"
  | "time_too_short"
  | "distance_too_small"
  | "speed_too_high";

/** Thrown for implausible input. `message` is German and shown to the user. */
export class EstimateError extends Error {
  constructor(
    public readonly code: EstimateErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "EstimateError";
  }
}

export function horizontalDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function pathLength(distance: number, height: number): number {
  return Math.hypot(distance, height);
}

/** Speed at contact (m/s) from path length (m) and flight time (s), with quadratic drag. */
export function contactSpeed(path: number, time: number, k: number = DRAG_K): number {
  return Math.expm1(k * path) / (k * time);
}

export function averageSpeed(path: number, time: number): number {
  return path / time;
}

function speedValue(ms: number, minMs: number, maxMs: number): SpeedValue {
  return {
    ms,
    kmh: ms * MS_TO_KMH,
    minMs,
    maxMs,
    minKmh: minMs * MS_TO_KMH,
    maxKmh: maxMs * MS_TO_KMH,
  };
}

function formatKmh(ms: number): string {
  return `${Math.round(ms * MS_TO_KMH)} km/h`;
}

export function estimateServeSpeed(input: EstimateInput): EstimateResult {
  const numbers = [
    input.contactTime,
    input.landingTime,
    input.frameDuration,
    input.servePoint.x,
    input.servePoint.y,
    input.landingPoint.x,
    input.landingPoint.y,
    input.contactHeight ?? 0,
  ];
  if (!numbers.every(Number.isFinite) || input.frameDuration <= 0) {
    throw new EstimateError("invalid_number", "Ungültige Eingabe: Alle Werte müssen Zahlen sein.");
  }

  const flightTime = input.landingTime - input.contactTime;
  if (flightTime <= 0) {
    throw new EstimateError(
      "non_positive_time",
      "Die Landung muss nach dem Ballkontakt liegen. Prüfe die beiden markierten Zeitpunkte.",
    );
  }
  if (flightTime > LIMITS.maxFlightTime) {
    throw new EstimateError(
      "time_too_long",
      `Die Flugzeit ist mit ${formatNumber(flightTime, 2)} s länger als ${LIMITS.maxFlightTime} s. ` +
        "Ein Aufschlag dauert meist unter 2 s. Ist das Video eine verlangsamt abgespielte Zeitlupe " +
        "(z. B. vom iPhone exportiert oder geteilt)? Dann nimm die Originaldatei.",
    );
  }

  const timeTolerance = LIMITS.frameTolerance * input.frameDuration;
  const minTime = flightTime - 2 * timeTolerance;
  const maxTime = flightTime + 2 * timeTolerance;
  if (minTime <= 0) {
    throw new EstimateError(
      "time_too_short",
      "Die Flugzeit ist kürzer als zwei Videobilder. Prüfe die markierten Zeitpunkte " +
        "oder nimm ein Video mit höherer Bildrate.",
    );
  }

  const distance = horizontalDistance(input.servePoint, input.landingPoint);
  if (distance < LIMITS.minDistance) {
    throw new EstimateError(
      "distance_too_small",
      "Abschlag- und Landepunkt liegen weniger als 1 m auseinander. Setze die beiden Punkte im Feld.",
    );
  }

  const contactHeight = input.contactHeight ?? CONTACT_HEIGHT[input.serveType];
  const path = pathLength(distance, contactHeight);

  const positionTolerance = 2 * LIMITS.positionTolerance;
  const minPath = pathLength(Math.max(0, distance - positionTolerance), contactHeight);
  const maxPath = pathLength(distance + positionTolerance, contactHeight);

  const v0 = contactSpeed(path, flightTime);
  if (v0 * MS_TO_KMH > LIMITS.maxSpeedKmh) {
    throw new EstimateError(
      "speed_too_high",
      `Das ergibt ${formatKmh(v0)}, mehr als ${LIMITS.maxSpeedKmh} km/h sind unrealistisch. ` +
        "Prüfe die Zeitpunkte (zu kurze Flugzeit?) und die Punkte im Feld (zu weit auseinander?).",
    );
  }

  return {
    distance,
    contactHeight,
    path,
    flightTime,
    frameDuration: input.frameDuration,
    vAvg: speedValue(
      averageSpeed(path, flightTime),
      averageSpeed(minPath, maxTime),
      averageSpeed(maxPath, minTime),
    ),
    v0: speedValue(
      v0,
      contactSpeed(minPath, maxTime),
      contactSpeed(maxPath, minTime),
    ),
  };
}
