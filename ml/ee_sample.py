from __future__ import annotations

import argparse
import json
from pathlib import Path

from . import config, data_contract


def build_image(features):
    import ee

    fdap = ee.ImageCollection("projects/forestdatapartnership/assets/coffee/model_2026a")

    def coffee(year: int):
        return (
            fdap.filterDate(f"{year}-01-01", f"{year + 1}-01-01")
            .filterBounds(features)
            .mosaic()
            .select("probability")
            .rename(f"coffee_prob_{year}")
        )

    gfc = ee.Image("JRC/GFC2020/V4").select("Map").rename("gfc2020")
    hansen = ee.Image("UMD/hansen/global_forest_change_2025_v1_13").select(
        ["treecover2000", "loss", "lossyear", "datamask"],
        ["tc2000", "loss", "lossyear", "datamask"],
    )

    def cloud_free(image):
        return image.updateMask(image.select("SCL").lte(7))

    def ndvi(image):
        index = image.normalizedDifference(["B8", "B4"]).rename("ndvi")
        return image.addBands(index).copyProperties(image, ["system:time_start"])

    s2 = (
        ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
        .filterDate("2024-01-01", "2025-12-31")
        .filterBounds(features)
        .map(cloud_free)
        .map(ndvi)
    )
    s2_median = s2.median().select(["B4", "B8", "B3", "ndvi"]).rename(
        ["s2_red", "s2_nir", "s2_blue", "s2_ndvi_median"]
    )
    s2_count = s2.select("ndvi").count().rename("s2_n_obs")

    s1 = (
        ee.ImageCollection("COPERNICUS/S1_GRD")
        .filterDate("2024-01-01", "2025-12-31")
        .filterBounds(features)
        .filter(ee.Filter.listContains("transmitterReceiverPolarisation", "VV"))
        .filter(ee.Filter.eq("instrumentMode", "IW"))
    )
    s1_median = s1.select(["VV", "VH"]).median().rename(["s1_vv", "s1_vh"])

    return ee.Image.cat(
        coffee(2020), coffee(2024), gfc, hansen, s2_median, s2_count, s1_median
    )


def derive_flags(properties: dict) -> dict:
    lossyear = properties.get("lossyear")
    try:
        after_2020 = lossyear is not None and int(lossyear) >= 21
    except (TypeError, ValueError):
        after_2020 = False
    probability = properties.get("coffee_prob_2024")
    try:
        present = probability is not None and float(probability) >= 0.33
    except (TypeError, ValueError):
        present = False
    properties["deforestation_after_2020"] = after_2020
    properties["coffee_presence_2024"] = present
    properties["gfc2020_available"] = properties.get("gfc2020") is not None
    return properties


def sample(input_path: Path, output_path: Path, limit: int | None = None) -> int:
    import ee

    env = config.load_env()
    config.init_ee(env)
    records = data_contract.from_csv(input_path)
    if limit is not None:
        records = records[:limit]
    if not records:
        raise ValueError("No plot records to sample")

    features = data_contract.to_feature_collection(records)
    image = build_image(features)
    reduced = image.reduceRegions(
        collection=features, reducer=ee.Reducer.first(), scale=10
    ).getInfo()["features"]

    by_code = {record.plot_code: record for record in records}
    output_path.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with output_path.open("w") as handle:
        for item in reduced:
            properties = dict(item["properties"])
            code = str(properties.pop("plot_code", ""))
            record = by_code.get(code)
            if record is None:
                continue
            properties = derive_flags(properties)
            row = {
                "plot_code": code,
                "geometry": item["geometry"],
                "properties": properties,
                "sha256": data_contract.record_digest(record, properties),
            }
            handle.write(json.dumps(row, sort_keys=True) + "\n")
            count += 1
    return count


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--input",
        type=Path,
        default=Path(__file__).parent / "fixtures" / "nyeri_plots.csv",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).parent / "data" / "nyeri_evidence.jsonl",
    )
    parser.add_argument("--limit", type=int)
    args = parser.parse_args()
    count = sample(args.input, args.output, args.limit)
    print(f"Sampled {count} plots to {args.output}")


if __name__ == "__main__":
    main()
