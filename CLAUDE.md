# Aufschlag-Speed

Web-App, die die Geschwindigkeit eines Volleyball-Aufschlags aus einem Handyvideo schätzt. Projektnotiz mit Plan und Acceptance Criteria im Vault: `02 Projekte/01 Aktiv/Aufschlag-Speed/Aufschlag-Speed.md`.

@AGENTS.md

## Rahmenbedingungen (nicht ändern ohne Rückfrage)
- MVP-Scope: **keine Accounts, kein Verlauf, kein automatisches Ball-Tracking**, keine Datenbank, kein Storage, keine Env-Variablen.
- Das **Video bleibt im Browser** (Object-URL). An den Server gehen nur Zeiten, Frame-Dauer und zwei Punkte.
- Die Berechnung läuft serverseitig in `app/api/estimate/route.ts`. Die Physik ist eine reine Funktion in `lib/physics.ts`.
- Code, Bezeichner und Kommentare englisch. UI-Texte deutsch.
- Mobile-first (ab 360 px), Buttons mindestens 44 px hoch.

## Befehle
```
npm run dev     # http://localhost:3000
npm test        # Vitest
npm run lint
npm run build
```
Vor jedem Commit müssen `npm test`, `npm run lint` und `npm run build` fehlerfrei laufen.

## Wichtige Stellen
- `lib/physics.ts`: Formeln, Konstanten, Plausibilitätsgrenzen, deutsche Fehlermeldungen
- `lib/physics.accuracy.test.ts`: Genauigkeit gegen simulierte Flugbahnen. Wer die Formel ändert, muss diesen Test grün halten.
- `lib/frames.ts`: Frame-Uhr (Sample-Tabelle oder feste fps), reine Funktionen
- `lib/mp4.ts`: mp4box.js (v2) → Frame-Zeitstempel inkl. Edit-List

## Deployment
Öffentliches GitHub-Repo `aufschlag-speed`, Branch `main`. Vercel-Import ohne Konfiguration (Next.js-Preset).
