from __future__ import annotations

import csv
import hashlib
from dataclasses import dataclass
from pathlib import Path

DROP_COLUMNS = {
    "farmer_name",
    "farmer_id",
    "member_no",
    "phone",
    "id_last4",
    "national_id",
    "farmer_details",
    "aggregator_ref",
}

REQUIRED_COLUMNS = ("plot_code", "lat", "lon", "area_ha", "geometry_type")


@dataclass(frozen=True)
class PlotRecord:
    plot_code: str
    lat: float
    lon: float
    area_ha: float
    geometry_type: str
    check_status: str = "unchecked"
    consent_plot_sharing: bool = False
    coffee_source_factory: str = ""
    production_from: str = ""
    production_to: str = ""
    polygon_geojson: str = ""
    source_dataset: str = ""
    source_id: str = ""
    source_score: str = ""
    source_distance_m: str = ""


def from_csv(path: Path) -> list[PlotRecord]:
    with path.open(newline="") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames is None:
            raise ValueError("CSV has no header")
        missing = [column for column in REQUIRED_COLUMNS if column not in reader.fieldnames]
        if missing:
            raise ValueError(f"CSV missing columns: {', '.join(missing)}")
        records: list[PlotRecord] = []
        seen: set[str] = set()
        for row in reader:
            code = (row.get("plot_code") or "").strip()
            if not code or code in seen:
                continue
            seen.add(code)
            consent = (row.get("consent_plot_sharing") or "").strip().lower()
            records.append(
                PlotRecord(
                    plot_code=code,
                    lat=float(row["lat"]),
                    lon=float(row["lon"]),
                    area_ha=float(row["area_ha"]),
                    geometry_type=(row.get("geometry_type") or "point").strip(),
                    check_status=(row.get("check_status") or "unchecked").strip(),
                    consent_plot_sharing=consent in ("true", "1", "yes", "y"),
                    coffee_source_factory=(row.get("coffee_source_factory") or "").strip(),
                    production_from=(row.get("production_from") or "").strip(),
                    production_to=(row.get("production_to") or "").strip(),
                    polygon_geojson=(row.get("polygon_geojson") or "").strip(),
                    source_dataset=(row.get("source_dataset") or "").strip(),
                    source_id=(row.get("source_id") or "").strip(),
                    source_score=(row.get("source_score") or "").strip(),
                    source_distance_m=(row.get("source_distance_m") or "").strip(),
                )
            )
    return records


def properties(record: PlotRecord) -> dict[str, object]:
    return {
        "plot_code": record.plot_code,
        "area_ha": record.area_ha,
        "geometry_type": record.geometry_type,
        "check_status": record.check_status,
        "consent_plot_sharing": record.consent_plot_sharing,
        "coffee_source_factory": record.coffee_source_factory,
        "production_from": record.production_from,
        "production_to": record.production_to,
        "source_dataset": record.source_dataset,
        "source_id": record.source_id,
        "source_score": record.source_score,
        "source_distance_m": record.source_distance_m,
        "polygon_sha256": hashlib.sha256(record.polygon_geojson.encode()).hexdigest()
        if record.polygon_geojson
        else "",
    }


def to_feature_collection(records: list[PlotRecord]):
    import ee

    import json

    features = []
    for record in records:
        geometry = (
            ee.Geometry(json.loads(record.polygon_geojson))
            if record.polygon_geojson
            else ee.Geometry.Point([record.lon, record.lat], proj="EPSG:4326")
        )
        features.append(ee.Feature(geometry, properties(record)))
    return ee.FeatureCollection(features)


def record_digest(record: PlotRecord, values: dict[str, object]) -> str:
    payload = {**properties(record), **values}
    encoded = repr(sorted(payload.items(), key=lambda item: item[0])).encode()
    return hashlib.sha256(encoded).hexdigest()
