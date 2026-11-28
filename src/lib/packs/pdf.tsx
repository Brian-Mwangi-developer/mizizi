/* eslint-disable jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt prop */
/* PDF documents for an evidence pack, rendered on the server with @react-pdf/renderer.
   Built-in Helvetica only supports Latin-1, so copy here avoids arrows and other symbols. */
import { Circle, Document, Image, Line, Page, Polygon, Rect, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { BRAND } from "@/lib/brand";
import { EO_EVIDENCE_NOTE } from "@/lib/eo/evidence";
import type { PackData, PackPlot } from "./types";

const C = { ink: "#18201B", ink2: "#4F574F", ink3: "#858A80", line: "#E2E0D8", paper: "#F6F5F0", pri: "#1D4F4A", deep: "#0F2E2B", soft: "#E2EEEC", ok: "#1E6B4F", warn: "#9A5B0C", warnSoft: "#FBEFD9" };

const s = StyleSheet.create({
  page: { fontFamily: "Helvetica", fontSize: 9, color: C.ink, paddingTop: 64, paddingBottom: 64, paddingHorizontal: 40 },
  head: { position: "absolute", top: 0, left: 0, right: 0, height: 40, backgroundColor: C.deep, flexDirection: "row", alignItems: "center", paddingHorizontal: 40 },
  headMark: { width: 16, height: 16, backgroundColor: "#FFFFFF", borderRadius: 4, alignItems: "center", justifyContent: "center", marginRight: 8 },
  headTitle: { color: "#FFFFFF", fontSize: 9, fontFamily: "Helvetica-Bold", flexGrow: 1 },
  headRef: { color: "#BFD3CF", fontSize: 8, fontFamily: "Courier" },
  foot: { position: "absolute", bottom: 16, left: 40, right: 40, flexDirection: "row", alignItems: "center", borderTopWidth: 0.5, borderTopColor: C.line, paddingTop: 6 },
  footText: { fontSize: 6.5, color: C.ink3, flex: 1, marginLeft: 8, marginRight: 8 },
  eyebrow: { fontSize: 7, color: C.pri, fontFamily: "Helvetica-Bold", letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 3 },
  h1: { fontSize: 18, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  h2: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 14, marginBottom: 6 },
  small: { fontSize: 7.5, color: C.ink2, lineHeight: 1.4 },
  kvRow: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: C.line, paddingVertical: 4 },
  kvK: { width: 150, color: C.ink2 },
  kvV: { flex: 1, fontFamily: "Helvetica-Bold" },
  table: { borderWidth: 0.5, borderColor: C.line, borderRadius: 3 },
  th: { flexDirection: "row", backgroundColor: C.paper, paddingVertical: 4, paddingHorizontal: 6 },
  thText: { fontSize: 6.5, fontFamily: "Helvetica-Bold", color: C.ink2, textTransform: "uppercase" },
  tr: { flexDirection: "row", paddingVertical: 4, paddingHorizontal: 6, borderTopWidth: 0.5, borderTopColor: C.line },
  td: { fontSize: 8 },
  mono: { fontFamily: "Courier", fontSize: 7.5 },
  stat: { flexGrow: 1, backgroundColor: C.paper, borderRadius: 4, padding: 8, marginRight: 6 },
  statK: { fontSize: 7, color: C.ink2 },
  statV: { fontSize: 15, fontFamily: "Helvetica-Bold", marginTop: 2 },
  ok: { color: C.ok, fontFamily: "Helvetica-Bold" },
  warn: { color: C.warn, fontFamily: "Helvetica-Bold" },
  note: { backgroundColor: C.warnSoft, borderRadius: 4, padding: 8, marginTop: 10 },
});

const kg = (n: number) => `${n.toLocaleString("en-GB", { maximumFractionDigits: 1 })} kg`;
/** "22 Nov 2026, 09:15 EAT". Kenya has no daylight saving, so UTC+3 is exact. */
export const eat = (d: Date) => {
  const t = new Date(d.getTime() + 3 * 3600_000);
  return `${t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}, ${t.toISOString().slice(11, 16)} EAT`;
};
const day = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function KV({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <View style={s.kvRow}>
      <Text style={s.kvK}>{k}</Text>
      <Text style={mono ? [s.kvV, s.mono] : s.kvV}>{v}</Text>
    </View>
  );
}

type Col = { t: string; w?: number; mono?: boolean };
function Table({ cols, rows }: { cols: Col[]; rows: (string | { text: string; tone: "ok" | "warn" })[][] }) {
  const cell = (c: Col) => (c.w ? { width: c.w } : { flexGrow: 1, flexShrink: 1, flexBasis: 0 });
  return (
    <View style={s.table}>
      <View style={s.th}>
        {cols.map((c) => (
          <Text key={c.t} style={[s.thText, cell(c)]}>
            {c.t}
          </Text>
        ))}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={s.tr} wrap={false}>
          {r.map((v, j) =>
            typeof v === "string" ? (
              <Text key={j} style={[s.td, cell(cols[j]), cols[j].mono ? s.mono : {}]}>
                {v}
              </Text>
            ) : (
              <Text key={j} style={[s.td, cell(cols[j]), s[v.tone]]}>
                {v.tone === "ok" ? "Pass: " : "Check: "}
                {v.text}
              </Text>
            ),
          )}
        </View>
      ))}
    </View>
  );
}

function Chrome({ p, qr, title }: { p: PackData; qr: string; page?: number; of?: number; title: string }) {
  return (
    <>
      <View style={s.head} fixed>
        <View style={s.headMark}>
          <Text style={{ color: C.pri, fontFamily: "Helvetica-Bold", fontSize: 10 }}>m</Text>
        </View>
        <Text style={s.headTitle}>
          {title} · {p.code} v{p.version}
        </Text>
        <Text style={s.headRef}>Shipment {p.shipmentRef}</Text>
      </View>
      <View style={s.foot} fixed>
        <Image src={qr} style={{ width: 34, height: 34 }} />
        <Text style={s.footText}>
          Scan, or open {p.verifyUrl}, to check this document is authentic and current. Code {p.verifyCode}. Generated {eat(p.generatedAt)} by {BRAND.name}. Signed: {p.signedByName}, {p.exporter.name}.
        </Text>
        <Text style={{ width: 62, textAlign: "right", fontSize: 7, fontFamily: "Helvetica-Bold", color: C.ink2 }} render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
      </View>
    </>
  );
}

/** A plain map of plot geometry: points and polygons drawn in their real positions. */
function PlotMap({ plots, w, h }: { plots: PackPlot[]; w: number; h: number }) {
  const pts = plots.flatMap((p) => (p.geometryType === "polygon" && p.polygon ? p.polygon : p.lat != null && p.lon != null ? [[p.lon, p.lat] as [number, number]] : []));
  if (!pts.length) return null;
  const lons = pts.map((p) => p[0]);
  const lats = pts.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
  const pad = 14;
  const sx = (w - pad * 2) / Math.max(maxX - minX, 1e-6);
  const sy = (h - pad * 2) / Math.max(maxY - minY, 1e-6);
  const k = Math.min(sx, sy);
  const X = (lon: number) => pad + (lon - minX) * k + ((w - pad * 2) - (maxX - minX) * k) / 2;
  const Y = (lat: number) => h - pad - (lat - minY) * k - ((h - pad * 2) - (maxY - minY) * k) / 2;
  return (
    <Svg width={w} height={h}>
      <Rect x={0} y={0} width={w} height={h} fill="#E8EFEA" />
      {[0.2, 0.4, 0.6, 0.8].map((f) => (
        <Line key={f} x1={0} y1={h * f} x2={w} y2={h * f} stroke="#D3DED6" strokeWidth={0.5} />
      ))}
      {plots.map((p) =>
        p.geometryType === "polygon" && p.polygon ? (
          <Polygon key={p.code} points={p.polygon.map(([lo, la]) => `${X(lo)},${Y(la)}`).join(" ")} fill={C.pri} fillOpacity={0.25} stroke={C.pri} strokeWidth={1} />
        ) : p.lat != null && p.lon != null ? (
          <Circle key={p.code} cx={X(p.lon)} cy={Y(p.lat)} r={2.2} fill={C.pri} />
        ) : null,
      )}
    </Svg>
  );
}

export async function qrDataUrl(url: string) {
  return QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 1, width: 320, color: { dark: C.ink, light: "#FFFFFF" } });
}

function EvidenceSummary({ p, qr }: { p: PackData; qr: string }) {
  const of = 5;
  const lotsLine = p.lots.map((l) => `${l.gradedCode}${l.kgClean < l.gradedKg ? " (part)" : ""} ${kg(l.kgClean)}`).join(" · ");
  const allClear = p.totals.clear === p.totals.plots;
  return (
    <Document title={`EUDR evidence ${p.code} v${p.version}`} author={p.exporter.name} creator={BRAND.name}>
      {/* 1. Summary */}
      <Page size="A4" style={s.page}>
        <Chrome p={p} qr={qr} page={1} of={of} title="EUDR Due Diligence Evidence" />
        <View style={{ flexDirection: "row" }}>
          <View style={{ flex: 1, paddingRight: 14 }}>
            <Text style={s.eyebrow}>Information for the operator&apos;s Due Diligence Statement</Text>
            <Text style={s.h1}>Green coffee from {p.lots[0]?.coop.county ?? "Kenya"} County, Kenya</Text>
            <Text style={s.small}>
              Prepared by the trader ({p.exporter.name}) for the EU operator. The operator remains responsible for its own risk assessment and for filing the DDS in TRACES.
            </Text>
          </View>
          <View style={{ width: 110, borderWidth: 1, borderColor: C.pri, borderRadius: 6, padding: 6, alignItems: "center" }}>
            <Image src={qr} style={{ width: 92, height: 92 }} />
            <Text style={{ fontSize: 7.5, fontFamily: "Helvetica-Bold", color: C.pri, marginTop: 3 }}>Scan to verify</Text>
            <Text style={[s.mono, { fontSize: 6.5, color: C.ink2 }]}>{p.verifyCode}</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", marginTop: 12 }}>
          {[
            ["Net mass", kg(p.totals.kg)],
            ["Lots", String(p.lots.length)],
            ["Plots", String(p.totals.plots)],
            ["Farmers", String(p.totals.farmers)],
          ].map(([k, v]) => (
            <View key={k} style={s.stat}>
              <Text style={s.statK}>{k}</Text>
              <Text style={s.statV}>{v}</Text>
            </View>
          ))}
        </View>
        <Text style={s.h2}>1. Shipment and product</Text>
        <KV k="EU operator (placing on market)" v={`${p.operator.name}, ${p.operator.country}`} />
        <KV k="Trader / exporter" v={`${p.exporter.name}${p.exporter.licenceNo ? ` · ${p.exporter.licenceType ?? "Licence"} ${p.exporter.licenceNo}` : ""}`} />
        <KV k="Product description" v="Coffee, not roasted, not decaffeinated (Arabica, washed)" />
        <KV k="HS code" v="0901 11" mono />
        <KV k="Net mass" v={`${kg(p.totals.kg)} (${Math.round(p.totals.kg / 60)} bags of 60 kg)`} />
        <KV k="Lots" v={lotsLine} />
        <KV k="Country of production" v="Kenya (KE)" />
        <KV k="Production period" v={`${day(p.totals.productionFrom)} to ${day(p.totals.productionTo)} (cherry delivered to factory)`} />
        {p.container ? <KV k="Container / route" v={`${p.container}${p.route ? ` · ${p.route}` : ""}`} mono /> : null}
        <Text style={s.h2}>2. Result of checks</Text>
        <Table
          cols={[{ t: "Requirement", w: 170 }, { t: "Evidence in this pack" }, { t: "Result", w: 90 }]}
          rows={[
            ["Geolocation of all plots", `plots.geojson · ${p.totals.points} points (up to 4 ha), ${p.totals.polygons} polygons (over 4 ha), WGS84`, { text: `${p.totals.plots} / ${p.totals.plots}`, tone: "ok" }],
            ["Deforestation-free after 31 Dec 2020", "Per-plot check with source and date · section 4", { text: `${p.totals.clear} / ${p.totals.plots}`, tone: allClear ? "ok" : "warn" }],
            ["Produced legally (Kenya)", "Licences and registers · section 5", { text: "On file", tone: "ok" }],
            ["Supply chain traceable", "Lineage and mass balance · section 3", { text: p.lots.every((l) => l.checks.cherryParchment.ok && l.checks.parchmentClean.ok && l.checks.sales.ok) ? "Reconciled" : "See section 3", tone: p.lots.every((l) => l.checks.cherryParchment.ok) ? "ok" : "warn" }],
            ["Consent to share plot data", "Recorded by the cooperative per farmer", { text: `${p.totals.consented} / ${p.totals.plots}`, tone: p.totals.consented === p.totals.plots ? "ok" : "warn" }],
          ]}
        />
        <View style={s.note}>
          <Text style={[s.small, { color: C.warn }]}>Regulatory dates, the country benchmark and DDS fields must be checked against official EU sources at the time of filing. Kenya was listed as low risk when this pack was generated; low risk still requires geolocation.</Text>
        </View>
      </Page>

      {/* 2. Lineage */}
      <Page size="A4" style={s.page}>
        <Chrome p={p} qr={qr} page={2} of={of} title="EUDR Due Diligence Evidence" />
        <Text style={s.h2}>3. Supply chain and lot lineage</Text>
        <Text style={s.small}>Each step is a recorded event with kilograms. Pools (many deliveries into one parchment lot) and splits (one parchment lot into graded lots, one graded lot across buyers) are kept as a graph, so every kilogram in this shipment resolves to plots. Shares are pro-rata by delivered cherry.</Text>
        {p.lots.map((l) => (
          <View key={l.saleCode} wrap={false} style={{ marginTop: 10 }}>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 9.5, marginBottom: 4 }}>
              {l.gradedCode} · {kg(l.kgClean)}
              {l.kgClean < l.gradedKg ? ` of ${kg(l.gradedKg)} (part lot)` : " (whole lot)"} · {l.coop.name}
            </Text>
            <Table
              cols={[{ t: "Step", w: 120 }, { t: "Record" }, { t: "Kg", w: 80 }, { t: "Date", w: 110 }]}
              rows={[
                ["Plots", `${l.plots} plots, ${l.farmers} farmers`, "", `${day(l.productionFrom)} to ${day(l.productionTo)}`],
                ["Deliveries", `${l.deliveries} deliveries at ${l.factoryName}`, kg(l.cherryKg), "cherry"],
                ["Parchment lot", l.parchmentCode, kg(l.parchmentKg), "pooled"],
                ["Outturn", `${l.millName} · statement ${l.outturnNo}`, kg(l.outturnCleanKg), day(l.milledOn)],
                ["Graded lot", `${l.gradedCode} (grade ${l.grade})`, kg(l.gradedKg), ""],
                ["Sale", `${l.saleCode} · ${l.channel === "nce" ? "Nairobi Coffee Exchange" : "Direct sale"} · USD ${l.priceUsdPerKg.toFixed(2)}/kg`, kg(l.kgClean), day(l.soldOn)],
              ]}
            />
            <View style={{ marginTop: 4 }}>
              <Table
                cols={[{ t: "Mass balance check", w: 160 }, { t: "Detail" }, { t: "Result", w: 120 }]}
                rows={[
                  ["Cherry to parchment", l.checks.cherryParchment.detail, { text: l.checks.cherryParchment.label, tone: l.checks.cherryParchment.ok ? "ok" : "warn" }],
                  ["Parchment to clean", l.checks.parchmentClean.detail, { text: l.checks.parchmentClean.label, tone: l.checks.parchmentClean.ok ? "ok" : "warn" }],
                  ["Graded lot sales", l.checks.sales.detail, { text: l.checks.sales.label, tone: l.checks.sales.ok ? "ok" : "warn" }],
                ]}
              />
            </View>
          </View>
        ))}
      </Page>

      {/* 3. Geolocation */}
      <Page size="A4" style={s.page}>
        <Chrome p={p} qr={qr} page={3} of={of} title="EUDR Due Diligence Evidence" />
        <Text style={s.h2}>4. Plot geolocation and deforestation checks</Text>
        <Text style={[s.small, { marginBottom: 8 }]}>Coordinates are of the coffee plot, not the homestead or collection centre. Full geometry is in plots.geojson. Points for plots up to 4 ha; polygons above.</Text>
        <PlotMap plots={p.plots} w={515} h={170} />
        <View style={{ marginTop: 8 }}>
          <Table
            cols={[{ t: "Plot", w: 82, mono: true }, { t: "Type", w: 48 }, { t: "Area", w: 44 }, { t: "Lat, lon (WGS84)", w: 128, mono: true }, { t: "Kg", w: 40 }, { t: "Post-2020 check" }, { t: "Checked", w: 62 }]}
            rows={p.plots.slice(0, 16).map((pl) => [
              pl.code,
              pl.geometryType === "polygon" ? "Polygon" : "Point",
              `${pl.areaHa} ha`,
              pl.geometryType === "polygon" ? `${(pl.polygon?.length ?? 1) - 1} vertices` : `${pl.lat?.toFixed(5)}, ${pl.lon?.toFixed(5)}`,
              pl.kgClean.toFixed(1),
              { text: pl.checkStatus === "clear" ? "No loss" : pl.checkStatus, tone: pl.checkStatus === "clear" ? "ok" : "warn" },
              pl.checkedOn ? day(pl.checkedOn) : "",
            ])}
          />
          {p.plots.length > 16 ? <Text style={[s.small, { marginTop: 4 }]}>and {p.plots.length - 16} more plots in plots.geojson.</Text> : null}
        </View>
        <View style={{ marginTop: 8, backgroundColor: C.paper, borderRadius: 4, padding: 8 }}>
          <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 8, marginBottom: 2 }}>Method</Text>
          <Text style={s.small}>Each plot is compared with forest cover at 31 December 2020 using the EU Forest Observatory map as one input. The result, the dataset and the check date are stored per plot.</Text>
        </View>
        {p.eoEvidence.length ? (
          <View style={{ marginTop: 8 }}>
            <Text style={s.h2}>EO model signals</Text>
            <Text style={[s.small, { marginBottom: 4 }]}>{EO_EVIDENCE_NOTE} Full rows and fingerprints are in eo_evidence.csv.</Text>
            <Table
              cols={[{ t: "Plot", w: 118, mono: true }, { t: "Coffee 2024", w: 72 }, { t: "Coffee present", w: 82 }, { t: "Forest loss after 2020" }, { t: "JRC 2020", w: 66 }]}
              rows={p.eoEvidence.slice(0, 6).map((e) => [e.plotCode, e.coffeeProb2024.toFixed(3), e.coffeePresence2024 ? "Yes" : "No", e.deforestationAfter2020 ? "Detected" : "Not detected", e.gfc2020Available ? "Read" : "No pixel"])}
            />
            {p.eoEvidence.length > 6 ? <Text style={[s.small, { marginTop: 4 }]}>and {p.eoEvidence.length - 6} more rows in eo_evidence.csv.</Text> : null}
          </View>
        ) : null}
      </Page>

      {/* 4. Legality */}
      <Page size="A4" style={s.page}>
        <Chrome p={p} qr={qr} page={4} of={of} title="EUDR Due Diligence Evidence" />
        <Text style={s.h2}>5. Legal production under Kenyan law</Text>
        <Text style={[s.small, { marginBottom: 6 }]}>Records that support that the coffee was produced and traded under the laws of Kenya, including the Coffee Act, 2026.</Text>
        <Table
          cols={[{ t: "Document", w: 190 }, { t: "Holder" }, { t: "Reference", w: 110, mono: true }]}
          rows={[
            ...[...new Map(p.lots.map((l) => [l.coop.name, l])).values()].map((l) => [`${l.coop.licenceType ?? "Grower licence"}`, l.coop.name, l.coop.licenceNo ?? "on file"]),
            ["Coffee dealer licence", p.exporter.name, p.exporter.licenceNo ?? "on file"],
            ...p.lots.map((l) => ["Outturn statement", l.millName, l.outturnNo]),
            ...p.lots.map((l) => [l.channel === "nce" ? "NCE sale record" : "Direct sale contract", l.saleCode, l.soldOn]),
            ["County grower register", `${p.lots[0]?.coop.county ?? ""} County`, "referenced"],
          ]}
        />
        <Text style={s.h2}>6. Farmers and consent</Text>
        <KV k="Farmers contributing" v={`${p.totals.farmers} (pro-rata by delivered cherry)`} />
        <KV k="Plot-sharing consent recorded" v={`${p.totals.consented} of ${p.totals.plots} plots · held by the cooperative`} />
        <KV k="Personal data in this pack" v="None. Plot codes, geometry and kilograms only." />
        <Text style={s.h2}>7. Risk information for the operator</Text>
        <View style={{ borderWidth: 0.5, borderColor: C.line, borderRadius: 4, padding: 8 }}>
          <Text style={s.small}>Country of production: Kenya, listed as low risk when generated (verify the current list).</Text>
          <Text style={s.small}>{allClear ? "No deforestation was detected after 31 December 2020 on any contributing plot." : `${p.totals.plots - p.totals.clear} plots do not have a clear check; see section 4.`}</Text>
          <Text style={s.small}>Mass balance is recorded at every pool and split; see section 3 and mass_balance.csv.</Text>
          <Text style={[s.small, { color: C.ink3 }]}>This is input to the operator&apos;s own assessment, not a risk conclusion by {BRAND.name} or the trader.</Text>
        </View>
      </Page>

      {/* 5. DDS mapping and declaration */}
      <Page size="A4" style={s.page}>
        <Chrome p={p} qr={qr} page={5} of={of} title="EUDR Due Diligence Evidence" />
        <Text style={s.h2}>8. How this pack maps to the DDS in TRACES</Text>
        <Text style={[s.small, { marginBottom: 6 }]}>Field names follow the TRACES DDS form as we understand it. Verify against the current TRACES guidance.</Text>
        <Table
          cols={[{ t: "DDS field", w: 170 }, { t: "Value" }, { t: "From", w: 100, mono: true }]}
          rows={[
            ["Activity type", "Import (operator)", "operator"],
            ["HS code", "0901 11", "summary"],
            ["Description of goods", "Green Arabica coffee, washed, Kenya", "summary"],
            ["Net mass (kg)", p.totals.kg.toLocaleString("en-GB"), "summary"],
            ["Country of production", "KE", "summary"],
            ["Geolocation", "Upload the file", "plots.geojson"],
            ["Producers and suppliers", "As listed", "suppliers.csv"],
            ["Referenced DDS (upstream)", "None. First placing on the EU market.", ""],
          ]}
        />
        <Text style={s.h2}>9. Declaration</Text>
        <View style={{ borderWidth: 0.5, borderColor: C.line, borderRadius: 4, padding: 10, flexDirection: "row" }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={s.small}>
              {p.exporter.name} confirms that, to the best of its knowledge, the information in this pack is accurate and comes from records kept in {BRAND.name} by the cooperatives named above. Corrections are issued as new versions; earlier versions stay verifiable and are marked superseded.
            </Text>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 11, marginTop: 10 }}>{p.signedByName}</Text>
            <Text style={s.small}>
              {p.exporter.name} · signed with a one-time code on {eat(p.generatedAt)}
            </Text>
          </View>
          <View style={{ alignItems: "center", width: 96 }}>
            <Image src={qr} style={{ width: 80, height: 80 }} />
            <Text style={[s.mono, { fontSize: 6 }]}>{p.verifyCode}</Text>
          </View>
        </View>
        <Text style={[s.small, { marginTop: 8 }]}>File fingerprints (SHA-256) for every file in this pack are in manifest.json. The verification page recomputes them from the copy you hold.</Text>
      </Page>
    </Document>
  );
}

function Certificate({ p, qr }: { p: PackData; qr: string }) {
  return (
    <Document title={`Certificate ${p.certificateNo}`} author={p.exporter.name} creator={BRAND.name}>
      <Page size="A4" style={{ padding: 22, fontFamily: "Helvetica", fontSize: 9, color: C.ink }}>
        <View style={{ flexGrow: 1, borderWidth: 2, borderColor: C.pri, padding: 5 }}>
          <View style={{ flexGrow: 1, borderWidth: 0.6, borderColor: C.pri, paddingHorizontal: 30, paddingVertical: 26 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={[s.headMark, { backgroundColor: C.pri, width: 22, height: 22 }]}>
                <Text style={{ color: "#FFFFFF", fontFamily: "Helvetica-Bold", fontSize: 13 }}>m</Text>
              </View>
              <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 14, flexGrow: 1 }}>{BRAND.name}</Text>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ fontSize: 7, color: C.ink3 }}>Certificate no.</Text>
                <Text style={[s.mono, { fontSize: 10 }]}>{p.certificateNo}</Text>
              </View>
            </View>
            <View style={{ alignItems: "center", marginTop: 18 }}>
              <Text style={s.eyebrow}>Kenya to European Union · EUDR</Text>
              <Text style={{ fontSize: 22, fontFamily: "Helvetica-Bold", textAlign: "center" }}>Certificate of Plot-Level Traceability</Text>
              <Text style={[s.small, { marginTop: 4 }]}>
                Green coffee · Shipment {p.shipmentRef}
                {p.container ? ` · Container ${p.container}` : ""}
              </Text>
            </View>
            <View style={{ flexDirection: "row", marginTop: 18, alignItems: "center" }}>
              <View style={{ flex: 1, paddingRight: 16 }}>
                <KV k="Exporter (issuer)" v={p.exporter.name} />
                <KV k="EU operator" v={`${p.operator.name}, ${p.operator.country}`} />
                <KV k="Product · HS code" v="Green Arabica, washed · 0901 11" />
                <KV k="Net mass" v={kg(p.totals.kg)} />
                <KV k="Origin" v={`${p.lots[0]?.coop.county ?? ""} County, Kenya (KE)`} />
                <KV k="Production period" v={`${day(p.totals.productionFrom)} to ${day(p.totals.productionTo)}`} />
                <KV k="Lots" v={p.lots.map((l) => `${l.gradedCode} (${kg(l.kgClean)})`).join(" · ")} />
              </View>
              <View style={{ width: 150, borderWidth: 1.2, borderColor: C.pri, borderRadius: 8, padding: 8, alignItems: "center" }}>
                <Image src={qr} style={{ width: 128, height: 128 }} />
                <Text style={{ fontSize: 9, fontFamily: "Helvetica-Bold", color: C.pri, marginTop: 4 }}>Scan to verify</Text>
                <Text style={[s.mono, { fontSize: 7 }]}>Code {p.verifyCode}</Text>
              </View>
            </View>
            <View style={{ flexDirection: "row", marginTop: 16 }}>
              {[
                [String(p.totals.plots), "plots geolocated"],
                [`${p.totals.clear} / ${p.totals.plots}`, "clear after 31 Dec 2020"],
                [p.lots.every((l) => l.checks.cherryParchment.ok && l.checks.sales.ok) ? "Reconciled" : "See pack", "mass balance"],
                [`${p.totals.consented} / ${p.totals.plots}`, "plots with consent"],
              ].map(([a, b]) => (
                <View key={b} style={{ flexGrow: 1, backgroundColor: C.soft, borderRadius: 4, padding: 8, marginRight: 6, alignItems: "center" }}>
                  <Text style={{ fontSize: 13, fontFamily: "Helvetica-Bold", color: C.pri }}>{a}</Text>
                  <Text style={{ fontSize: 7, color: C.ink2 }}>{b}</Text>
                </View>
              ))}
            </View>
            <Text style={[s.small, { marginTop: 14 }]}>
              This certifies that every kilogram in the shipment above has been traced through recorded, reconciled events to the coffee plots it was grown on, and that evidence pack {p.code} version {p.version} (GeoJSON, supplier chain, mass balance, deforestation and legality evidence) has been issued to the EU operator. It supports, but does not replace, the operator&apos;s own due diligence and DDS.
            </Text>
            <Text style={{ fontSize: 7, fontFamily: "Helvetica-Bold", color: C.pri, marginTop: 14, letterSpacing: 0.8 }}>CHAIN OF CUSTODY</Text>
            <Text style={[s.small, { marginTop: 3 }]}>
              {p.totals.plots} plots, then {p.lots.reduce((a, l) => a + l.deliveries, 0)} deliveries, then parchment lots {[...new Set(p.lots.map((l) => l.parchmentCode))].join(", ")}, then outturn and grading, then {p.lots.map((l) => l.saleCode).join(" and ")}, then shipment {p.shipmentRef}.
            </Text>
            <View style={{ flexGrow: 1 }} />
            <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
              <View style={{ flexGrow: 1 }}>
                <Text style={{ fontSize: 13, fontFamily: "Helvetica-Bold" }}>{p.signedByName}</Text>
                <View style={{ width: 200, borderTopWidth: 0.8, borderTopColor: C.ink, marginTop: 3, paddingTop: 3 }}>
                  <Text style={s.small}>{p.exporter.name}</Text>
                  <Text style={[s.small, { color: C.ink3 }]}>Signed {eat(p.generatedAt)}</Text>
                </View>
              </View>
              <View style={{ width: 70, height: 70, borderRadius: 35, borderWidth: 1.5, borderColor: C.pri, alignItems: "center", justifyContent: "center" }}>
                <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: C.pri, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ color: "#FFFFFF", fontSize: 9, fontFamily: "Helvetica-Bold" }}>VERIFIED</Text>
                </View>
              </View>
              <View style={{ flexGrow: 1, alignItems: "flex-end" }}>
                <Text style={{ fontSize: 7, color: C.ink3 }}>Data source</Text>
                <Text style={{ fontSize: 8.5, fontFamily: "Helvetica-Bold" }}>{[...new Set(p.lots.map((l) => l.coop.name))].join(", ")}</Text>
                <Text style={s.small}>records in {BRAND.name}</Text>
              </View>
            </View>
            <View style={{ backgroundColor: C.paper, borderRadius: 4, padding: 7, marginTop: 12 }}>
              <Text style={{ fontSize: 6.5, fontFamily: "Helvetica-Bold", color: C.ink2 }}>SECURITY FEATURES</Text>
              <Text style={{ fontSize: 6.5, color: C.ink2 }}>Unique serial · QR opens the live record, which shows if this version is superseded · SHA-256 fingerprint of every file · signed with a one-time code · micro-text border</Text>
            </View>
            <Text style={{ fontSize: 3.5, color: C.pri, marginTop: 6, fontFamily: "Courier" }}>{`${BRAND.name.toUpperCase()} VERIFIED ${p.certificateNo} `.repeat(9)}</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}

export async function renderEvidencePdf(p: PackData) {
  const qr = await qrDataUrl(p.verifyUrl);
  return renderToBuffer(<EvidenceSummary p={p} qr={qr} />);
}

export async function renderCertificatePdf(p: PackData) {
  const qr = await qrDataUrl(p.verifyUrl);
  return renderToBuffer(<Certificate p={p} qr={qr} />);
}
