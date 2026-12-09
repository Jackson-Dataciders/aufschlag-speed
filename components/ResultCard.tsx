import { LONG_FLIGHT_TIME, type EstimateResult } from "@/lib/physics";
import { formatNumber } from "@/lib/format";

export function ResultCard({ result }: { result: EstimateResult }) {
  const { v0, vAvg } = result;
  return (
    <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5" aria-live="polite">
      <p className="text-sm font-medium text-blue-900">Geschätzte Geschwindigkeit beim Ballkontakt</p>
      <p className="mt-1 text-5xl font-extrabold tracking-tight text-blue-950">
        {formatNumber(v0.kmh, 0)} <span className="text-2xl font-bold">km/h</span>
      </p>
      <p className="text-sm text-blue-900">{formatNumber(v0.ms, 1)} m/s</p>
      <p className="mt-2 text-sm text-blue-900">
        Wahrscheinlicher Bereich: <strong>{formatNumber(v0.minKmh, 0)} bis {formatNumber(v0.maxKmh, 0)} km/h</strong>
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-blue-200 pt-4 text-sm text-blue-950">
        <div>
          <dt className="text-blue-800">Durchschnitt über den Flug</dt>
          <dd className="font-semibold">
            {formatNumber(vAvg.kmh, 0)} km/h <span className="font-normal">({formatNumber(vAvg.ms, 1)} m/s)</span>
          </dd>
          <dd className="text-xs text-blue-800">
            {formatNumber(vAvg.minKmh, 0)}–{formatNumber(vAvg.maxKmh, 0)} km/h
          </dd>
        </div>
        <div>
          <dt className="text-blue-800">Flugzeit · Strecke</dt>
          <dd className="font-semibold">
            {formatNumber(result.flightTime, 3)} s · {formatNumber(result.path, 1)} m
          </dd>
          <dd className="text-xs text-blue-800">
            {formatNumber(result.distance, 1)} m am Boden, Kontakthöhe {formatNumber(result.contactHeight, 1)} m
          </dd>
        </div>
      </dl>

      {result.flightTime > LONG_FLIGHT_TIME && (
        <p className="mt-4 rounded-lg bg-amber-100 p-3 text-sm text-amber-950">
          <strong>Langer Flug ({formatNumber(result.flightTime, 2)} s):</strong> Der Ball ist wahrscheinlich in einem
          deutlichen Bogen geflogen. Die App rechnet mit einer geraden Linie, deshalb liegt die echte Geschwindigkeit
          hier eher höher, je nach Bogen um bis zu ca. 20 %.
        </p>
      )}

      <p className="mt-4 rounded-lg bg-white/70 p-3 text-xs text-slate-700">
        <strong>Das ist eine Schätzung.</strong> Der Ball wird beim Ballkontakt am schnellsten und durch den
        Luftwiderstand langsamer, deshalb liegt der Durchschnitt unter dem Wert beim Ballkontakt. Der Bereich ergibt sich daraus, dass
        jede Markierung um ±1 Bild und jeder Punkt um ±0,5 m daneben liegen kann.      </p>
    </div>
  );
}
