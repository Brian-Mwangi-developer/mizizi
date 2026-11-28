import type { EoAnalysis } from "./analysis";

export type EoEvidence = {
  plotCode: string;
  sourceDataset: string;
  sourceId: string | null;
  observedAt: string;
  coffeeProb2020: number;
  coffeeProb2024: number;
  coffeePresence2024: boolean;
  deforestationAfter2020: boolean;
  gfc2020Available: boolean;
  lossYear: number | null;
  geometrySha256: string;
  distanceM: number | null;
};

export const EO_EVIDENCE_NOTE = "Advisory EO signals for review only. They do not clear or reject a plot under the EUDR.";

export const EO_SOURCE_URLS: Record<string, string> = {
  "fdap-coffee-2026a": "https://github.com/google/forest-data-partnership/blob/main/models/model_2026a/README.md",
  "ftw-global-2e-2025": "https://source.coop/ftw/global-data",
};

export const EO_EVIDENCE: EoEvidence[] = [
  { plotCode: "NYE-KAG-001", sourceDataset: "fdap-coffee-2026a", sourceId: null, observedAt: "2026-11-28", coffeeProb2020: 0.01796817220747471, coffeeProb2024: 0.6925417184829712, coffeePresence2024: true, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "4454b6f064d132faff9c4ea70b97517285a52ae54483f45027930ac83048627d", distanceM: null },
  { plotCode: "NYE-KAG-002", sourceDataset: "fdap-coffee-2026a", sourceId: null, observedAt: "2026-11-28", coffeeProb2020: 0.3081369400024414, coffeeProb2024: 0.005772070027887821, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "327714cec6170aa61b5a9eda2bc43bed8e116ef726cac4100f89d1e38c839c8b", distanceM: null },
  { plotCode: "NYE-KAG-003", sourceDataset: "fdap-coffee-2026a", sourceId: null, observedAt: "2026-11-28", coffeeProb2020: 0.006603129208087921, coffeeProb2024: 0.3923177123069763, coffeePresence2024: true, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "54ea457187175ebc48ebd1c55f33de02740e912075139d91a797cbf7b1566d5e", distanceM: null },
  { plotCode: "NYE-GIK-001", sourceDataset: "fdap-coffee-2026a", sourceId: null, observedAt: "2026-11-28", coffeeProb2020: 0.00025263623683713377, coffeeProb2024: 0.0016946145333349705, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "237a8b89b1af75f901d573c9190e98add0e55b75c5a5912d5ba1f4bac016393d", distanceM: null },
  { plotCode: "NYE-GIK-002", sourceDataset: "fdap-coffee-2026a", sourceId: null, observedAt: "2026-11-28", coffeeProb2020: 9.279620280722156e-05, coffeeProb2024: 0.10649944096803665, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "92be88348462ef8a2e76b0d744669e628c0c3f7fe418ef956b73befeab07373e", distanceM: null },
  { plotCode: "NYE-GIK-003", sourceDataset: "fdap-coffee-2026a", sourceId: null, observedAt: "2026-11-28", coffeeProb2020: 0.005990908946841955, coffeeProb2024: 0.006525259464979172, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: 19, geometrySha256: "80771f10504d9865af9f36d9b48a22b3379a896d4210f8b53e29bfda2a9658f0", distanceM: null },
  { plotCode: "NYE-ICH-001", sourceDataset: "fdap-coffee-2026a", sourceId: null, observedAt: "2026-11-28", coffeeProb2020: 5.773423981736414e-05, coffeeProb2024: 0.03972597420215607, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "e6f056c2d0d659f3d1d5819bd4d4fecb01a23c7447f1850b58806a801df4515b", distanceM: null },
  { plotCode: "NYE-ICH-002", sourceDataset: "fdap-coffee-2026a", sourceId: null, observedAt: "2026-11-28", coffeeProb2020: 0.0004815548309125006, coffeeProb2024: 0.30764710903167725, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "74387e7eb0a26e0e3cbba31f36c921b0110bacdfe5b268885a9da4d35c716431", distanceM: null },
  { plotCode: "NYE-ICH-003", sourceDataset: "fdap-coffee-2026a", sourceId: null, observedAt: "2026-11-28", coffeeProb2020: 5.321155913406983e-05, coffeeProb2024: 8.753896690905094e-05, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "901c6462dce18d40041911cc246284755866c191e93c4fe45ac56b92168e6a7a", distanceM: null },
  { plotCode: "NYE-OTH-001", sourceDataset: "fdap-coffee-2026a", sourceId: null, observedAt: "2026-11-28", coffeeProb2020: 4.3412845116108656e-05, coffeeProb2024: 0.020270254462957382, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "21e5e692f5f750018159a9dd41bc6e12a19e8545e8499bb02e28015d2d5ea3e9", distanceM: null },
  { plotCode: "NYE-OTH-002", sourceDataset: "fdap-coffee-2026a", sourceId: null, observedAt: "2026-11-28", coffeeProb2020: 0.010082365944981575, coffeeProb2024: 0.006753907538950443, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "45e9c4c1db17c0dc55192e4f9fe57b844fea5077a72fbbd6ca81c7fc94da1ed9", distanceM: null },
  { plotCode: "NYE-OTH-003", sourceDataset: "fdap-coffee-2026a", sourceId: null, observedAt: "2026-11-28", coffeeProb2020: 3.3336102660541655e-06, coffeeProb2024: 0.7699897289276123, coffeePresence2024: true, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "f119b507a401cfaac5542aa63a0533f23e98f4958923c0693b7a58d99d907a10", distanceM: null },
  { plotCode: "FTW-NYE-KAG-001", sourceDataset: "ftw-global-2e-2025", sourceId: "37MBV_0_0-15898", observedAt: "2026-11-28", coffeeProb2020: 9.352875349577516e-05, coffeeProb2024: 0.0014773932052776217, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "9f886906fd70c5e7e590acac04b3c3e699687aab9fb190ece359fa464a6bf9c8", distanceM: 1079 },
  { plotCode: "FTW-NYE-KAG-002", sourceDataset: "ftw-global-2e-2025", sourceId: "37MBV_0_0-15875", observedAt: "2026-11-28", coffeeProb2020: 5.11917460244149e-05, coffeeProb2024: 0.7124492526054382, coffeePresence2024: true, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "b6a538f9f2d2d941d13de78cde7206d51eee89d5c7b6bf854c60c4db67ec223b", distanceM: 989 },
  { plotCode: "FTW-NYE-KAG-003", sourceDataset: "ftw-global-2e-2025", sourceId: "37MBV_0_0-15899", observedAt: "2026-11-28", coffeeProb2020: 0.005302745383232832, coffeeProb2024: 0.007236677687615156, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "6fad28efc3d94afdf45ccec5482d4f48e73cef0a00647c43dccd29595046bf86", distanceM: 1069 },
  { plotCode: "FTW-NYE-GIK-001", sourceDataset: "ftw-global-2e-2025", sourceId: "37MBV_0_0-15863", observedAt: "2026-11-28", coffeeProb2020: 2.911048795795068e-05, coffeeProb2024: 3.625812610152934e-07, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "8d2c439951a8fb0879f8846ceaeaf400c3a31787dfada42835a6726cb4380794", distanceM: 1454 },
  { plotCode: "FTW-NYE-GIK-002", sourceDataset: "ftw-global-2e-2025", sourceId: "37MBV_0_0-15838", observedAt: "2026-11-28", coffeeProb2020: 6.705358100589365e-05, coffeeProb2024: 0.030394988134503365, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "f1b910d57ec8847528588a26fd70dc7b78e3dcc06bb409ce2604dd0274c4a1c4", distanceM: 725 },
  { plotCode: "FTW-NYE-GIK-003", sourceDataset: "ftw-global-2e-2025", sourceId: "37MBV_0_0-15875", observedAt: "2026-11-28", coffeeProb2020: 5.11917460244149e-05, coffeeProb2024: 0.7124492526054382, coffeePresence2024: true, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "d904b6c5c349dab5b1666c223f41a9fe90d64cb9425c7462d22175857a604a16", distanceM: 1456 },
  { plotCode: "FTW-NYE-ICH-003", sourceDataset: "ftw-global-2e-2025", sourceId: "37MBV_0_0-15899", observedAt: "2026-11-28", coffeeProb2020: 0.005302745383232832, coffeeProb2024: 0.007236677687615156, coffeePresence2024: false, deforestationAfter2020: false, gfc2020Available: false, lossYear: null, geometrySha256: "75571640dd23541056b69f7911db22fee13fe71dea353b2023cc26d65cd22587", distanceM: 700 },
];

const byPlotCode = new Map(EO_EVIDENCE.map((e) => [e.plotCode, e]));

export const eoEvidenceForPlot = (plotCode: string) => byPlotCode.get(plotCode) ?? null;

export function eoEvidenceForPlots(plotCodes: string[]) {
  return plotCodes.map((code) => byPlotCode.get(code)).filter((e): e is EoEvidence => !!e);
}

export function eoEvidenceFromAnalysis(analysis: EoAnalysis): EoEvidence {
  return {
    plotCode: analysis.plotCode,
    sourceDataset: analysis.sourceDataset,
    sourceId: analysis.mode === "earth-engine" ? "earth-engine" : "demo-sample",
    observedAt: analysis.observedAt,
    coffeeProb2020: analysis.coffeeProb2020 ?? 0,
    coffeeProb2024: analysis.coffeeProb2024 ?? 0,
    coffeePresence2024: analysis.coffeePresence2024,
    deforestationAfter2020: analysis.deforestationAfter2020,
    gfc2020Available: analysis.gfc2020Available,
    lossYear: analysis.lossYear,
    geometrySha256: analysis.geometrySha256,
    distanceM: analysis.distanceM,
  };
}

export const eoSourceUrl = (sourceDataset: string) => EO_SOURCE_URLS[sourceDataset] ?? "";
