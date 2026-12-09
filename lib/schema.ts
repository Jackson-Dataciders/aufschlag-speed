import { z } from "zod";
import { SERVE_TYPES } from "./physics";

/** Diagram bounds in metres: court 18 × 9 m plus run-off. */
export const AREA = {
  minX: -5,
  maxX: 23,
  minY: -3,
  maxY: 12,
} as const;

const time = z.number({ error: "muss eine Zahl sein" }).finite().min(0, "darf nicht negativ sein").max(3600);

const point = z.object({
  x: z.number({ error: "muss eine Zahl sein" }).finite().min(AREA.minX).max(AREA.maxX),
  y: z.number({ error: "muss eine Zahl sein" }).finite().min(AREA.minY).max(AREA.maxY),
});

export const estimateRequestSchema = z.object({
  contactTime: time,
  landingTime: time,
  frameDuration: z
    .number({ error: "muss eine Zahl sein" })
    .finite()
    .gt(0, "muss größer als 0 sein")
    .max(1 / 15, "höchstens 1/15 s (mindestens 15 fps)"),
  servePoint: point,
  landingPoint: point,
  serveType: z.enum(SERVE_TYPES, { error: "muss jump, float oder standing sein" }),
  contactHeight: z.number().finite().min(0).max(4).optional(),
});

export type EstimateRequest = z.infer<typeof estimateRequestSchema>;
