"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { History, Info, Languages, X } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { SettingsPanel } from "@/components/settings/settings-panel";
import { WeatherWidget } from "@/components/weather-widget";
import { AboutContent } from "@/components/about-content";
import { LOCALES } from "@/lib/i18n/use-translation";
import type { Lang } from "@/lib/i18n/strings";
import type { Settings } from "@/lib/settings";
import type { WeatherData } from "@/lib/api-client";

interface HeaderControlsProps {
  /** Current journey id — shows the pulsing "live" badge when set. */
  journeyId: string | null;
  /** Active replay label — shows a dismissible "replay" badge when set. */
  replayLabel: string | null;
  onClearReplay: () => void;
  /** Current locale code for the language cycle button. */
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  settings: Settings;
  onSettingsChange: (s: Settings) => void;
  onWeatherLoaded: (w: WeatherData) => void;
}

/**
 * Right-hand cluster of the app header: weather chip, live/replay status
 * badges, theme toggle, language cycle, settings, and the About dialog.
 *
 * Extracted from page.tsx so the home component stays focused on routing
 * state and map orchestration instead of chrome.
 */
export function HeaderControls({
  journeyId,
  replayLabel,
  onClearReplay,
  lang,
  onLangChange,
  settings,
  onSettingsChange,
  onWeatherLoaded,
}: HeaderControlsProps) {
  const [aboutOpen, setAboutOpen] = useState(false);

  return (
    <div className="flex items-center gap-1.5">
      {settings.showWeatherWidget && (
        <WeatherWidget compact onWeatherLoaded={onWeatherLoaded} />
      )}
      {journeyId && (
        <Badge className="bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
          <span className="mr-1 inline-flex h-1.5 w-1.5 animate-pulse rounded-full bg-teal-600" />
          live
        </Badge>
      )}
      {replayLabel && (
        <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          <History className="mr-1 h-3 w-3" />
          replay
          <button
            className="ml-1 hover:text-emerald-900 dark:hover:text-emerald-100"
            onClick={onClearReplay}
            aria-label="Clear replay"
          >
            <X className="h-3 w-3" />
          </button>
        </Badge>
      )}
      <ThemeToggle />
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8 gap-1"
        onClick={() => {
          // Cycle en → hi → gu → en (LOCALES order, wrapping).
          const idx = LOCALES.findIndex((l) => l.code === lang);
          const next = LOCALES[(idx + 1) % LOCALES.length];
          onLangChange(next.code);
        }}
        aria-label="Toggle language"
        title={`Switch language — ${LOCALES.filter((l) => l.code !== lang)
          .map((l) => l.label)
          .join(" / ")}`}
      >
        <Languages className="h-4 w-4" />
      </Button>
      <SettingsPanel onSettingsChange={onSettingsChange} />
      <Dialog open={aboutOpen} onOpenChange={setAboutOpen}>
        <DialogTrigger asChild>
          <Button variant="ghost" size="icon" className="h-8 w-8">
            <Info className="h-4 w-4" />
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>About IITGN Walk</DialogTitle>
          </DialogHeader>
          <AboutContent />
        </DialogContent>
      </Dialog>
    </div>
  );
}
