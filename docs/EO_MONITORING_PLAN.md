# Earth observation verification plan

Status: proposal, 28 Nov 2026. No code changed yet. Read [`CLAUDE.md`](../CLAUDE.md), [`AGENT_GUIDE.md`](AGENT_GUIDE.md) and [`USER_FLOWS.md`](USER_FLOWS.md) before implementing any part of this.

## 1. Decisions and scope

Two decisions shape this plan:

- **EUDR evidence only.** We verify plot geolocation, coffee presence at the plot, no forest conversion after 31 Dec 2020, and the production window. We do not claim to verify farming methods such as pruning, spraying or shade management. EUDR does not define those practices, and satellite imagery cannot reliably prove them on small Kenyan plots.
- **No ground truth labels yet.** We start with public, authoritative products. Fine-tuning is gated on a labelled plot set and on that fine-tuning beating a simple baseline on geographically held out data.

The purpose is to replace the current stand-in described in [`AGENT_GUIDE.md` §6](AGENT_GUIDE.md#6-stand-ins-dont-make-them-look-real): "Deforestation data: check status entered by hand, with its source". Earth observation becomes the source behind that check, with a person still accountable for the result.

## 2. What the docs already establish

| Source | What it says |
|---|---|
| `CLAUDE.md` §5 | EUDR needs WGS84 geolocation for every plot, a point up to 4 ha and a polygon above, a production window, supplier details, no deforestation after 31 Dec 2020, and legal production. Kenya being low risk does not remove the data duty. |
| `CLAUDE.md` §9 | Deforestation checks should use EU Observatory or similar satellite datasets as one input, with the evidence and source stored. |
| `src/db/schema/domain.ts:87` | `plot.check_status` is `clear`, `recheck`, `flagged` or `unchecked`, with `check_source` and `checked_on`. This is the human decision field. |
| `src/lib/lineage.ts:121` | `readiness()` blocks a pack when any plot lacks a location, a polygon over 4 ha, a clear check or consent. This gate stays. |
| `src/lib/packs/build.ts:34` | `plots.geojson` already carries `mizizi:deforestation_check`, `mizizi:check_source` and `mizizi:checked_on`. An EO evidence file can sit beside it. |
| `USER_FLOWS.md` Flow 8 and Flow 13 | A cooperative records the check by hand today, and a blocked pack becomes signable when the check is clear. |

EUDR Article 9(1)(g) asks for adequately conclusive and verifiable information that a product is deforestation free. Article 12 explicitly lists Earth observation data, including Copernicus, as a technical means. The Commission's own guidance says the JRC 2020 forest map is non mandatory, non exclusive and not legally binding, and that a spatial match or mismatch is not a verdict. We follow that line: **an EO alert is a prompt to investigate, not an automatic approval or rejection.**

## 3. What each EUDR requirement can get from satellites

| Requirement | EO signal | Strength | Our rule |
|---|---|---|---|
| Plot geolocation | Existing polygon or point in `plot`, checked against imagery | Strong for geometry, not for ownership | Cooperative records and verifies it |
| Coffee grown on the plot | Forest Data Partnership coffee probability map, plus our own classifier later | Medium in smallholder intercropping | Supporting evidence, never the sole decision |
| No forest on 31 Dec 2020 | JRC Global Forest Cover 2020 map, current version V4, 10 m | Medium. The map is tuned to over flag | First filter. A match means review, not failure |
| No forest conversion after 2020 | Forest loss layers, Sentinel 1 and Sentinel 2 time series | Medium. Cloud and small clearings are hard | Alerts go to a reviewer with a date and confidence |
| Production window | Delivery dates are already in `delivery.delivered_at` | Strong from our records, weak from EO | Use our records as primary |
| Legal production | Licences, county grower register, supplier CSV | None from EO | Keep the existing `suppliers.csv` |
| Farming methods | Not reliably observable at 10 m on these plots | Not applicable | Out of scope by decision |

RADD forest alerts are useful in humid tropical forest, but their baseline is a humid tropical forest mask. Nyeri's coffee plots are highland smallholdings, so we must check RADD coverage before using it here. Kenyan dryland studies also report that global forest products need local calibration. Treat all global layers as screening evidence.

## 4. Model and product selection

### Use first, no training required

| Asset | Why | Caveat |
|---|---|---|
| JRC `GFC2020` V4 on Earth Engine (`JRC/GFC2020/V4`) | Commission produced 2020 forest baseline at 10 m, free, aligned to the EUDR cut off date | Non binding, over flags by design, known omission at forest edges in heterogeneous landscapes |
| Forest Data Partnership coffee probability `model_2026a` (`projects/forestdatapartnership/assets/coffee/model_2026a`) | National scale coffee probability for Kenya, with 2020 and 2024 views. WHISP reports about 71% precision and recall at threshold 0.33 on its selection set | Benchmarked on their selection set, not on our cooperative plots. Coffee appears in WHISP output but does not feed its risk tree yet |
| WHISP, "What is in that Plot?" | Runs about 200 layers per geometry and returns low, high or more info needed for perennial crops, built for EUDR plot screening | An open screening tool, not a certificate. Need API access or a batch export route |
| Global Forest Change and GLAD S2 alerts | Dated forest loss after 2020, useful cross checks | Global products miss small clearings and have regional bias |
| Sentinel 2 L2A and Sentinel 1 GRD time series | Free Copernicus inputs, radar works through cloud, needed for any local model | 10 m pixels are coarse relative to small plots and intercropping is common |

A 2024 Kenya crop mapping study got 0.67 to 0.73 accuracy for coffee with Sentinel 2 alone because of mixed pixels. A Murang'a coffee landscape study reached kappa 0.98 with 13 band Sentinel 2 under more controlled conditions. Both point the same way: local validation decides, not the headline number.

### Fine tune later, if the baseline is not enough

| Candidate | Evidence | Role |
|---|---|---|
| **OlmoEarth v1.2 Base** | Best fine tuned result on PLANTEUR 2026, a tropical crop benchmark: 40.82 mIoU, ahead of supervised U-TAE and TSViT. Trained on Sentinel 1, Sentinel 2 and Landsat time series | First choice when labels exist |
| OlmoEarth v1.3 Base | State of the art 10 m annual embeddings, 64 or 128 dimensions, global 2023 to 2025 released freely. Also a competitive fine tuning backbone | Use embeddings now for a no GPU classifier. Check Kenya coverage for the years we need |
| AnySat | Strong spatial generalisation, handles mixed sensors and resolutions, reports gains on crop type and deforestation segmentation | Challenger model in the benchmark |
| Prithvi EO 2.0 600M | Strong crop segmentation results, open weights via Hugging Face and TerraTorch | Backup. Heavier and less tropical smallholder evidence |
| Random forest on Sentinel 1 and 2 time series | Kenya studies already reach useful accuracy with simple models | Mandatory control. If a foundation model does not beat it on held out plots, we do not ship the foundation model |

A 2026 study across seven agricultural datasets found foundation models often underperform conventional baselines on agricultural tasks, and that rankings change by dataset. It also found catastrophic forgetting when fine tuning on small local datasets. So the benchmark result above is a hypothesis to test, not a guarantee. We keep the simple baseline and choose by measured performance.

OlmoEarth weights use the OlmoEarth Artifact License. It permits this use and restricts military, defence and extractive industry uses. Get legal sign off before commercial deployment. JRC and Copernicus data are free. Very high resolution imagery such as Planet or Pléiades is commercial and only needed for reference labels or false positive review.

## 5. Data plan

### Per plot inputs from Earth Engine

For each plot code, using the stored point or polygon:

1. JRC `GFC2020` V4 forest presence at the 2020 cut off date, with the map version recorded.
2. Annual forest loss and dated alert layers from 2021 to the current season.
3. Sentinel 2 L2A monthly composites and Sentinel 1 VV and VH, with cloud and observation counts.
4. FDaP coffee probability for 2020 and 2024.
5. ESA WorldCover and a DEM as context.
6. Production window from our own `delivery` rows.

The output is a small evidence record per plot: metrics, alert dates, layer versions, confidence, a pointer to any thumbnail or chip, and its SHA-256.

### Labels needed before fine tuning

Minimum viable set: 300 to 500 plots across at least three cooperatives, with:

- plot code only, never a farmer name, ID or phone number;
- a verified point or polygon;
- coffee present, absent or mixed;
- dated forest loss events, if any;
- season and reviewer identity;
- recorded consent for this second use of plot data.

Split by cooperative or county, never by random chip. Random splits leak neighbouring pixels and overstate accuracy. Follow the JRC guidance on VHR based reference data for perennial crops where photo interpretation is used.

### Privacy and logging

The export job takes `plot.code`, geometry, area and consent flag only. Farmer tables are never copied into model storage. Any screen or file that exposes plot data must also write an access log row, following [`AGENT_GUIDE.md` §1](AGENT_GUIDE.md#1-hard-rules-dont-break-these). Evidence files use plot codes, matching the existing GeoJSON rule.

## 6. How it fits into Mizizi Trace

1. An offline job reads plot geometry from Postgres and exports evidence to object storage. It writes append only `plot_observation` rows: plot id, observation period, source layers and versions, metrics as JSON, status suggestion, confidence, evidence SHA-256, reviewer and review time.
2. `/coop/plots` shows the EO evidence beside the existing manual check. A compliance reviewer accepts the suggestion or records a different `check_status` with a reason. We do not auto clear a plot in phase 1.
3. `readiness()` in `src/lib/lineage.ts` keeps using the human `check_status`. Later, after validation and sign off, we can decide that an EO verified observation satisfies the check. That is a separate product decision, not an implementation detail.
4. The pack builder adds `eo_evidence.csv` and an entry in `manifest.json`, plus a short section in `evidence_summary.pdf`. Signed packs stay byte for byte unchanged, so this only affects new versions. TRACES field names remain marked for verification.
5. Monitoring continues after shipment. If a new loss alert lands on a plot in a signed pack, the exporter is told and can issue a new version with the new evidence.

## 7. Training and evaluation on Modal

Order of work, to avoid spending GPU time too early:

1. Run the no GPU baseline: public layers, WHISP screening and an OlmoEarth v1.3 embedding classifier with a small scikit learn head.
2. Only if that baseline misses real cases, fine tune OlmoEarth v1.2 Base on Modal. Add AnySat as a challenger.
3. Use a frozen encoder warm up, then unfreeze, as the OlmoEarth reports prescribe. Start with LoRA or a small head before full fine tuning.
4. Report coffee F1 or mIoU and forest loss recall at a fixed false positive rate, per county, on geographic holdouts. Prefer recall for loss detection because a missed clearing is the compliance risk.
5. Publish the confusion matrix and thresholds with the model artifact. No model goes into the pack path without a reviewed evaluation.

Secrets needed on Modal: `MODAL_TOKEN_ID`, `MODAL_TOKEN_SECRET`, `HF_TOKEN` if weights are gated, the Earth Engine service account JSON, and object storage credentials or a Modal volume name. Start with one A10G for embedding work and one H100 for a Base fine tune. Set a monthly spend cap before the first run.

## 8. Phases

| Phase | Work | Needs |
|---|---|---|
| P0 | Access, data contract, confirm layer coverage over Nyeri | Section 9 items 1 to 3 |
| P1 | No GPU baseline, evidence schema, UI display, pack file | Real plot geometries or seed plots for pipeline testing |
| P2 | Labelled plot set with VHR or field review | Agronomist time and cooperative field access |
| P3 | Modal fine tuning and benchmark against the baseline | GPU quota and labels |
| P4 | Accept EO evidence into the readiness path, with human sign off | Compliance owner decision |
| P5 | Continuous monitoring and supersede flow | Running job and alert routing |

## 9. What I need from you

1. **Modal.** Workspace name, API token id and secret, GPU quota for at least one A10G and one H100 on demand, a monthly spend cap, and either an S3 compatible bucket or a Modal volume for chips and checkpoints.
2. **Google Earth Engine.** An Earth Engine enabled Google Cloud project and a service account key with Earth Engine access, permission to read the datasets in section 4, batch export quota, and a writable asset folder for exported GeoTIFFs.
3. **Copernicus.** CDSE or Sentinel Hub credentials only if Earth Engine export limits block us. JRC forest maps need no key.
4. **Plot data.** An export of real plot points and polygons with plot code, area, check status and consent flag. No farmer names, IDs or phone numbers. Delivery dates per plot for the production window. The seeded Nyeri plots are enough to test the pipeline, but not to validate a model.
5. **Labels and people.** A trained reviewer for 300 to 500 plots, using field visits or VHR photo interpretation, plus contact and field access at two or three cooperatives.
6. **Optional data access.** A WHISP API token if we use it in batch, confirmation that the FDaP coffee map covers our counties, and a Planet or Pléiades licence only if VHR review is needed.
7. **Decisions.** Who signs off an EO clear result, and what happens when a shipped plot is later flagged.
8. **Regulatory check.** Confirm EUDR dates, Kenya's risk classification and current TRACES field names with counsel. `CLAUDE.md` §11 and `DESIGN.md` open items say these must be verified, not assumed.

When we start coding, read the relevant guide under `node_modules/next/dist/docs/` first, as required by `AGENTS.md`.

## 10. Credentials, data and pipeline status

Verified without printing secret values:

- Earth Engine initializes with `.env` `EE_PROJECT` plus `EE_CREDENTIALS_JSON`. The FDaP collection has 22,064 images, band `probability`, and years available through `system:time_start`.
- Modal authenticates through `~/.modal.toml`; workspace is `brianosiemokeya`. `.env` only has `modaltoken` starting `ak-`, with no `MODAL_TOKEN_SECRET`, so remote containers use `modal.Secret.from_dict(config.modal_secret_dict())` until a workspace secret is created.
- Hugging Face token authenticates as user `keya254`, with no organisations. New repos were created private.

Public data confirmed usable:

- `projects/forestdatapartnership/assets/coffee/model_2026a`, CC-BY 4.0, attribution "Produced by Google for the Forest Data Partnership". FDaP reports 38,187 Kenya coffee polygons from 2023 in its reference database, but those polygons are not published as a downloadable training set. GCS COGs and a file index exist at `gs://earth-engine-public-requester-pays/forestdatapartnership/2026a/`.
- `allenai/OlmoEarth-v1_2-Base` and `allenai/OlmoEarth-v1_3-Base` are public and not gated. `allenai/planteur-benchmark`, `isp-uv-es/cv4a-kenya-crop-type-taco`, `aialliance/pastis` and `isaaccorley/pastis-embed` are public HF datasets. None are Kenya coffee labels.
- JRC `JRC/GFC2020/V3` and `JRC/GFC2020/V4` return no pixel value at the Nyeri test plots. Hansen `UMD/hansen/global_forest_change_2025_v1_13`, Sentinel-2 L2A harmonized and Sentinel-1 GRD do return values. This is why the sample rows carry `gfc2020_available`; do not treat missing JRC pixels as forest or non forest.

Working Nyeri scaffold:

- `ml/fixtures/nyeri_plots.csv`: 12 synthetic plots around Kaguru, Gikanda, Ichaguru and Othaya. No farmer names, IDs or phone numbers. `coffee_source_factory` and production dates are retained as provenance fields. In production the aggregator supplies farmer details and coffee source separately; `ml/data_contract.py` drops PII columns before any EO or HF export.
- `ml/ee_sample.py`: samples FDaP 2020/2024, JRC GFC2020 V4, Hansen, cloud filtered Sentinel-2 NDVI and count, and Sentinel-1 VV/VH into `ml/data/nyeri_evidence.jsonl`, with a SHA-256 per row.
- `ml/modal_train.py` and `ml/train_baseline.py`: train and verify a weak logistic regression baseline on Modal. This is a pipeline smoke test, not a compliance model; labels come from the FDaP threshold `0.33`.
- `ml/hf_publish.py`: publishes private artifacts to `keya254/mizizi-nyeri-eo-baseline` and `keya254/mizizi-nyeri-weak-baseline`. The model card says not to use the model for EUDR decisions.

Commands that work:

```bash
python -m ml.ee_sample
python -m ml.train_baseline
python -m ml.hf_publish
modal run ml/modal_train.py::smoke
```

First Nyeri run: 12 plots sampled, 3 coffee-present under the FDaP `0.33` threshold, 0 post-2020 Hansen loss flags, and all JRC pixels missing. Those numbers only prove layer access; they are not a compliance result and must not enter a pack.

P0 and the no GPU part of P1 are now done. P2 to P5 still need real plot geometries, consent flags, human labels, WHISP access and a compliance sign off decision.

## 11. Public field boundaries from source.coop

Two public catalogues were checked for real geometries. Neither supplies consented Kenya coffee plots, but both are useful as test geometry and pretraining data.

- `https://source.coop/ftw/harmonized-field-data/ke_ecaas` is the ECAAS Kenya field-boundary dataset: 1,349 GPS-walked smallholder polygons with crop type, planting and harvest dates, and yield. Data are published as fiboa GeoParquet and PMTiles at `https://data.source.coop/ftw/harmonized-field-data/ke_ecaas/latest/ke_ecaas.parquet`; DOI `10.5281/zenodo.8347998`; licence GPL-2.0-or-later. The `AGENTS.md` beside the data says CRS is EPSG:4326, `metrics:area` is square metres, and `year` is the edition year. Query results: no `coffee` rows; top crops are `Maize 526`, `Irish_Potatoes 384`, `Beans 242`, `Greengrams 129`, `Sorghum 68`; bbox is `34.1136368519856, -3.87244324011637, 38.721089102432, 1.21940779553077`; a 0.05 degree buffer around the Kaguru seed point `(36.9874, -0.4211)` contained 0 ECAAS polygons. Treat it as real Kenyan non-coffee/field-boundary data for negative examples and model pretraining, not as coffee ground truth. Its copyleft licence needs legal review before production training.
- `https://source.coop/ftw/global-data` is the Fields of The World root catalogue. Its 2e catalogue (`https://data.source.coop/ftw/global-data-2e/catalog.json`) publishes predicted field boundaries, not cadastral, legal or land-tenure records. The 2025 zone 37 asset used for Nyeri is `https://data.source.coop/ftw/global-data-2e/vector/2025/zone=37/utm37.parquet`: 3,996,448 predicted parcels, 2,526,968,001 bytes, with `id`, `collection`, `geometry`, `bbox`, `metrics:area`, `metrics:perimeter`, `score`, `determination:datetime` and `determination:method`. The model uses a minimum mean field probability of 0.10, removes holes under 100 m² and accepts fields over 900 m².

`ml/ftw_geometries.py` uses DuckDB over HTTPS to match the Nyeri seed points to the nearest FTW 2025 zone 37 polygons and writes `ml/fixtures/nyeri_ftw_plots.csv`. It found 598 polygons in bbox `36.90-37.10, -0.60 to -0.30`; the nearest polygon to the Kaguru point was about 1.08 km away. The retained 7 polygons are 725-1454 m from the seed points, have `consent_plot_sharing=false` and `source_dataset=ftw-global-2e-2025`, and must be treated as geometry tests only. `ml/ee_sample.py --input ml/fixtures/nyeri_ftw_plots.csv --output ml/data/nyeri_ftw_evidence.jsonl` sampled those polygons: 7 rows, 2 coffee-present under the FDaP threshold, 0 JRC pixels available. Those rows are published privately as `keya254/mizizi-nyeri-ftw-baseline`.

```bash
python -m ml.ftw_geometries
python -m ml.ee_sample --input ml/fixtures/nyeri_ftw_plots.csv --output ml/data/nyeri_ftw_evidence.jsonl
```

The sampled metrics are mirrored into `src/lib/eo/evidence.ts`, keyed by plot code, so generated packs include `eo_evidence.csv` with provenance and a SHA-256 per row. The cooperative plot editor and exporter trace page show the same rows as advisory signals; they do not change `checkStatus` or readiness. Seeded demo plots use different codes, so the panel shows the pilot registry on the cooperative page and an empty advisory state on a trace until real plot codes are imported. This is plumbing, not a compliance result.

## 12. Polygon entry demo

Cooperative staff can open a plot, switch geometry to polygon, enter WGS84 corner coordinates, preview the boundary and select **Save & run EO analysis**. The browser calls the authenticated `analyzePlotPolygonAction`, which validates the ring, saves the polygon and centroid, writes the analysis summary to `checkSource`/`checkedOn`, logs the action, and returns advisory signals for display. It never changes `checkStatus`: the deforestation check still needs human review before a lot is EU ready.

The action calls `python -m ml.analyze` through `ML_PYTHON`, `PYTHON` or `python3`. `ml/analyze.py` turns the ring into GeoJSON, runs the same Earth Engine layers as `ml/ee_sample.py` and returns coffee probability, post-2020 loss, JRC availability, NDVI, observed date and geometry hash. To use live signals locally, set `ML_PYTHON=/absolute/path/to/venv/bin/python`; the venv needs `ml/requirements.txt` and the app reads `EE_PROJECT`/`EE_CREDENTIALS_JSON` from `.env`. If the bridge is unavailable, the UI receives a deterministic `demo-sample` result that is visibly labelled and must not be used for compliance. Generated evidence is stored with the plot provenance and merged into `eo_evidence.csv`; the human-readable summary goes into the pack GeoJSON manifest. It is advisory and does not unlock a lot by itself.
