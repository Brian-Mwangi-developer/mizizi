from __future__ import annotations

import csv
import json
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .ee_sample import sample


def normalise_ring(points: list[list[float]]) -> list[list[float]]:
    ring = [[float(lon), float(lat)] for lon, lat in points]
    if len(ring) < 3:
        raise ValueError("A polygon needs at least three vertices")
    if ring[0] != ring[-1]:
        ring.append(ring[0])
    return ring


def analyse(payload: dict) -> dict:
    code = str(payload.get("plotCode") or "PLOT").strip()[:80]
    ring = normalise_ring(payload["polygon"])
    area_ha = float(payload.get("areaHa") or 0) or 0.01
    lon = sum(p[0] for p in ring[:-1]) / (len(ring) - 1)
    lat = sum(p[1] for p in ring[:-1]) / (len(ring) - 1)
    geometry = {"type": "Polygon", "coordinates": [ring]}
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        input_path = work / "plot.csv"
        output_path = work / "evidence.jsonl"
        with input_path.open("w", newline="") as handle:
            writer = csv.DictWriter(
                handle,
                fieldnames=[
                    "plot_code",
                    "lat",
                    "lon",
                    "area_ha",
                    "geometry_type",
                    "polygon_geojson",
                    "check_status",
                    "consent_plot_sharing",
                ],
            )
            writer.writeheader()
            writer.writerow(
                {
                    "plot_code": code,
                    "lat": lat,
                    "lon": lon,
                    "area_ha": area_ha,
                    "geometry_type": "polygon",
                    "polygon_geojson": json.dumps(geometry, separators=(",", ":")),
                    "check_status": "unchecked",
                    "consent_plot_sharing": "false",
                }
            )
        count = sample(input_path, output_path)
        if count < 1:
            raise ValueError("Earth Engine returned no sample for the polygon")
        row = json.loads(output_path.read_text().splitlines()[0])
    p = row["properties"]
    return {
        "mode": "earth-engine",
        "plotCode": code,
        "sourceDataset": "fdap-coffee-2026a + hansen-2025 + sentinel",
        "observedAt": datetime.now(timezone(timedelta(hours=3))).date().isoformat(),
        "coffeeProb2020": p.get("coffee_prob_2020"),
        "coffeeProb2024": p.get("coffee_prob_2024"),
        "coffeePresence2024": bool(p.get("coffee_presence_2024")),
        "deforestationAfter2020": bool(p.get("deforestation_after_2020")),
        "gfc2020Available": bool(p.get("gfc2020_available")),
        "lossYear": p.get("lossyear"),
        "ndviMedian2024": p.get("s2_ndvi_median"),
        "geometrySha256": p.get("polygon_sha256") or row.get("sha256"),
        "distanceM": None,
        "note": "Advisory EO signals for review only. Human review is required before a plot is cleared.",
    }


def main() -> None:
    payload = json.load(sys.stdin)
    print(json.dumps(analyse(payload), sort_keys=True))


if __name__ == "__main__":
    main()
