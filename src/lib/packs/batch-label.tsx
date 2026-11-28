import { Document, Image as PdfImage, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { BRAND } from "@/lib/brand";
import type { PackData } from "./types";

const C = { ink: "#18201B", ink2: "#4F574F", pri: "#1D4F4A", line: "#E2E0D8", white: "#FFFFFF" };
const MM = 72 / 25.4;
const LABEL_SIZE: [number, number] = [40 * MM, 50 * MM];

const s = StyleSheet.create({
  page: { paddingHorizontal: 4, paddingVertical: 4, fontFamily: "Helvetica", color: C.ink, backgroundColor: C.white },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { fontSize: 6, fontFamily: "Helvetica-Bold", color: C.pri, letterSpacing: 0.5 },
  kind: { fontSize: 5, fontFamily: "Helvetica-Bold", color: C.ink2 },
  code: { textAlign: "center", fontSize: 13, fontFamily: "Helvetica-Bold", letterSpacing: -0.4, marginTop: 3 },
  meta: { textAlign: "center", fontSize: 5.5, color: C.ink2, marginTop: 1 },
  qr: { width: 76, height: 76, alignSelf: "center", marginTop: 2 },
  verify: { textAlign: "center", fontFamily: "Courier", fontSize: 7.5, marginTop: 2 },
  foot: { position: "absolute", bottom: 4, left: 4, right: 4, borderTopWidth: 0.5, borderTopColor: C.line, paddingTop: 2, textAlign: "center", fontSize: 5, color: C.ink2 },
});

const fmtKg = (n: number) => `${n.toLocaleString("en-GB", { maximumFractionDigits: 1 })} kg`;

export function batchQrPng(p: PackData) {
  const url = p.verifyUrl || p.verifyCode;
  return QRCode.toBuffer(url, { errorCorrectionLevel: "M", margin: 0, width: 480, color: { dark: C.ink, light: C.white } });
}

function Labels({ p, qr }: { p: PackData; qr: string }) {
  const lots = p.lots.length ? p.lots : [{ gradedCode: p.code, kgClean: p.totals.kg, coop: { name: p.exporter.name, county: "Kenya" } }];
  return (
    <Document title={`Batch verification labels ${p.code} v${p.version}`} author={p.exporter.name} creator={BRAND.name}>
      {lots.map((lot, i) => (
        <Page key={`${lot.gradedCode}-${i}`} size={LABEL_SIZE} style={s.page}>
          <View style={s.head}>
            <Text style={s.brand}>{BRAND.name.toUpperCase()}</Text>
            <Text style={s.kind}>SCAN TO VERIFY</Text>
          </View>
          <Text style={s.code}>{lot.gradedCode}</Text>
          <Text style={s.meta}>GREEN COFFEE · {fmtKg(lot.kgClean)}</Text>
          <PdfImage src={qr} style={s.qr} />
          <Text style={s.verify}>{p.verifyCode}</Text>
          <Text style={s.foot}>{p.code} v{p.version} · {lot.coop.county}, KE · /verify</Text>
        </Page>
      ))}
    </Document>
  );
}

export async function renderBatchLabelPdf(p: PackData, png: Buffer) {
  return renderToBuffer(<Labels p={p} qr={`data:image/png;base64,${png.toString("base64")}`} />);
}
