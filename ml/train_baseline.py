from __future__ import annotations

import argparse
import json
from pathlib import Path

from .modal_train import app, predict, train_weak_baseline


def main() -> None:
    root = Path(__file__).parent
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--evidence", type=Path, default=root / "data" / "nyeri_evidence.jsonl"
    )
    parser.add_argument(
        "--output", type=Path, default=root / "outputs" / "weak_baseline.joblib"
    )
    args = parser.parse_args()

    rows = [json.loads(line) for line in args.evidence.read_text().splitlines()]
    with app.run():
        payload = train_weak_baseline.remote(rows)
        predictions = predict.remote(payload, rows)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(payload)
    print(f"Trained weak baseline on {len(rows)} plots to {args.output}")
    print(f"Verified predictions on {len(predictions)} plots")


if __name__ == "__main__":
    main()
