from __future__ import annotations

import argparse
from pathlib import Path

from . import config


def publish_dataset(input_path: Path, fixture_path: Path, repo_id: str) -> str:
    from huggingface_hub import HfApi

    api = HfApi(token=config.hf_token())
    api.create_repo(repo_id=repo_id, repo_type="dataset", private=True, exist_ok=True)
    api.upload_file(
        path_or_fileobj=str(input_path),
        path_in_repo="data/nyeri_evidence.jsonl",
        repo_id=repo_id,
        repo_type="dataset",
    )
    api.upload_file(
        path_or_fileobj=str(fixture_path),
        path_in_repo="data/nyeri_plots.csv",
        repo_id=repo_id,
        repo_type="dataset",
    )
    return f"https://huggingface.co/datasets/{repo_id}"


def publish_model(model_path: Path, card_path: Path, repo_id: str) -> str:
    from huggingface_hub import HfApi

    api = HfApi(token=config.hf_token())
    api.create_repo(repo_id=repo_id, repo_type="model", private=True, exist_ok=True)
    api.upload_file(
        path_or_fileobj=str(model_path),
        path_in_repo="model.joblib",
        repo_id=repo_id,
        repo_type="model",
    )
    api.upload_file(
        path_or_fileobj=str(card_path),
        path_in_repo="README.md",
        repo_id=repo_id,
        repo_type="model",
    )
    return f"https://huggingface.co/{repo_id}"


def main() -> None:
    root = Path(__file__).parent
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--evidence", type=Path, default=root / "data" / "nyeri_evidence.jsonl"
    )
    parser.add_argument(
        "--fixture", type=Path, default=root / "fixtures" / "nyeri_plots.csv"
    )
    parser.add_argument("--model", type=Path, default=root / "outputs" / "weak_baseline.joblib")
    parser.add_argument("--card", type=Path, default=root / "model_card.md")
    parser.add_argument("--dataset-repo", default="keya254/mizizi-nyeri-eo-baseline")
    parser.add_argument("--model-repo", default="keya254/mizizi-nyeri-weak-baseline")
    parser.add_argument("--dataset-only", action="store_true")
    parser.add_argument("--model-only", action="store_true")
    args = parser.parse_args()

    if not args.model_only:
        print("Dataset:", publish_dataset(args.evidence, args.fixture, args.dataset_repo))
    if not args.dataset_only and args.model.exists():
        print("Model:", publish_model(args.model, args.card, args.model_repo))


if __name__ == "__main__":
    main()
