from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENV_PATH = ROOT / ".env"

SECRET_KEYS = (
    "EE_PROJECT",
    "EE_BUCKET",
    "EE_CREDENTIALS_JSON",
    "COPERNICUS_USERNAME",
    "COPERNICUS_PASSWORD",
    "huggingface",
    "modaltoken",
)


def load_env(path: Path = ENV_PATH) -> dict[str, str]:
    values: dict[str, str] = {}
    for line in path.read_text().splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key, value = stripped.split("=", 1)
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
            value = value[1:-1]
        values[key] = value
    return values


def init_ee(env: dict[str, str] | None = None) -> None:
    import ee

    values = env or load_env()
    os.environ["EARTHENGINE_TOKEN"] = values["EE_CREDENTIALS_JSON"]
    ee.Initialize(project=values["EE_PROJECT"])


def hf_token(env: dict[str, str] | None = None) -> str:
    values = env or load_env()
    return values["huggingface"]


def modal_secret_dict(env: dict[str, str] | None = None) -> dict[str, str]:
    values = env or load_env()
    mapping = {
        "EE_PROJECT": "EE_PROJECT",
        "EE_BUCKET": "EE_BUCKET",
        "EE_CREDENTIALS_JSON": "EARTHENGINE_TOKEN",
        "COPERNICUS_USERNAME": "COPERNICUS_USERNAME",
        "COPERNICUS_PASSWORD": "COPERNICUS_PASSWORD",
        "huggingface": "HF_TOKEN",
    }
    return {target: values[source] for source, target in mapping.items() if source in values}
