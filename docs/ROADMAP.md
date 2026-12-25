# Roadmap & Market Context — IITGN Walk

> Researched and written 2026-12-25. Captures the competitive landscape, the
> gap this project fills, and the prioritised path to production quality.

---

## 1. Why this exists (the human case)

Every day, thousands of steps are walked on this campus without a thought:
hostel to lecture hall in the rain, the shortest way to the dining hall when
you have ten minutes, whether the path behind the library is lit at 10 pm.
Commercial map apps don't help — they route on street tiles that predate
IITGN's internal footpaths, ignore which slopes are brutal in Gujarat's
summer, and have no idea which paths are sheltered from monsoon rain.

**IITGN Walk answers the questions students actually ask:**
- "What's the fastest way to AB-10 from my hostel — and will I make it before the bell?"
- "Is there a route without stairs? (wheelchair, injury, heavy luggage)"
- "It's 42°C outside — which way is shaded?"
- "How long did that walk actually take me last week?"

The routing graph is built from IITGN's *internal* network, learns real
walking speeds from student journeys, and treats safety (lighting, traffic,
slope) as first-class cost dimensions. That's the product.

---

## 2. Landscape research (2026-12-25)

### IITGN's own digital ecosystem

| Project | What it is | Status | Lesson for us |
|---|---|---|---|
| **InsIIT** (OpenSource-IITGn) | Official student app — Flutter + Node/Mongo. Mess menu, schedule, bus reminders, campus map | 21★, 14 forks; repo dormant since 2021 | Proves campus apps get adoption when they solve daily pain (mess, schedule). Its map is a static viewer — **no pedestrian routing**. We can complement, not compete: integrate or embed. |
| **metaiitgn** | Information website about IITGN | 13★, HTML | Content site; no tooling overlap. |
| **IITGN-Grad-Planner** | MERN graduation planner | 6★, dormant 2024 | Academic-planning niche; different domain. |
| **Laundry Management System** | IITGN-specific laundry tool | 2★ | Single-purpose tools win campus mindshare. |

**Key insight:** IITGN has apps for *information* (mess menu, schedule, news)
but nothing for *movement*. The walking/transport layer is the missing piece —
and it's the one students use daily (multiple times per day vs. once for the
mess menu).

### Campus navigation apps elsewhere (GitHub survey)

Searched "campus navigation app" and "campus wayfinding":

- Typical projects are **0–9★ single-campus one-offs** (UW, Concordia, RPI,
  Monash, Florida Poly, DSU…). None has achieved scale.
- The better-funded ones (Concordia MapConU) integrate **indoor + outdoor +
  calendar** — the winning formula is context-awareness, not map prettiness.
- Almost none implement **multi-objective routing** (fastest vs. easiest vs.
  safest) or **learned travel times**. Most are shortest-path demos.
- Accessibility-driven routing (OpenPath-RPI) is the rare exception and gets
  attention — we already have slope/accessibility penalties.

**Conclusion:** the domain is crowded with demos and empty of products. A
campus router that is *reliable, accessible, safety-aware, and learns from
real usage* would be genuinely differentiated — not just another IITGN app.

---

## 3. What we shipped (2026-12-25 upgrade session)

| Area | Before | After |
|---|---|---|
| CI | Red on every push (tsc errors + missing Vercel secrets) | **Green** — lint, typecheck, unit tests, build |
| Routing bug | TDZ error in `router.ts` (latent) | Fixed + regression-tested |
| Tests | None for the routing engine | **25 unit tests** (graph, Dijkstra, A*, cost model) wired into CI |
| Weather | Pure simulation (fake data) | **Live wttr.in** with climate-band fallback + caching |
| Rate limiting | 2/17 routes | TTS (10/min), smart-suggest (15/min), journeys (20/min), weather (30/min) throttled |
| Build config | `ignoreBuildErrors: true`, strict mode off | Strict builds, strict mode on |
| Deps | Junk (`i`, `npm`), `@prisma/client` misplaced | Cleaned; runtime dep corrected |
| CI reproducibility | `bun-version: latest` | Pinned to 1.2 |
| Code structure | 1,561-line god-component | About + header extracted (→ ~1,440), decomposition continues |

---

## 4. Roadmap to elite

### P0 — correctness & trust (done or in progress)
- [x] CI green, routing bug fixed, unit tests
- [ ] **Verified campus network survey** — the seed graph is a manual
      reconstruction. One accurate survey (OSM + walked GPS traces) upgrades
      every ETA. This is the single highest-leverage data task.
- [ ] Real production deploy (Vercel secrets + `VERCEL_DEPLOY_ENABLED=true`)
- [x] **Docker deployment** — `7e2bffa`: 3-stage Dockerfile (Bun builder →
      Prisma CLI → node:22-alpine runtime, non-root, healthcheck, schema push
      at boot) + `docker-compose.yml` (app loopback :3001, Postgres 17).
      Also fixed the P6001 landmine: the `build` script's
      `prisma generate --no-engine` overwrote the full client with an
      edge-only one (`96437c6`; cf. prisma/prisma#27253).

### P1 — product depth
- [x] **Offline PWA** — service worker (`public/sw.js`: app-shell precache,
      cache-first static assets, network-first read-only APIs with stale
      fallback) + IndexedDB journey/trace mirror (`src/lib/offline/
      journey-cache.ts`); history & replay work offline with an Offline
      badge. Shipped in `e2de733` (2026-12-26). Also fixed replay's
      `/api/journey/:id` → `/api/journeys/:id` 404.
      Remaining nice-to-have: queue offline journey *writes* (POST/PATCH) for
      flush on reconnect — currently offline completions are lost.
- [ ] **Auth (NextAuth + passkeys)** — journeys currently anonymous &
      spoofable; real accounts enable personal speed learning and streaks.
- [ ] **Server-side rate limiting** (Upstash/Vercel KV) — in-memory limits
      reset on serverless cold starts.
- [~] **page.tsx decomposition** — tab panels were already small; instead
      extracted the 250-line POI detail card, map legend, and footer
      (1437 → 1183 lines). Remaining: Navigate tab body → component.

### P2 — differentiation
- [ ] **Indoor routing** for hostels/LHC library (the Concordia lesson:
      indoor+outdoor is the winning combo).
- [ ] **Bus integration** — InsIIT proved bus reminders are loved; combine
      "walk to bus stop + bus ETA" into one journey.
- [ ] **Community route quality signals** — upvote/downvote path conditions
      (flooded, under construction, event crowd).
- [ ] **Multi-language voice guidance** — Gujarati/Hindi TTS turn-by-turn
      (sag/ElevenLabs or local sherpa-onnx).

### P3 — ecosystem
- [ ] Embed/widget for InsIIT or metaiitgn (distribution via existing
      campus apps instead of cold-starting user acquisition).
- [ ] Public API + docs so other institutes can fork the engine for their
      own campus (the graph builder is already data-source agnostic).

---

## 5. Success metrics

- **Adoption:** weekly active walkers / total students (target: 20% in term 1)
- **Prediction quality:** MAE of predicted vs. actual journey time, tracked
  per mode as the learned-speed model accumulates samples
- **Reliability:** CI green, API p95 < 300ms, zero data-loss incidents
- **Accessibility:** % of routes available with `accessibleOnly` on
