"use client";

import { useRef, useState } from "react";
import type { Point } from "@/lib/physics";
import { AREA } from "@/lib/schema";
import { horizontalDistance } from "@/lib/physics";
import { formatNumber } from "@/lib/format";

type MarkerKey = "serve" | "landing";

interface Props {
  servePoint: Point | null;
  landingPoint: Point | null;
  onChange: (key: MarkerKey, point: Point) => void;
}

const WIDTH = AREA.maxX - AREA.minX;
const HEIGHT = AREA.maxY - AREA.minY;
const COURT_LENGTH = 18;
const COURT_WIDTH = 9;
const NET_X = COURT_LENGTH / 2;

const MARKERS: Record<MarkerKey, { label: string; letter: string; color: string }> = {
  serve: { label: "Abschlag", letter: "A", color: "#2563eb" },
  landing: { label: "Landung", letter: "L", color: "#dc2626" },
};

function clampRound(value: number, min: number, max: number) {
  return Math.round(Math.min(max, Math.max(min, value)) * 10) / 10;
}

/**
 * Top-down indoor volleyball court (18 × 9 m) with run-off. Coordinates are
 * metres with the origin at a court corner: x along the length, y across.
 * The SVG viewBox is in metres too, so no conversion is needed besides the
 * screen → SVG transform.
 */
export function CourtDiagram({ servePoint, landingPoint, onChange }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<MarkerKey | null>(null);

  function toCourt(event: React.PointerEvent): Point | null {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return null;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return {
      x: clampRound(p.x, AREA.minX, AREA.maxX),
      y: clampRound(p.y, AREA.minY, AREA.maxY),
    };
  }

  function handleBackgroundClick(event: React.PointerEvent) {
    if (dragging) return;
    const p = toCourt(event);
    if (!p) return;
    if (!servePoint) onChange("serve", p);
    else if (!landingPoint) onChange("landing", p);
  }

  function startDrag(key: MarkerKey, event: React.PointerEvent) {
    event.stopPropagation();
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    setDragging(key);
  }

  function moveDrag(key: MarkerKey, event: React.PointerEvent) {
    if (dragging !== key) return;
    const p = toCourt(event);
    if (p) onChange(key, p);
  }

  function endDrag(event: React.PointerEvent) {
    event.stopPropagation();
    setDragging(null);
  }

  const distance = servePoint && landingPoint ? horizontalDistance(servePoint, landingPoint) : null;

  const hint = !servePoint
    ? "Tippe ins Feld, wo aufgeschlagen wurde (Standort beim Ballkontakt)."
    : !landingPoint
      ? "Tippe jetzt, wo der Ball gelandet ist."
      : "Beide Punkte gesetzt. Zum Korrigieren die Marker ziehen.";

  return (
    <div>
      {/* Fixed height: a changing line count would move the court under the user's finger. */}
      <p className="mb-2 flex min-h-[3.75rem] items-end text-sm font-medium text-slate-700 sm:min-h-10" aria-live="polite">
        {hint}
      </p>
      <svg
        ref={svgRef}
        viewBox={`${AREA.minX} ${AREA.minY} ${WIDTH} ${HEIGHT}`}
        className="w-full touch-manipulation select-none rounded-lg"
        role="img"
        aria-label="Volleyballfeld von oben, 18 mal 9 Meter. Tippen setzt Abschlag- und Landepunkt."
        onPointerUp={handleBackgroundClick}
      >
        {/* run-off */}
        <rect x={AREA.minX} y={AREA.minY} width={WIDTH} height={HEIGHT} fill="#e2e8f0" />
        {/* court */}
        <rect x={0} y={0} width={COURT_LENGTH} height={COURT_WIDTH} fill="#fb923c" fillOpacity={0.35} />
        <g fill="none" stroke="#ffffff" strokeWidth={0.1}>
          <rect x={0} y={0} width={COURT_LENGTH} height={COURT_WIDTH} />
          {/* attack lines 3 m from the net */}
          <line x1={NET_X - 3} y1={0} x2={NET_X - 3} y2={COURT_WIDTH} />
          <line x1={NET_X + 3} y1={0} x2={NET_X + 3} y2={COURT_WIDTH} />
        </g>
        {/* net */}
        <line x1={NET_X} y1={-0.8} x2={NET_X} y2={COURT_WIDTH + 0.8} stroke="#0f172a" strokeWidth={0.18} />
        <circle cx={NET_X} cy={-0.8} r={0.2} fill="#0f172a" />
        <circle cx={NET_X} cy={COURT_WIDTH + 0.8} r={0.2} fill="#0f172a" />

        {/* labels */}
        <g fontSize={0.75} fill="#334155" textAnchor="middle" pointerEvents="none">
          <text x={NET_X} y={-1.4}>Netz</text>
          <text x={NET_X - 3} y={COURT_WIDTH + 1.1}>3 m</text>
          <text x={NET_X + 3} y={COURT_WIDTH + 1.1}>3 m</text>
          <text x={-2.2} y={-1.7} fontSize={0.65}>Aufschlag-</text>
          <text x={-2.2} y={-0.9} fontSize={0.65}>zone</text>
          <text x={COURT_LENGTH + 2.2} y={-1.7} fontSize={0.65}>Aufschlag-</text>
          <text x={COURT_LENGTH + 2.2} y={-0.9} fontSize={0.65}>zone</text>
          <text x={COURT_LENGTH / 4} y={COURT_WIDTH + 2.3} fontSize={0.6}>
            18 × 9 m · Grundlinien links und rechts
          </text>
        </g>

        {/* flight line */}
        {servePoint && landingPoint && (
          <g pointerEvents="none">
            <line
              x1={servePoint.x}
              y1={servePoint.y}
              x2={landingPoint.x}
              y2={landingPoint.y}
              stroke="#0f172a"
              strokeWidth={0.1}
              strokeDasharray="0.4 0.25"
            />
            <text
              x={(servePoint.x + landingPoint.x) / 2}
              y={(servePoint.y + landingPoint.y) / 2 - 0.5}
              fontSize={0.8}
              fontWeight={700}
              textAnchor="middle"
              fill="#0f172a"
              stroke="#ffffff"
              strokeWidth={0.15}
              paintOrder="stroke"
            >
              {formatNumber(distance!, 1)} m
            </text>
          </g>
        )}

        {(["serve", "landing"] as const).map((key) => {
          const p = key === "serve" ? servePoint : landingPoint;
          if (!p) return null;
          const m = MARKERS[key];
          return (
            <g
              key={key}
              transform={`translate(${p.x} ${p.y})`}
              style={{ touchAction: "none", cursor: dragging === key ? "grabbing" : "grab" }}
              onPointerDown={(e) => startDrag(key, e)}
              onPointerMove={(e) => moveDrag(key, e)}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              role="button"
              aria-label={`${m.label}-Marker, x ${formatNumber(p.x, 1)} m, y ${formatNumber(p.y, 1)} m. Zum Verschieben ziehen.`}
            >
              {/* large invisible touch target */}
              <circle r={1.2} fill="transparent" />
              <circle r={0.55} fill={m.color} stroke="#ffffff" strokeWidth={0.12} />
              <text
                fontSize={0.6}
                fontWeight={700}
                fill="#ffffff"
                textAnchor="middle"
                dominantBaseline="central"
                pointerEvents="none"
              >
                {m.letter}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700">
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-full bg-blue-600" /> A = Abschlag
          {servePoint && <span className="text-slate-500"> ({formatNumber(servePoint.x, 1)} | {formatNumber(servePoint.y, 1)})</span>}
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-full bg-red-600" /> L = Landung
          {landingPoint && <span className="text-slate-500"> ({formatNumber(landingPoint.x, 1)} | {formatNumber(landingPoint.y, 1)})</span>}
        </span>
        <span className="font-semibold">
          Distanz: {distance !== null ? `${formatNumber(distance, 1)} m` : "–"}
        </span>
      </div>
    </div>
  );
}
