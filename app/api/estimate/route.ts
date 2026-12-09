import { NextResponse } from "next/server";
import { EstimateError, estimateServeSpeed } from "@/lib/physics";
import { estimateRequestSchema } from "@/lib/schema";

/**
 * POST /api/estimate
 * Body: { contactTime, landingTime, frameDuration, servePoint {x,y},
 *         landingPoint {x,y}, serveType, contactHeight? }
 * 200 → EstimateResult, 400 → { error, issues? }
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Die Anfrage enthält kein gültiges JSON.");
  }

  const parsed = estimateRequestSchema.safeParse(body);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    return badRequest("Ungültige Eingabe. Bitte prüfe Zeitpunkte und Punkte im Feld.", issues);
  }

  try {
    return NextResponse.json(estimateServeSpeed(parsed.data));
  } catch (error) {
    if (error instanceof EstimateError) {
      return badRequest(error.message, undefined, error.code);
    }
    throw error;
  }
}

function badRequest(error: string, issues?: { path: string; message: string }[], code?: string) {
  return NextResponse.json({ error, code, issues }, { status: 400 });
}
