---
library_name: scikit-learn
tags:
- eo
- eudr
- coffee
- kenya
- weak-baseline
---

# Mizizi Trace Nyeri weak baseline

This is a pipeline smoke-test model, not an EUDR compliance decision model.

It is a logistic regression over per-plot summary features sampled from public Earth Engine layers for synthetic Nyeri test plots:

- FDaP Coffee Probability model 2026a (`probability`, years 2020 and 2024)
- JRC GFC2020 V4 (`Map`; unavailable at the Nyeri test points)
- Hansen global forest change (`treecover2000`, `loss`, `lossyear`, `datamask`)
- Sentinel-2 L2A harmonized median NDVI and observation count
- Sentinel-1 GRD VV/VH medians

Labels are weak: a plot is treated as coffee-present when the 2024 FDaP probability is at least `0.33`. No human labels were used.

Do not use this model to clear or reject plots, file DDS submissions, or replace the cooperative's manual check. It exists to verify that the Mizizi Trace EO pipeline can sample public data, train through Modal, and publish artifacts to Hugging Face.

Attribution: "Produced by Google for the Forest Data Partnership" for FDaP layers.
