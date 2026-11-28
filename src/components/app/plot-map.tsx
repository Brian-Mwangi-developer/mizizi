import { Map as MapIcon } from "lucide-react";
import { cn } from "cn";
import { GooglePlotMap } from "./google-plot-map";

export type MapPlot = {
  id: string;
  code: string;
  lat: number | null;
  lon: number | null;
  polygon: [number, number][] | null;
  status: "clear" | "recheck" | "flagged" | "unchecked";
  highlight?: boolean;
};

const fill: Record<MapPlot["status"], string> = { clear: "var(--primary)", recheck: "var(--warn)", flagged: "var(--destructive)", unchecked: "var(--faint)" };

/**
 * Contributing plots on a map. With NEXT_PUBLIC_GOOGLE_MAPS_API_KEY set, this is Google Maps satellite imagery;
 * without it (a fresh checkout, tests, an offline demo) it falls back to the plots drawn at their real coordinates.
 */
export function PlotMap({ plots, className, height = 380, caption = "plots at their recorded coordinates" }: { plots: MapPlot[]; className?: string; height?: number; caption?: string }) {
  if (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) return <GooglePlotMap plots={plots} className={className} height={height} caption={caption} />;
  return <SketchPlotMap plots={plots} className={className} height={height} caption={caption} />;
}

function SketchPlotMap({ plots, className, height, caption }: { plots: MapPlot[]; className?: string; height: number; caption: string }) {
  const placed = plots.filter((p) => (p.polygon && p.polygon.length > 2) || (p.lat != null && p.lon != null));
  const pts = placed.flatMap((p) => (p.polygon && p.polygon.length > 2 ? p.polygon : [[p.lon!, p.lat!] as [number, number]]));
  const W = 1000;
  const H = 600;
  const pad = 40;
  let X: (lon: number) => number = () => W / 2;
  let Y: (lat: number) => number = () => H / 2;
  if (pts.length) {
    const lons = pts.map((p) => p[0]);
    const lats = pts.map((p) => p[1]);
    const [minX, maxX, minY, maxY] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
    const k = Math.min((W - pad * 2) / Math.max(maxX - minX, 1e-4), (H - pad * 2) / Math.max(maxY - minY, 1e-4));
    const ox = (W - (maxX - minX) * k) / 2;
    const oy = (H - (maxY - minY) * k) / 2;
    X = (lon) => ox + (lon - minX) * k;
    Y = (lat) => H - oy - (lat - minY) * k;
  }
  return (
    <figure className={cn("relative overflow-hidden rounded-[14px] border bg-[#E6EDE8] dark:bg-[#11201D]", className)} style={{ height }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" role="img" aria-label={`Map of ${placed.length} plots`}>
        {[120, 240, 360, 480].map((y, i) => (
          <path key={y} d={`M-20 ${y} C 200 ${y - 40 + i * 10}, 400 ${y + 50}, 620 ${y - 10} S 900 ${y - 30}, 1020 ${y + 10}`} fill="none" className="stroke-[#CCDACE] dark:stroke-[#1E3330]" strokeWidth={1.5} />
        ))}
        <path d="M 0 560 C 160 420, 260 380, 420 330 S 700 160, 820 0" fill="none" className="stroke-[#CFE0EA] dark:stroke-[#1B3040]" strokeWidth={14} />
        {placed.map((p) =>
          p.polygon && p.polygon.length > 2 ? (
            <polygon key={p.id} points={p.polygon.map(([lo, la]) => `${X(lo)},${Y(la)}`).join(" ")} fill={fill[p.status]} fillOpacity={0.22} stroke={fill[p.status]} strokeWidth={p.highlight ? 4 : 2}>
              <title>{p.code}</title>
            </polygon>
          ) : (
            <g key={p.id}>
              <circle cx={X(p.lon!)} cy={Y(p.lat!)} r={p.highlight ? 11 : 7} fill={fill[p.status]} stroke="white" strokeWidth={p.highlight ? 3 : 2}>
                <title>{p.code}</title>
              </circle>
            </g>
          ),
        )}
      </svg>
      <figcaption className="absolute bottom-3 left-3 flex items-center gap-2 rounded-lg border bg-card/95 px-2.5 py-1.5 text-xs text-muted-foreground">
        <MapIcon className="size-3.5" aria-hidden />
        {placed.length} {caption} · map key not set
      </figcaption>
    </figure>
  );
}

export function MapLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-primary" />● Clear after 2020</li>
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-warn" />▲ Needs re-check</li>
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-destructive" />✕ Flagged</li>
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-faint" />○ Not checked</li>
    </ul>
  );
}
