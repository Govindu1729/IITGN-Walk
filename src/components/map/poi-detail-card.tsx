"use client";

import { toast } from "sonner";
import {
  ArrowRight,
  Building2,
  Clock,
  Coffee,
  DoorOpen,
  MapPin,
  Navigation2,
  Plus,
  ShieldAlert,
  Star,
  Users,
  Wifi,
  X,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { CATEGORY_LABELS } from "@/lib/routing/types";
import { haversine } from "@/lib/geo/geo";
import { getPoiDetails, isPoiOpen } from "@/lib/campus/poi-details";
import { hasIndoorPlan } from "@/lib/campus/indoor-plans";
import type { CampusLocation } from "@/lib/api-client";
import type { AppState } from "@/hooks/use-app-store";

/**
 * Rich POI detail card shown as an overlay on the map when a point of
 * interest is clicked. Displays description, opening hours with a live
 * open/closed badge, amenities, tags, capacity, departments, contact, and
 * quick actions (favorite, set From/To, navigate, view floor plan).
 *
 * Extracted from page.tsx (2026-12-26) as part of the god-component
 * decomposition roadmap.
 */
interface Props {
  poi: CampusLocation;
  campus: { center: { lat: number; lng: number } };
  store: Pick<
    AppState,
    "isFavorite" | "toggleFavorite" | "setUseGpsOrigin" | "setFrom" | "setTo"
  >;
  onClose: () => void;
  onSetFrom: (slug: string) => void;
  onSetTo: (slug: string) => void;
  onNavigate: (slug: string) => void;
  onViewFloorPlan: (slug: string) => void;
}

export function PoiDetailCard({
  poi,
  campus,
  store,
  onClose,
  onSetFrom,
  onSetTo,
  onNavigate,
  onViewFloorPlan,
}: Props) {
  const details = getPoiDetails(poi.slug);
  const openStatus = isPoiOpen(details?.openingHours);

  return (
    <div className="glass absolute right-3 top-3 w-64 max-h-[80vh] overflow-y-auto rounded-xl p-3">
      <div className="mb-1.5 flex items-start justify-between">
        <div className="flex items-start gap-1.5">
          <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
          <div>
            <p className="text-xs font-semibold">{poi.name}</p>
            <p className="text-[10px] text-muted-foreground">
              {CATEGORY_LABELS[poi.category] ?? poi.category}
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {/* Description */}
      {details?.description && (
        <p className="mb-2 text-[10px] leading-snug text-muted-foreground">
          {details.description}
        </p>
      )}
      {/* Opening hours with open/closed status */}
      {details?.openingHours && (
        <div className="mb-1.5 flex items-center gap-1.5 text-[10px]">
          <Clock className="h-3 w-3 shrink-0 text-muted-foreground" />
          <span className="text-muted-foreground">{details.openingHours}</span>
          <Badge className={cn(
            "text-[8px] px-1 py-0",
            openStatus === "open" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" :
            openStatus === "closed" ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" :
            "bg-muted text-muted-foreground",
          )}>
            {openStatus === "open" ? "Open" : openStatus === "closed" ? "Closed" : "Hours vary"}
          </Badge>
        </div>
      )}
      {/* Amenities as badges */}
      {details?.amenities && details.amenities.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1">
          {details.amenities.map((a) => (
            <Badge key={a} variant="outline" className="text-[8px] px-1.5 py-0 gap-0.5">
              {a === "Wi-Fi" && <Wifi className="h-2 w-2" />}
              {a === "AC" && <Zap className="h-2 w-2" />}
              {a === "Café" && <Coffee className="h-2 w-2" />}
              {a}
            </Badge>
          ))}
        </div>
      )}
      {/* Tags */}
      {details?.tags && details.tags.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1">
          {details.tags.map((tag) => (
            <Badge key={tag} className="bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-300 text-[8px] px-1.5 py-0">
              {tag}
            </Badge>
          ))}
        </div>
      )}
      {/* Capacity + Floor count */}
      {(details?.capacity || details?.floorCount) && (
        <div className="mb-1.5 flex items-center gap-3 text-[10px] text-muted-foreground">
          {details.capacity && (
            <span className="flex items-center gap-1">
              <Users className="h-3 w-3" />
              Cap: {details.capacity}
            </span>
          )}
          {details.floorCount && (
            <span className="flex items-center gap-1">
              <Building2 className="h-3 w-3" />
              {details.floorCount} floor{details.floorCount > 1 ? "s" : ""}
            </span>
          )}
        </div>
      )}
      {/* Departments */}
      {details?.departments && details.departments.length > 0 && (
        <div className="mb-1.5">
          <p className="text-[9px] font-semibold text-muted-foreground mb-0.5">Departments</p>
          {details.departments.map((d) => (
            <p key={d} className="text-[10px] text-muted-foreground">• {d}</p>
          ))}
        </div>
      )}
      {/* Contact */}
      {details?.contactNumber && (
        <p className="mb-1.5 flex items-center gap-1 text-[10px]">
          <ShieldAlert className="h-3 w-3 text-muted-foreground" />
          <span className="text-emerald-700 dark:text-emerald-400 font-medium">{details.contactNumber}</span>
        </p>
      )}
      {/* Distance from center */}
      <p className="mb-2 flex items-center gap-0.5 text-[10px] text-muted-foreground">
        <MapPin className="h-2.5 w-2.5" />
        {haversine(
          { lat: campus.center.lat, lng: campus.center.lng },
          { lat: poi.lat, lng: poi.lng },
        ).toFixed(0)}m from center
      </p>
      {/* Action buttons */}
      <div className="flex gap-1.5">
        {/* Star / Favorite toggle — placed FIRST so it's prominent.
            Filled amber when favorited, outline when not. */}
        {(() => {
          const fav = store.isFavorite(poi.slug);
          return (
            <Button
              size="sm"
              variant="outline"
              className={cn(
                "h-7 w-7 shrink-0 p-0",
                fav
                  ? "border-amber-300 bg-amber-50 text-amber-600 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-950/70"
                  : "text-muted-foreground hover:border-amber-300 hover:bg-amber-50 hover:text-amber-600 dark:hover:border-amber-800 dark:hover:bg-amber-950/30 dark:hover:text-amber-300",
              )}
              onClick={() => {
                const wasFav = store.isFavorite(poi.slug);
                store.toggleFavorite(poi.slug);
                toast.success(
                  wasFav ? "Removed from favorites" : "Added to favorites",
                );
              }}
              aria-label={
                fav ? "Remove from favorites" : "Add to favorites"
              }
              aria-pressed={fav}
              title={fav ? "Remove from favorites" : "Add to favorites"}
            >
              <Star
                className={cn(
                  "h-3.5 w-3.5",
                  fav && "fill-amber-500 text-amber-500",
                )}
              />
            </Button>
          );
        })()}
        <Button
          size="sm"
          variant="outline"
          className="h-7 flex-1 gap-1 text-[11px]"
          onClick={() => onSetFrom(poi.slug)}
        >
          <Plus className="h-3 w-3" />
          From
        </Button>
        <Button
          size="sm"
          className="h-7 flex-1 gap-1 bg-teal-700 text-[11px] hover:bg-teal-800"
          onClick={() => onSetTo(poi.slug)}
        >
          <ArrowRight className="h-3 w-3" />
          To
        </Button>
      </div>
      {/* Navigate button */}
      <Button
        size="sm"
        className="mt-1.5 w-full gap-1.5 bg-emerald-600 text-[11px] text-white hover:bg-emerald-700"
        onClick={() => onNavigate(poi.slug)}
      >
        <Navigation2 className="h-3 w-3" />
        Navigate Here
      </Button>
      {/* View Floor Plan button — only when this building has an indoor plan */}
      {hasIndoorPlan(poi.slug) && (
        <Button
          size="sm"
          variant="outline"
          className="mt-1.5 w-full gap-1.5 border-teal-300 bg-teal-50 text-[11px] text-teal-800 hover:bg-teal-100 hover:text-teal-900 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200 dark:hover:bg-teal-900/60"
          onClick={() => onViewFloorPlan(poi.slug)}
        >
          <DoorOpen className="h-3 w-3" />
          View Floor Plan
        </Button>
      )}
    </div>
  );
}