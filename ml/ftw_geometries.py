from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

from . import data_contract

FTW_URL = "https://data.source.coop/ftw/global-data-2e/vector/2025/zone=37/utm37.parquet"
FIELDS = (
    "plot_code",
    "lat",
    "lon",
    "area_ha",
    "geometry_type",
    "check_status",
    "consent_plot_sharing",
    "coffee_source_factory",
    "production_from",
    "production_to",
    "polygon_geojson",
    "source_dataset",
    "source_id",
    "source_score",
    "source_distance_m",
)


def match_points(points: list, west: float, south: float, east: float, north: float, max_m: float) -> dict[int, dict]:
    import duckdb

    con = duckdb.connect()
    con.execute("INSTALL spatial; LOAD spatial; INSTALL httpfs; LOAD httpfs;")
    values = ", ".join(
        f"({index}, {point.lon}, {point.lat})" for index, point in enumerate(points)
    )
    max_deg = max_m / 111320
    query = f'''WITH pts AS (
        SELECT col0 AS idx, col1 AS lon, col2 AS lat
        FROM (VALUES {values})
    ), candidates AS (
        SELECT pts.idx, f.id, f."metrics:area" AS area, f.score AS score,
               ST_AsGeoJSON(f.geometry) AS geojson,
               ST_Distance(f.geometry, ST_Point(pts.lon, pts.lat)) AS distance_deg
        FROM read_parquet('{FTW_URL}') f
        CROSS JOIN pts
        WHERE f.bbox.xmin BETWEEN {west} AND {east}
          AND f.bbox.ymin BETWEEN {south} AND {north}
          AND ST_Distance(f.geometry, ST_Point(pts.lon, pts.lat)) <= {max_deg}
    )
    SELECT idx, id, area, score, geojson, distance_deg
    FROM candidates
    QUALIFY ROW_NUMBER() OVER (PARTITION BY idx ORDER BY distance_deg) = 1'''
    rows = con.execute(query).fetchall()
    return {
        int(row[0]): {
            "id": row[1],
            "area": float(row[2]),
            "score": int(row[3]),
            "geojson": json.loads(row[4]),
            "distance_deg": float(row[5]),
        }
        for row in rows
    }


def ring(geojson: dict) -> list[list[float]]:
    coordinates = geojson["coordinates"]
    if geojson["type"] == "Polygon":
        return coordinates[0]
    return coordinates[0][0]


def centroid(geojson: dict) -> tuple[float, float]:
    points = ring(geojson)
    return (
        sum(point[0] for point in points) / len(points),
        sum(point[1] for point in points) / len(points),
    )


def main() -> None:
    root = Path(__file__).parent
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--input", type=Path, default=root / "fixtures" / "nyeri_plots.csv"
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=root / "fixtures" / "nyeri_ftw_plots.csv",
    )
    parser.add_argument("--max-distance-m", type=float, default=300)
    args = parser.parse_args()

    points = data_contract.from_csv(args.input)
    west = min(point.lon for point in points) - 0.02
    east = max(point.lon for point in points) + 0.02
    south = min(point.lat for point in points) - 0.02
    north = max(point.lat for point in points) + 0.02
    matches = match_points(points, west, south, east, north, args.max_distance_m)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    matched = 0
    with args.output.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS)
        writer.writeheader()
        for index, point in enumerate(points):
            polygon = matches.get(index)
            if polygon is None:
                continue
            lon, lat = centroid(polygon["geojson"])
            writer.writerow(
                {
                    "plot_code": f"FTW-{point.plot_code}",
                    "lat": f"{lat:.6f}",
                    "lon": f"{lon:.6f}",
                    "area_ha": f"{polygon['area'] / 10000:.4f}",
                    "geometry_type": "polygon",
                    "check_status": "unchecked",
                    "consent_plot_sharing": "false",
                    "coffee_source_factory": point.coffee_source_factory,
                    "production_from": point.production_from,
                    "production_to": point.production_to,
                    "polygon_geojson": json.dumps(
                        polygon["geojson"], separators=(",", ":")
                    ),
                    "source_dataset": "ftw-global-2e-2025",
                    "source_id": polygon["id"],
                    "source_score": str(polygon["score"]),
                    "source_distance_m": str(
                        round(polygon["distance_deg"] * 111320)
                    ),
                }
            )
            matched += 1
    print(
        f"Matched {matched} of {len(points)} points to FTW 2025 polygons to {args.output}"
    )


if __name__ == "__main__":
    main()
