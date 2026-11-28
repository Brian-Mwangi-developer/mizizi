"use client";

import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import { Map as MapIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import type { MapPlot } from "./plot-map";

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

/** Brighter tones from the dark theme: they stay readable on satellite imagery. Status is also named in the info window, never colour alone. */
const COLOR: Record<MapPlot["status"], string> = { clear: "#6FB3A9", recheck: "#E7B166", flagged: "#F0857A", unchecked: "#C9D1CE" };
const LABEL: Record<MapPlot["status"], string> = { clear: "● Clear after 31 Dec 2020", recheck: "▲ Needs re-check", flagged: "✕ Flagged", unchecked: "○ Not checked" };

let configured = false;
function configure() {
  if (configured) return;
  setOptions({ key: KEY, v: "weekly" });
  configured = true;
}

type Feature = { type: "Feature"; properties: Record<string, unknown>; geometry: { type: "Point"; coordinates: [number, number] } | { type: "Polygon"; coordinates: [number, number][][] } };

function toFeatures(plots: MapPlot[]): { type: "FeatureCollection"; features: Feature[] } {
  return {
    type: "FeatureCollection",
    features: plots.flatMap((p): Feature[] => {
      const properties = { id: p.id, code: p.code, status: p.status, highlight: !!p.highlight };
      if (p.polygon && p.polygon.length > 2) return [{ type: "Feature", properties, geometry: { type: "Polygon", coordinates: [p.polygon] } }];
      if (p.lat != null && p.lon != null) return [{ type: "Feature", properties, geometry: { type: "Point", coordinates: [p.lon, p.lat] } }];
      return [];
    }),
  };
}

/** Contributing plots on Google Maps satellite imagery: points up to 4 ha, polygons above. */
export function GooglePlotMap({ plots, className, height, caption }: { plots: MapPlot[]; className?: string; height: number; caption: string }) {
  const el = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const placed = plots.filter((p) => (p.polygon && p.polygon.length > 2) || (p.lat != null && p.lon != null));
  // Re-draw only when the plots themselves change, not on every parent render.
  const signature = placed.map((p) => `${p.id}:${p.status}:${p.highlight ? 1 : 0}`).join("|");

  useEffect(() => {
    let cancelled = false;
    let listener: google.maps.MapsEventListener | undefined;
    (async () => {
      try {
        configure();
        const { Map, InfoWindow } = await importLibrary("maps");
        const { LatLngBounds } = await importLibrary("core");
        if (cancelled || !el.current) return;
        const map = new Map(el.current, {
          mapTypeId: "hybrid",
          center: { lat: -0.42, lng: 36.98 }, // Nyeri, until bounds are fitted
          zoom: 12,
          streetViewControl: false,
          fullscreenControl: true,
          mapTypeControl: true,
          mapTypeControlOptions: { mapTypeIds: ["hybrid", "terrain"] },
          clickableIcons: false,
          // Hide shops, hotels and transit so the coffee plots are what stands out.
          styles: [
            { featureType: "poi", stylers: [{ visibility: "off" }] },
            { featureType: "transit", stylers: [{ visibility: "off" }] },
          ],
          gestureHandling: "cooperative",
        });
        map.data.addGeoJson(toFeatures(placed));
        map.data.setStyle((f) => {
          const status = f.getProperty("status") as MapPlot["status"];
          const hi = !!f.getProperty("highlight");
          const color = COLOR[status] ?? COLOR.unchecked;
          return {
            fillColor: color,
            fillOpacity: 0.3,
            strokeColor: hi ? "#FFFFFF" : color,
            strokeWeight: hi ? 3 : 2,
            icon: { path: google.maps.SymbolPath.CIRCLE, scale: hi ? 8 : 6, fillColor: color, fillOpacity: 1, strokeColor: "#FFFFFF", strokeWeight: 2 },
          };
        });
        const info = new InfoWindow();
        listener = map.data.addListener("click", (e: google.maps.Data.MouseEvent) => {
          const code = String(e.feature.getProperty("code"));
          const status = e.feature.getProperty("status") as MapPlot["status"];
          const box = document.createElement("div");
          box.style.cssText = "font: 13px/1.4 Inter, system-ui, sans-serif; color: #1F2A28; padding: 2px 4px";
          const strong = document.createElement("strong");
          strong.textContent = code; // textContent: plot codes never become HTML
          const line = document.createElement("div");
          line.textContent = LABEL[status] ?? status;
          box.append(strong, line);
          info.setContent(box);
          info.setPosition(e.latLng);
          info.open({ map });
        });
        if (placed.length) {
          const b = new LatLngBounds();
          map.data.forEach((f) => f.getGeometry()?.forEachLatLng((ll) => b.extend(ll)));
          map.fitBounds(b, 48);
          if (placed.length === 1) google.maps.event.addListenerOnce(map, "idle", () => map.setZoom(Math.min(map.getZoom() ?? 16, 16)));
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      listener?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `signature` captures the plot data
  }, [signature]);

  return (
    <figure className={cn("relative overflow-hidden rounded-[14px] border bg-[#11201D]", className)} style={{ height }}>
      <div ref={el} className="absolute inset-0" role="img" aria-label={`Satellite map of ${placed.length} ${caption}`} />
      {failed ? (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white/80">The map couldn&apos;t load. Check the connection, or that this site is allowed on the Google Maps API key.</p>
      ) : null}
      <figcaption className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-lg border bg-card/95 px-2.5 py-1.5 text-xs text-muted-foreground">
        <MapIcon className="size-3.5" aria-hidden />
        {placed.length} {caption}
      </figcaption>
    </figure>
  );
}
