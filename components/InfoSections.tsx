export function FilmingTips() {
  return (
    <details className="group rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
      <summary className="cursor-pointer select-none font-semibold">
        So filmst du richtig (bitte vorher lesen)
      </summary>
      <ul className="mt-3 list-disc space-y-1.5 pl-5">
        <li>
          <strong>Von der Seite filmen</strong>, etwa auf Höhe des Netzes, damit Ballkontakt und Landung gut zu sehen
          sind.
        </li>
        <li>
          <strong>Zeitlupe nutzen</strong> (120 oder 240 Bilder pro Sekunde). Je mehr Bilder, desto genauer das
          Ergebnis.
        </li>
        <li>
          <strong>Die ganze Flugbahn muss im Bild sein</strong>: vom Ballkontakt bis zur Landung.
        </li>
        <li>
          <strong>Handy ruhig halten</strong> oder abstellen, nicht schwenken.
        </li>
        <li>
          <strong>Originaldatei verwenden.</strong> Wenn das Handy eine Zeitlupe beim Teilen oder Exportieren
          verlangsamt abspeichert, stimmen die Zeiten nicht mehr. Am besten die Datei direkt vom Handy oder über
          ein Kabel nehmen, nicht aus einem Messenger.
        </li>
      </ul>
    </details>
  );
}

export function MethodExplanation() {
  return (
    <details className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
      <summary className="cursor-pointer select-none font-semibold text-slate-900">Wie wird gerechnet?</summary>
      <div className="mt-3 space-y-2">
        <p>
          <strong>Strecke:</strong> Aus den beiden Punkten im Feld ergibt sich die Distanz am Boden. Dazu kommt die
          Höhe beim Ballkontakt (Sprungaufschlag 2,8 m, Flatter 2,5 m, Stand 2,2 m). Gerechnet wird mit der geraden
          Linie vom Ballkontakt zum Landepunkt.
        </p>
        <p>
          <strong>Flugzeit:</strong> Zeit zwischen den beiden markierten Videobildern. Die App liest dafür die
          echten Zeitstempel aus der Videodatei.
        </p>
        <p>
          <strong>Luftwiderstand:</strong> Der Ball wird im Flug langsamer. Aus Strecke und Flugzeit rechnet die App
          mit einem einfachen Luftwiderstandsmodell (Kugel, 270 g, 21 cm Durchmesser) zurück, wie schnell er beim
          Ballkontakt war. Die Durchschnittsgeschwindigkeit ist einfach Strecke ÷ Zeit.
        </p>
        <p className="text-slate-600">
          <strong>Grenzen:</strong> Die Schwerkraft und der Bogen werden nicht berücksichtigt, ebenso wenig Drall
          und Flattern. In Tests mit simulierten Flugbahnen liegt die Schätzung bei schnellen, flachen Aufschlägen (ab
          ca. 80 km/h) innerhalb von ±3 %, bei jedem Aufschlag mit höchstens 1,2 s Flugzeit innerhalb von −4 bis
          +5 %. Langsame Aufschläge im hohen Bogen werden unterschätzt, um bis zu ca. 20 %. Die App weist dann
          darauf hin. Dein Video verlässt
          nie deinen Browser. An den Server gehen nur die zwei Zeiten und die zwei Punkte.
        </p>
      </div>
    </details>
  );
}
