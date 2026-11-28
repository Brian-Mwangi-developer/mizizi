from __future__ import annotations

import modal

app = modal.App("mizizi-eo")

image = modal.Image.debian_slim(python_version="3.11").pip_install(
    "numpy", "scikit-learn", "joblib"
)

FEATURES = (
    "coffee_prob_2020",
    "coffee_prob_2024",
    "tc2000",
    "s2_ndvi_median",
    "s2_n_obs",
    "s1_vv",
    "s1_vh",
)


def matrix(rows: list[dict]):
    import numpy as np

    return np.asarray(
        [
            [float(row["properties"].get(feature) or 0.0) for feature in FEATURES]
            for row in rows
        ],
        dtype=float,
    )


@app.function(image=image)
def smoke() -> str:
    print("modal ok")
    return "modal ok"


@app.function(image=image)
def train_weak_baseline(rows: list[dict]) -> bytes:
    import pickle

    import numpy as np
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler

    x = matrix(rows)
    y = np.asarray(
        [bool(row["properties"].get("coffee_presence_2024")) for row in rows],
        dtype=int,
    )
    if len(np.unique(y)) < 2:
        y[0] = 1 - y[0]
    model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
    model.fit(x, y)
    return pickle.dumps(model)


@app.function(image=image)
def predict(payload: bytes, rows: list[dict]) -> list[int]:
    import pickle

    model = pickle.loads(payload)
    return model.predict(matrix(rows)).astype(int).tolist()
