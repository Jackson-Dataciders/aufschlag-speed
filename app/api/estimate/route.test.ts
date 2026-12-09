import { describe, expect, it } from "vitest";
import { POST } from "./route";

const valid = {
  contactTime: 1.0,
  landingTime: 1.8,
  frameDuration: 1 / 240,
  servePoint: { x: -1, y: 4.5 },
  landingPoint: { x: 15, y: 4.5 },
  serveType: "jump",
};

function call(body: unknown) {
  return POST(
    new Request("http://localhost/api/estimate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

describe("POST /api/estimate", () => {
  it("returns the estimate for a valid body", async () => {
    const res = await call(valid);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.v0.ms).toBeCloseTo(27.63165, 4);
    expect(json.vAvg.kmh).toBeCloseTo(73.0942, 3);
    expect(json.v0.minKmh).toBeLessThan(json.v0.kmh);
    expect(json.v0.maxKmh).toBeGreaterThan(json.v0.kmh);
  });

  it("accepts the serve point 4 m behind the baseline and a landing point outside", async () => {
    const res = await call({
      ...valid,
      landingTime: 2.1,
      servePoint: { x: -4, y: 4 },
      landingPoint: { x: 19, y: 10 },
    });
    expect(res.status).toBe(200);
  });

  it("accepts an optional contact height", async () => {
    const res = await call({ ...valid, contactHeight: 0 });
    expect((await res.json()).path).toBeCloseTo(16, 9);
  });

  const invalidBodies: [string, unknown][] = [
    ["broken JSON", "{ contactTime: "],
    ["empty body", ""],
    ["null", null],
    ["array", []],
    ["missing field", { ...valid, landingTime: undefined }],
    ["string instead of number", { ...valid, contactTime: "1.0" }],
    ["negative time", { ...valid, contactTime: -1 }],
    ["zero frame duration", { ...valid, frameDuration: 0 }],
    ["frame duration below 15 fps", { ...valid, frameDuration: 0.1 }],
    ["unknown serve type", { ...valid, serveType: "underhand" }],
    ["point far outside", { ...valid, landingPoint: { x: 40, y: 4 } }],
    ["point missing y", { ...valid, servePoint: { x: 0 } }],
    ["landing before contact", { ...valid, landingTime: 0.5 }],
    ["flight time > 3 s", { ...valid, landingTime: 4.5 }],
    ["speed > 150 km/h", { ...valid, landingTime: 1.3, servePoint: { x: -4, y: 0 }, landingPoint: { x: 18, y: 0 } }],
    ["identical points", { ...valid, landingPoint: valid.servePoint }],
  ];

  for (const [name, body] of invalidBodies) {
    it(`returns 400 with a German message for ${name}`, async () => {
      const res = await call(body);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(typeof json.error).toBe("string");
      expect(json.error.length).toBeGreaterThan(10);
    });
  }

  it("lists the invalid fields", async () => {
    const res = await call({ ...valid, contactTime: "x", serveType: "x" });
    const json = await res.json();
    expect(json.issues.map((i: { path: string }) => i.path).sort()).toEqual(["contactTime", "serveType"]);
  });

  it("returns the plausibility code", async () => {
    const res = await call({ ...valid, landingTime: 4.5 });
    expect((await res.json()).code).toBe("time_too_long");
  });
});
