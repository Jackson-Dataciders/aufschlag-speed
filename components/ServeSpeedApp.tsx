"use client";

import { useCallback, useState } from "react";
import { CourtDiagram } from "./CourtDiagram";
import { FilmingTips, MethodExplanation } from "./InfoSections";
import { ResultCard } from "./ResultCard";
import { StepCard } from "./StepCard";
import { VideoMarker, type Mark, type MarkKey } from "./VideoMarker";
import { medianFrameDuration, type FrameClock } from "@/lib/frames";
import { CONTACT_HEIGHT, type EstimateResult, type Point, type ServeType } from "@/lib/physics";
import { formatNumber } from "@/lib/format";

const SERVE_OPTIONS: { value: ServeType; label: string; help: string }[] = [
  { value: "jump", label: "Sprungaufschlag", help: "mit Anlauf und Sprung, hart geschlagen" },
  { value: "float", label: "Flatter", help: "ohne Drall, meist mit kleinem Sprung" },
  { value: "standing", label: "Stand", help: "aus dem Stand, Füße am Boden" },
];

function frameDurationOf(clock: FrameClock): number {
  if (clock.kind === "fixed") return 1 / clock.fps;
  return medianFrameDuration(clock.times) ?? 1 / 30;
}

export function ServeSpeedApp() {
  const [clock, setClock] = useState<FrameClock | null>(null);
  const [marks, setMarks] = useState<Record<MarkKey, Mark | null>>({ contact: null, landing: null });
  const [points, setPoints] = useState<{ serve: Point | null; landing: Point | null }>({
    serve: null,
    landing: null,
  });
  const [serveType, setServeType] = useState<ServeType>("jump");
  const [result, setResult] = useState<EstimateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Any change of the input makes an old result stale.
  const invalidate = useCallback(() => {
    setResult(null);
    setError(null);
  }, []);

  const handleClockChange = useCallback(
    (next: FrameClock | null) => {
      setClock(next);
      invalidate();
    },
    [invalidate],
  );

  const handleNewVideo = useCallback(() => {
    setMarks({ contact: null, landing: null });
    invalidate();
  }, [invalidate]);

  function handleMark(key: MarkKey, mark: Mark | null) {
    setMarks((m) => ({ ...m, [key]: mark }));
    invalidate();
  }

  function handlePoint(key: "serve" | "landing", point: Point) {
    setPoints((p) => ({ ...p, [key]: point }));
    invalidate();
  }

  const flightTime = marks.contact && marks.landing ? marks.landing.time - marks.contact.time : null;
  const step1Done = Boolean(clock && flightTime !== null && flightTime > 0);
  const step2Done = Boolean(points.serve && points.landing);

  const missing: string[] = [];
  if (!clock) missing.push("Video wählen");
  if (!marks.contact) missing.push("Ballkontakt markieren");
  if (!marks.landing) missing.push("Landung markieren");
  if (flightTime !== null && flightTime <= 0) missing.push("Landung nach dem Ballkontakt markieren");
  if (!points.serve) missing.push("Abschlagpunkt setzen");
  if (!points.landing) missing.push("Landepunkt setzen");

  async function calculate() {
    if (!clock || !marks.contact || !marks.landing || !points.serve || !points.landing) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/estimate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contactTime: marks.contact.time,
          landingTime: marks.landing.time,
          frameDuration: frameDurationOf(clock),
          servePoint: points.serve,
          landingPoint: points.landing,
          serveType,
        }),
      });
      const json = await response.json();
      if (!response.ok) setError(json.error ?? "Die Berechnung ist fehlgeschlagen.");
      else setResult(json as EstimateResult);
    } catch {
      setError("Keine Verbindung zum Server. Prüfe deine Internetverbindung und versuche es erneut.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-3 py-6 sm:px-4">
      <header className="space-y-2 px-1">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">🏐 Aufschlag-Speed</h1>
        <p className="text-slate-700">
          Wie schnell war dein Aufschlag? Lade ein Handyvideo, markiere Ballkontakt und Landung und tippe im Feld an,
          wo aufgeschlagen wurde und wo der Ball gelandet ist. Die App schätzt daraus die Geschwindigkeit.
        </p>
        <p className="text-xs text-slate-500">🔒 Dein Video bleibt auf deinem Gerät. Es wird nichts hochgeladen.</p>
      </header>

      <FilmingTips />

      <StepCard
        number={1}
        title="Video & Zeitpunkte"
        instruction="Wähle ein Video und gehe Bild für Bild zum Ballkontakt und zur Landung. Markiere jeweils das passende Bild."
        done={step1Done}
      >
        <VideoMarker
          clock={clock}
          onClockChange={handleClockChange}
          contact={marks.contact}
          landing={marks.landing}
          onMark={handleMark}
          onNewVideo={handleNewVideo}
        />
      </StepCard>

      <StepCard
        number={2}
        title="Punkte im Feld"
        instruction="Tippe ins Feld: zuerst, wo aufgeschlagen wurde, dann, wo der Ball gelandet ist. Die Punkte kannst du danach verschieben."
        done={step2Done}
        lockedReason={step1Done ? undefined : "Markiere zuerst Ballkontakt und Landung in Schritt 1."}
      >
        <CourtDiagram servePoint={points.serve} landingPoint={points.landing} onChange={handlePoint} />
        {(points.serve || points.landing) && (
          <button
            type="button"
            className="mt-2 min-h-11 text-sm text-slate-600 underline"
            onClick={() => {
              setPoints({ serve: null, landing: null });
              invalidate();
            }}
          >
            Punkte zurücksetzen
          </button>
        )}
      </StepCard>

      <StepCard
        number={3}
        title="Aufschlagart & Ergebnis"
        instruction="Wähle die Aufschlagart, sie bestimmt die Höhe beim Ballkontakt. Dann auf „Berechnen“ tippen."
        done={Boolean(result)}
        lockedReason={step1Done && step2Done ? undefined : "Setze zuerst beide Punkte in Schritt 2."}
      >
        <fieldset className="space-y-2">
          <legend className="sr-only">Aufschlagart</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {SERVE_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={`flex min-h-11 cursor-pointer flex-col rounded-xl border-2 p-3 ${
                  serveType === option.value ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="serveType"
                  value={option.value}
                  checked={serveType === option.value}
                  onChange={() => {
                    setServeType(option.value);
                    invalidate();
                  }}
                  className="sr-only"
                />
                <span className="font-semibold text-slate-900">{option.label}</span>
                <span className="text-xs text-slate-600">
                  {option.help} · Kontakthöhe {formatNumber(CONTACT_HEIGHT[option.value], 1)} m
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <button
          type="button"
          onClick={calculate}
          disabled={missing.length > 0 || loading}
          className="mt-4 min-h-12 w-full rounded-xl bg-blue-600 px-4 py-3 text-lg font-bold text-white shadow hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {loading ? "Wird berechnet …" : "Berechnen"}
        </button>
        {missing.length > 0 && (
          <p className="mt-2 text-sm text-slate-600">Es fehlt noch: {missing.join(", ")}.</p>
        )}

        {error && (
          <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
            {error}
          </p>
        )}
        {result && (
          <div className="mt-4">
            <ResultCard result={result} />
          </div>
        )}
      </StepCard>

      <MethodExplanation />

      <footer className="px-1 pb-4 text-center text-xs text-slate-500">
        Aufschlag-Speed · Schätzung ohne Gewähr · Kein Konto, keine Speicherung
      </footer>
    </main>
  );
}
