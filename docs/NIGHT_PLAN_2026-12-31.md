# Overnight Tech Adoption Plan — IITGN Walk (2026-12-31)

> Researched and planned overnight 2026-12-31. Constraint: keep the
> self-hosted, campus-first, no-proprietary-tiles ethos; no paid services.

## Research summary (what was surveyed on GitHub)

| Candidate | Verdict | Reason |
|---|---|---|
| Valhalla (6.6k★) / OSRM (8.3k★) | ❌ Reject | OSM-tile-centric engines; importing them dilutes the "IITGN's own graph" ethos, adds a C++ service + heavy preprocessing for a ~200-node campus. Our pure-TS A* is the right size. |
| Contraction Hierarchies / bidirectional Dijkstra (navjindervirdee/Advanced-Shortest-Paths 82★) | ✅ Adopt (bidirectional) | CH is overkill at campus scale, but bidirectional search is a contained algorithmic win with measurable latency gains and no new deps. |
| MEDIRL-IC / TTPNet / Travel-time-prediction repos | ❌ Reject | Deep-ETA models need large labeled datasets and GPU training. Wrong scale. |
| W3W-style per-edge speed learning (from our own GPS journeys) | ✅ Adopt | We already store GPS traces + predicted vs actual. Per-edge correction factors are the natural next step of the existing learned-speed model — pure TS, no deps. |
| Yen's k-shortest paths | ✅ Adopt (k=3 alternatives) | Replaces the single "penalise fastest edges" alternative with a principled candidate set; pure TS. |
| Workbox (13k★) / next-pwa (4k★) | ❌ Reject | Our 149-line hand-rolled SW is tuned to this app; Workbox adds a build-time dependency for marginal gain. |
| Upstash/Vercel KV rate limiting | ⏸ Defer | Needs paid service or Vercel lock-in; in-memory limiter is fine for Docker deploy. |
| NextAuth + passkeys | ⏸ Defer | P1 roadmap item; too large for one overnight session. |
| OpenTripPlanner / motis | ❌ Reject | GTM/transit-focused; we're pedestrians. |

## Implementation plan (incremental, tests-green at every step)

1. **Bidirectional A*** in `src/lib/routing/astar.ts` — meet-in-the-middle
   search; fall back to unidirectional automatically when the graph is small.
   Tests: path equivalence + optimality vs unidirectional on the seed graph.
2. **Yen's k-shortest** in `src/lib/routing/yen.ts` — produce up to 3
   loopless alternative candidate paths for the ALTERNATIVE slot.
   Tests: loopless, distinct, non-decreasing cost.
3. **Per-edge speed learning** in `src/lib/routing/edge-profiles.ts` —
   derive per-edge correction factors from completed journeys' GPS traces
   (W3W ratio = actual time / predicted time per edge, blended with 1.0 by
   sample count), wired into `predictedEdgeTime` via an optional lookup.
   Tests: blending math, clamping, pure functions.
4. **Offline journey write queue** — extend `public/sw.js` +
   `src/lib/offline/journey-cache.ts` to queue POST/PATCH while offline and
   flush on reconnect (closes the ROADMAP P1 gap).
5. **Docs**: ROADMAP + NIGHT_REPORT updates.
