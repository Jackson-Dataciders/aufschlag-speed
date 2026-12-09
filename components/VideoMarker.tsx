"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  frameCount,
  frameIndexAt,
  frameStart,
  nominalFps,
  seekTimeFor,
  stepFrame,
  type FrameClock,
} from "@/lib/frames";
import { readFrameTimes } from "@/lib/mp4";
import { formatSeconds } from "@/lib/format";

export interface Mark {
  time: number;
  frame: number;
}

export type MarkKey = "contact" | "landing";

interface Props {
  clock: FrameClock | null;
  onClockChange: (clock: FrameClock | null) => void;
  contact: Mark | null;
  landing: Mark | null;
  onMark: (key: MarkKey, mark: Mark | null) => void;
  /** Called when a new file is chosen (all marks become invalid). */
  onNewVideo: () => void;
}

type Analysis =
  | { state: "idle" }
  | { state: "analyzing" }
  | { state: "table"; times: number[] }
  | { state: "failed" };

const FPS_OPTIONS = [30, 60, 120, 240];
/** Used while the browser does not know the video length yet (seconds). */
const FALLBACK_DURATION = 600;

const MARK_TEXT: Record<MarkKey, { button: string; help: string; label: string }> = {
  contact: {
    button: "Ballkontakt markieren",
    label: "Ballkontakt",
    help: "Das Bild, in dem Hand und Ball sich berühren.",
  },
  landing: {
    button: "Landung markieren",
    label: "Landung",
    help: "Das erste Bild, in dem der Ball den Boden berührt.",
  },
};

export function VideoMarker({ clock, onClockChange, contact, landing, onMark, onNewVideo }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [duration, setDuration] = useState<number | null>(null);
  const [analysis, setAnalysis] = useState<Analysis>({ state: "idle" });
  const [manualFps, setManualFps] = useState<number | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Revoke the object URL when it changes or on unmount.
  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  // Combine the parsed frame table (or the manual fps) with the video duration.
  useEffect(() => {
    if (duration === null) return;
    if (analysis.state === "table") {
      onClockChange({ kind: "table", times: analysis.times, duration });
    } else if (analysis.state === "failed" && manualFps) {
      onClockChange({ kind: "fixed", fps: manualFps, duration });
    } else {
      onClockChange(null);
    }
  }, [analysis, duration, manualFps, onClockChange]);

  function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    onNewVideo();
    onClockChange(null);
    setLoadError(null);
    setDuration(null);
    setCurrentTime(0);
    setPlaying(false);
    setManualFps(null);
    setFileName(file.name);
    setUrl(URL.createObjectURL(file));
    setAnalysis({ state: "analyzing" });
    readFrameTimes(file)
      .then((times) => setAnalysis(times && times.length > 1 ? { state: "table", times } : { state: "failed" }))
      .catch(() => setAnalysis({ state: "failed" }));
  }

  function handleLoadedMetadata() {
    const video = videoRef.current;
    if (!video) return;
    // Some recorded WebM files report Infinity until fully read; durationchange fixes it later.
    setDuration(Number.isFinite(video.duration) ? video.duration : FALLBACK_DURATION);
    // Show the first frame on iOS, which does not render a poster frame otherwise.
    video.currentTime = 0.001;
  }

  const ready = Boolean(clock && url);
  const frame = clock ? frameIndexAt(clock, currentTime) : 0;

  const goToFrame = useCallback(
    (index: number) => {
      const video = videoRef.current;
      if (!video || !clock) return;
      video.pause();
      const t = seekTimeFor(clock, index);
      video.currentTime = t;
      setCurrentTime(t);
    },
    [clock],
  );

  const step = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video || !clock) return;
      goToFrame(stepFrame(clock, video.currentTime, delta));
    },
    [clock, goToFrame],
  );

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play();
    else video.pause();
  }, []);

  function mark(key: MarkKey) {
    const video = videoRef.current;
    if (!video || !clock) return;
    video.pause();
    const index = frameIndexAt(clock, video.currentTime);
    onMark(key, { time: frameStart(clock, index), frame: index });
  }

  // Keyboard shortcuts (desktop).
  useEffect(() => {
    if (!ready) return;
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(target.tagName) && event.key === " ") return;
      if (target && ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName)) return;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        const size = event.shiftKey ? 10 : 1;
        step(event.key === "ArrowRight" ? size : -size);
      } else if (event.key === " ") {
        event.preventDefault();
        togglePlay();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, step, togglePlay]);

  const fps = clock ? nominalFps(clock) : null;
  const flightTime = contact && landing ? landing.time - contact.time : null;

  return (
    <div className="space-y-3">
      <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-blue-300 bg-blue-50 px-4 py-3 text-center font-semibold text-blue-800 hover:bg-blue-100">
        <input type="file" accept="video/*,.mp4,.mov,.m4v" className="sr-only" onChange={handleFile} />
        {url ? `Anderes Video wählen (aktuell: ${fileName})` : "📹 Video auswählen"}
      </label>
      {!url && (
        <p className="text-xs text-slate-500">
          Das Video wird nur in deinem Browser abgespielt und nicht hochgeladen.
        </p>
      )}

      {url && (
        <>
          <video
            ref={videoRef}
            src={url}
            className="aspect-video w-full rounded-xl bg-black"
            playsInline
            muted
            preload="auto"
            controls
            onLoadedMetadata={handleLoadedMetadata}
            onDurationChange={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setDuration(d);
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onSeeked={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onError={() =>
              setLoadError(
                "Dein Browser kann dieses Video nicht abspielen. Versuche eine MP4-Datei oder einen anderen Browser.",
              )
            }
          />

          {loadError && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{loadError}</p>}

          <FrameRateInfo
            analysis={analysis}
            fps={fps}
            manualFps={manualFps}
            onManualFps={setManualFps}
          />

          <div className="grid grid-cols-5 gap-2" role="group" aria-label="Bildweise vor- und zurückspringen">
            <StepButton onClick={() => step(-10)} disabled={!ready} label="10 Bilder zurück">
              −10
            </StepButton>
            <StepButton onClick={() => step(-1)} disabled={!ready} label="1 Bild zurück">
              −1
            </StepButton>
            <StepButton onClick={togglePlay} disabled={!url} label={playing ? "Pause" : "Abspielen"}>
              {playing ? "❚❚" : "▶"}
            </StepButton>
            <StepButton onClick={() => step(1)} disabled={!ready} label="1 Bild vor">
              +1
            </StepButton>
            <StepButton onClick={() => step(10)} disabled={!ready} label="10 Bilder vor">
              +10
            </StepButton>
          </div>
          <p className="text-center text-sm tabular-nums text-slate-700" aria-live="polite">
            {clock
              ? `Bild ${frame + 1} von ${frameCount(clock)} · ${formatSeconds(frameStart(clock, frame))}`
              : `Zeit ${formatSeconds(currentTime)}`}
          </p>
          <p className="hidden text-center text-xs text-slate-500 sm:block">
            Tastatur: ← / → = 1 Bild, Shift + ← / → = 10 Bilder, Leertaste = Abspielen/Pause
          </p>

          <div className="grid gap-2 sm:grid-cols-2">
            {(["contact", "landing"] as const).map((key) => {
              const value = key === "contact" ? contact : landing;
              const text = MARK_TEXT[key];
              return (
                <div key={key} className="rounded-xl border border-slate-200 p-3">
                  <button
                    type="button"
                    onClick={() => mark(key)}
                    disabled={!ready}
                    className="min-h-11 w-full rounded-lg bg-blue-600 px-3 py-2 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    {value ? `${text.label} neu markieren` : text.button}
                  </button>
                  <p className="mt-1 text-xs text-slate-500">{text.help}</p>
                  <div className="mt-2 flex min-h-8 items-center justify-between gap-2 text-sm">
                    {value ? (
                      <>
                        <span className="tabular-nums">
                          ✓ Bild {value.frame + 1} · <strong>{formatSeconds(value.time)}</strong>
                        </span>
                        <span className="flex gap-1">
                          <button
                            type="button"
                            className="rounded px-2 py-1 text-blue-700 underline"
                            onClick={() => goToFrame(value.frame)}
                          >
                            Anzeigen
                          </button>
                          <button
                            type="button"
                            className="rounded px-2 py-1 text-slate-600 underline"
                            onClick={() => onMark(key, null)}
                          >
                            Löschen
                          </button>
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400">noch nicht markiert</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {flightTime !== null && (
            <p
              className={`rounded-lg p-3 text-sm ${
                flightTime > 0 ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-800"
              }`}
              aria-live="polite"
            >
              {flightTime > 0
                ? `Flugzeit: ${formatSeconds(flightTime)} (${landing!.frame - contact!.frame} Bilder)`
                : "Die Landung liegt vor dem Ballkontakt oder auf demselben Bild. Bitte markiere die Landung später im Video."}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function StepButton({
  children,
  onClick,
  disabled,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="min-h-11 rounded-lg border border-slate-300 bg-white font-semibold tabular-nums text-slate-800 hover:bg-slate-50 active:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function FrameRateInfo({
  analysis,
  fps,
  manualFps,
  onManualFps,
}: {
  analysis: Analysis;
  fps: number | null;
  manualFps: number | null;
  onManualFps: (fps: number) => void;
}) {
  if (analysis.state === "analyzing") {
    return <p className="text-sm text-slate-600">Bildrate wird aus der Datei gelesen …</p>;
  }
  if (analysis.state === "table") {
    return (
      <p className="text-sm text-emerald-800">
        ✓ {fps ? `${fps} Bilder pro Sekunde erkannt.` : "Bildzeiten erkannt."} Die Pfeiltasten springen genau ein
        Videobild weiter.
        {fps !== null && fps < 100 && (
          <span className="block text-amber-800">
            Tipp: Mit Zeitlupe (120 oder 240 fps) wird das Ergebnis deutlich genauer.
          </span>
        )}
      </p>
    );
  }
  if (analysis.state === "failed") {
    return (
      <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
        <p>
          Die Bildrate konnte nicht aus der Datei gelesen werden. Bitte wähle sie aus. Bei Zeitlupen ist sie in
          der Kamera-App angegeben (z. B. „240“), normale Videos haben meist 30 oder 60.
        </p>
        <div className="mt-2 grid grid-cols-4 gap-2" role="radiogroup" aria-label="Bildrate wählen">
          {FPS_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={manualFps === option}
              onClick={() => onManualFps(option)}
              className={`min-h-11 rounded-lg border font-semibold ${
                manualFps === option
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-300 bg-white text-slate-800"
              }`}
            >
              {option} fps
            </button>
          ))}
        </div>
      </div>
    );
  }
  return null;
}
