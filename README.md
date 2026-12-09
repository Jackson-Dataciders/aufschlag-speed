# Aufschlag-Speed

Estimate the speed of a volleyball serve from a phone video. The user marks the
ball contact and the landing frame in the video, taps the serve and landing
points on a top-down court diagram, and gets the estimated speed at contact.

- **The video never leaves the browser.** It is played from a local object URL.
  The server only receives two timestamps, a frame duration and two court
  coordinates (`POST /api/estimate`).
- **Frame-accurate stepping.** Real frame timestamps are read from the MP4/MOV
  sample table (incl. edit lists) with [mp4box.js](https://github.com/gpac/mp4box.js).
  If the file cannot be parsed (e.g. WebM), the user picks the fps manually.
- **No accounts, no database, no storage, no environment variables.**

UI language: German. Code: English.

## Method

| Quantity | Formula |
| --- | --- |
| Horizontal distance | d = √((x₂−x₁)² + (y₂−y₁)²) |
| Path | s = √(d² + h²), contact height h: jump 2.8 m, float 2.5 m, standing 2.2 m |
| Flight time | t = t_landing − t_contact |
| Average speed | v_avg = s / t |
| Drag constant | k = ρ·Cd·A / (2m) with ρ = 1.2 kg/m³, Cd = 0.47, A = π·0.105² m², m = 0.27 kg (k ≈ 0.03618 1/m) |
| Speed at contact | v₀ = (e^(k·s) − 1) / (k·t) |

The last line follows from quadratic drag without gravity: dv/dt = −k·v² gives
x(t) = ln(1 + k·v₀·t) / k.

**Uncertainty range:** each time mark ±1 frame (t ± 2 frames), each tapped
point ±0.5 m (d ± 1 m). Min = shortest path / longest time, max = longest path /
shortest time.

**Rejected input** (HTTP 400 with a German message): t ≤ 0, t > 3 s, flight
time shorter than two frames, points less than 1 m apart, v₀ > 150 km/h,
coordinates outside the diagram (x −5…23 m, y −3…12 m).

Court coordinates: origin at a court corner, x along the 18 m length, y across
the 9 m width, metres.

### Accuracy

`lib/physics.accuracy.test.ts` simulates real flights (gravity + quadratic
drag, flat launch angle) and runs the estimator on them:

| Case | Error of v₀ |
| --- | --- |
| 80–120 km/h, landing 13–19 m away | within ±3 % |
| Any serve with flight time ≤ 1.2 s (10–22 m, 50–130 km/h) | −4 % … +5 % |
| Slow, high-arc serves (flight time > 1.2 s) | underestimated, up to ~20 % |

The app shows a hint when the flight time exceeds 1.2 s. On top of the model
error comes the frame error: ±1 frame per mark is ~±1 % at 240 fps but ~±8 %
at 30 fps for a 0.8 s flight.

## Known limitations

- **Straight path, no gravity:** the arc is ignored, so loopy serves are underestimated (see above).
- **Simple drag model:** fixed Cd = 0.47 for a smooth sphere. Spin (Magnus effect), float-serve
  wobble and the drag crisis are not modelled.
- **fps detection:** relies on the MP4/MOV sample table. Phones sometimes export or share a
  slow-motion clip as a slowed-down 30 fps video. The timestamps are then stretched and the
  speed is too low. Extreme cases are caught by the 3 s limit, factor 2 is not. Use the original file.
  Fragmented MP4 and WebM fall back to manual fps selection.
- **Tap accuracy:** positions are only as good as the taps (±0.5 m is assumed).

## Development

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # Vitest: physics, accuracy, frame clock, API route
npm run lint
npm run build
```

Structure:

```
app/page.tsx                  page (renders ServeSpeedApp)
app/api/estimate/route.ts     POST /api/estimate (zod validation → physics)
components/ServeSpeedApp.tsx  state + the three steps
components/VideoMarker.tsx    video player, frame stepping, marks
components/CourtDiagram.tsx   SVG court, tap + drag markers
components/ResultCard.tsx     result
lib/physics.ts                pure estimation function + constants
lib/frames.ts                 frame clock (sample table / fixed fps), pure
lib/mp4.ts                    mp4box.js → frame timestamps (browser only)
lib/schema.ts                 zod request schema
```

## Deploy (Vercel)

No configuration is needed: framework preset "Next.js", default build command, no environment variables.

- **GitHub import:** push the repository to GitHub, then on vercel.com choose *Add New → Project*,
  import the repository and click *Deploy*. Every push to `main` deploys automatically.
- **CLI:** `npm i -g vercel`, then run `vercel` (preview) or `vercel --prod` in the project folder.
