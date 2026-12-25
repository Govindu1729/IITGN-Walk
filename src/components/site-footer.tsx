"use client";

import { Footprints } from "lucide-react";

/**
 * Site footer with branding, routing engine info, and the data-provenance
 * disclaimer. Extracted from page.tsx (2026-12-26) as part of the
 * god-component decomposition roadmap.
 */
export function SiteFooter() {
  return (
    <footer
      className="mt-auto border-t bg-card/80 backdrop-blur-sm"
      style={{
        borderTop: "1px solid transparent",
        borderImage:
          "linear-gradient(to right, oklch(0.6 0.12 180 / 0.3), oklch(0.65 0.15 160 / 0.4), oklch(0.6 0.12 180 / 0.3)) 1",
      }}
    >
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-2 px-4 py-3 text-[11px] text-muted-foreground sm:grid-cols-3 sm:gap-4">
        <div className="flex items-center gap-2 sm:justify-start justify-center">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-teal-600 to-emerald-700 text-white">
            <Footprints className="h-2.5 w-2.5" />
          </span>
          <span>
            <span className="font-medium text-foreground/80">IITGN Walk</span>{" "}
            · Campus Navigation
          </span>
        </div>
        <div className="text-center">
          <span className="font-medium text-foreground/80">Routing:</span>{" "}
          Dijkstra + A* · Self-contained GeoJSON
        </div>
        <div className="text-center sm:text-right">
          <span className="font-medium text-foreground/80">Learning:</span>{" "}
          Σdist/Σtime campus speed adaptation
        </div>
      </div>
      <div className="mx-auto flex max-w-6xl flex-col gap-1 border-t px-4 py-2 text-center text-[10px] text-muted-foreground/70 sm:flex-row sm:justify-between sm:text-left">
        <p className="flex items-center justify-center gap-1 sm:justify-start">
          <Footprints className="h-3 w-3" />
          IITGN Walk © {new Date().getFullYear()}
        </p>
        <p>
          Seed dataset is representative —{" "}
          <span className="font-medium text-foreground/50">
            replace with verified geospatial data before production use
          </span>
        </p>
      </div>
    </footer>
  );
}