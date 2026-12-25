"use client";

import { Route } from "lucide-react";

/**
 * Floating map legend with route color dots. Rendered as an overlay on the
 * CampusMap. Extracted from page.tsx (2026-12-26) as part of the
 * god-component decomposition roadmap.
 */
interface Props {
  showReplay?: boolean;
}

export function MapLegend({ showReplay = false }: Props) {
  return (
    <div className="pointer-events-auto absolute bottom-3 left-10 rounded-xl border border-border/60 bg-background/85 p-2.5 text-[10px] shadow-premium-2 backdrop-blur-md transition-all duration-200 hover:bg-background/95 focus-within:ring-2 focus-within:ring-teal-400/40">
      <div className="mb-1.5 flex items-center gap-1.5">
        <Route className="h-3 w-3 text-teal-600 dark:text-teal-400" />
        <span className="font-semibold uppercase tracking-wider text-muted-foreground">
          Routes
        </span>
      </div>
      <div className="space-y-0.5">
        <LegendRow color="#0d9488" label="Fastest" />
        <LegendRow color="#d97706" label="Shortest" />
        <LegendRow color="#7c3aed" label="Easiest" />
        <LegendRow color="#e11d48" label="Alternative" dashed />
        {showReplay && <LegendRow color="#059669" label="Replay trace" dashed />}
      </div>
    </div>
  );
}

function LegendRow({
  color,
  label,
  dashed,
}: {
  color: string;
  label: string;
  dashed?: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5 py-0.5">
      <span
        className="inline-block h-2.5 w-5 rounded-full"
        style={{
          background: dashed
            ? `repeating-linear-gradient(90deg, ${color} 0 4px, transparent 4px 6px)`
            : color,
        }}
      />
      <span>{label}</span>
    </div>
  );
}