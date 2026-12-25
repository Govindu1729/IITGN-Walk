"use client";

/**
 * About dialog content for IITGN Walk.
 *
 * Explains what the platform is and why a campus-specific router matters:
 * generic map apps route on third-party street tiles, which miss IITGN's
 * internal footpaths, decision nodes, and accessibility constraints. This
 * copy is the product's elevator pitch — keep it in one place so the About
 * dialog, README, and marketing can stay in sync.
 */
export function AboutContent() {
  return (
    <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
      <p>
        <strong className="text-foreground">IITGN Walk</strong> is a
        campus-specific walking navigation platform for IIT Gandhinagar. Unlike
        generic map apps, the routing graph is built from IITGN&apos;s internal
        roads, paths and decision nodes — not third-party street tiles.
      </p>
      <ul className="ml-4 list-disc space-y-1">
        <li>
          <strong className="text-foreground">Multi-objective routing:</strong>{" "}
          computes fastest, shortest, easiest and one alternative route
          simultaneously — the shortest route is not assumed to be the fastest.
        </li>
        <li>
          <strong className="text-foreground">Turn-by-turn directions:</strong>{" "}
          every route comes with landmark-based walking steps.
        </li>
        <li>
          <strong className="text-foreground">Mode-aware ETAs:</strong> Relaxed /
          Normal / Hurry profiles, each with a tunable default speed.
        </li>
        <li>
          <strong className="text-foreground">Accessibility filter:</strong>{" "}
          toggle to exclude routes with stairs and unpaved surfaces.
        </li>
        <li>
          <strong className="text-foreground">Continuous learning:</strong> after
          each completed journey the campus-level walking speed is recomputed as
          Σdistance / Σtime, blended with defaults until enough samples exist.
        </li>
        <li>
          <strong className="text-foreground">Journey history &amp; replay:</strong>{" "}
          past walks are stored and can be replayed on the map.
        </li>
        <li>
          <strong className="text-foreground">Click-to-plan:</strong> tap any
          building on the map to set it as your start or destination.
        </li>
        <li>
          <strong className="text-foreground">Share &amp; bookmark:</strong>{" "}
          share route links and bookmark your favourite routes for quick access.
        </li>
        <li>
          <strong className="text-foreground">Map layer controls:</strong>{" "}
          toggle visibility of buildings, paths, green areas, POIs, and network nodes.
        </li>
        <li>
          <strong className="text-foreground">Privacy-first:</strong> only
          anonymised GPS coordinates, timestamps and mode are stored.
        </li>
        <li>
          <strong className="text-foreground">Modular:</strong> the map, routing
          engine, API, database and analytics are independent and replaceable.
        </li>
      </ul>
      <p className="rounded-lg border bg-muted/40 p-2 text-xs">
        The campus network shown here is a manually-entered seed reconstruction.
        Replace the seed data with a verified survey to go to production.
      </p>
    </div>
  );
}
