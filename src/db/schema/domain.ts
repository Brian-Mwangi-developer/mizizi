import { relations } from "drizzle-orm";
import {
  boolean,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organization, user } from "./auth";

/** Kilograms and money are stored as exact decimals and read back as numbers. */
const kg = (name: string) => numeric(name, { precision: 12, scale: 2, mode: "number" });
const money = (name: string) => numeric(name, { precision: 14, scale: 2, mode: "number" });
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const created = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const org = () =>
  text("org_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });

/* ───────────── Cooperative side ───────────── */

/** A wet mill (coffee factory) run by a cooperative. Conversion ratios are configurable per factory. */
export const factory = pgTable(
  "factory",
  {
  id: id(),
  orgId: org(),
  name: text("name").notNull(),
  /** Short code printed on receipts, e.g. KG → KG-26-000123. Unique per cooperative. */
  code: text("code"),
  /** Expected kg of cherry per kg of parchment, e.g. 5.4. */
  cherryToParchment: doublePrecision("cherry_to_parchment").notNull().default(5.4),
  /** Allowed deviation for the mass balance check, as a fraction (0.01 = ±1%). */
  tolerance: doublePrecision("tolerance").notNull().default(0.01),
  createdAt: created(),
  },
  (t) => [uniqueIndex("factory_code_uidx").on(t.orgId, t.code)],
);

/** A cooperative member. Farmers don't use the app; the cooperative records them. */
export const farmer = pgTable(
  "farmer",
  {
    id: id(),
    orgId: org(),
    factoryId: text("factory_id").notNull().references(() => factory.id),
    memberNo: text("member_no").notNull(),
    name: text("name").notNull(),
    /** M-Pesa number, E.164. Never leaves the cooperative. */
    phone: text("phone").notNull(),
    idLast4: text("id_last4"),
    consentPlotSharing: boolean("consent_plot_sharing").notNull().default(false),
    consentAt: timestamp("consent_at", { withTimezone: true }),
    consentLending: boolean("consent_lending").notNull().default(false),
    createdAt: created(),
  },
  (t) => [uniqueIndex("farmer_member_no_uidx").on(t.orgId, t.memberNo)],
);

/** What an automated deforestation check returned for one plot, kept as evidence for the DDS. */
export type CheckEvidence = {
  provider: "whisp";
  providerVersion: string;
  checkedAt: string;
  /** Whisp's verdict for perennial crops such as coffee: low, high, or more_info_needed. */
  risk: string;
  /** Forest disturbance detected after 31 Dec 2020. */
  disturbanceAfter2020: boolean | null;
  /** Hectares under tree cover in the EU JRC Global Forest Cover 2020 map. */
  forest2020Ha: number | null;
  /** Every indicator Whisp returned, unchanged. */
  raw: Record<string, unknown>;
};

/** A coffee plot: point for ≤ 4 ha, polygon above. Coordinates are WGS84. */
export const plot = pgTable(
  "plot",
  {
    id: id(),
    orgId: org(),
    farmerId: text("farmer_id").notNull().references(() => farmer.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    name: text("name").notNull(),
    areaHa: doublePrecision("area_ha").notNull(),
    geometryType: text("geometry_type", { enum: ["point", "polygon", "none"] }).notNull(),
    lat: doublePrecision("lat"),
    lon: doublePrecision("lon"),
    /** Polygon ring as [lon, lat] pairs, closed. */
    polygon: jsonb("polygon").$type<[number, number][]>(),
    /** Post-2020 deforestation check result. */
    checkStatus: text("check_status", { enum: ["clear", "recheck", "flagged", "unchecked"] }).notNull(),
    checkSource: text("check_source"),
    checkedOn: date("checked_on"),
    /** Machine-readable evidence from an automated check (e.g. Whisp): verdict, indicators and the provider's version. */
    checkEvidence: jsonb("check_evidence").$type<CheckEvidence>(),
    mappedBy: text("mapped_by"),
    createdAt: created(),
  },
  (t) => [uniqueIndex("plot_code_uidx").on(t.orgId, t.code), index("plot_farmer_idx").on(t.farmerId)],
);

/** The atomic traceability event and the basis for payment. Never edited: corrections reference the original. */
export const delivery = pgTable(
  "delivery",
  {
    id: id(),
    orgId: org(),
    factoryId: text("factory_id").notNull().references(() => factory.id),
    farmerId: text("farmer_id").notNull().references(() => farmer.id),
    plotId: text("plot_id").notNull().references(() => plot.id),
    receiptNo: text("receipt_no").notNull(),
    kgCherry: kg("kg_cherry").notNull(),
    quality: text("quality", { enum: ["ripe", "some_green", "over_ripe", "rejected"] }).notNull(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }).notNull(),
    recordedBy: text("recorded_by").references(() => user.id),
    /** Set on a correction entry: the delivery it corrects. kgCherry is then the signed adjustment. */
    correctsId: text("corrects_id"),
    note: text("note"),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("delivery_receipt_uidx").on(t.orgId, t.receiptNo),
    index("delivery_farmer_idx").on(t.farmerId),
    index("delivery_time_idx").on(t.orgId, t.deliveredAt),
  ],
);

/** Parchment lot: deliveries pooled at one factory. */
export const parchmentLot = pgTable(
  "parchment_lot",
  {
    id: id(),
    orgId: org(),
    factoryId: text("factory_id").notNull().references(() => factory.id),
    code: text("code").notNull(),
    status: text("status", { enum: ["collecting", "drying", "at_mill", "milled", "sold"] }).notNull(),
    parchmentKg: kg("parchment_kg"),
    pooledFrom: date("pooled_from"),
    pooledTo: date("pooled_to"),
    sentToMillOn: date("sent_to_mill_on"),
    millName: text("mill_name"),
    createdAt: created(),
  },
  (t) => [uniqueIndex("parchment_code_uidx").on(t.orgId, t.code)],
);

/** Pool edge: a delivery (or part of it) going into a parchment lot. */
export const lotDelivery = pgTable(
  "lot_delivery",
  {
    lotId: text("lot_id").notNull().references(() => parchmentLot.id, { onDelete: "cascade" }),
    deliveryId: text("delivery_id").notNull().references(() => delivery.id),
    kgCherry: kg("kg_cherry").notNull(),
  },
  (t) => [primaryKey({ columns: [t.lotId, t.deliveryId] }), index("lot_delivery_delivery_idx").on(t.deliveryId)],
);

/** The dry miller's outturn statement for one parchment lot. Entered by the cooperative. */
export const outturn = pgTable("outturn", {
  id: id(),
  orgId: org(),
  parchmentLotId: text("parchment_lot_id").notNull().references(() => parchmentLot.id, { onDelete: "cascade" }),
  millName: text("mill_name").notNull(),
  statementNo: text("statement_no").notNull(),
  milledOn: date("milled_on").notNull(),
  recordedBy: text("recorded_by").references(() => user.id),
  createdAt: created(),
});

/** Split edge: a graded lot coming out of an outturn. */
export const gradedLot = pgTable(
  "graded_lot",
  {
    id: id(),
    orgId: org(),
    outturnId: text("outturn_id").notNull().references(() => outturn.id, { onDelete: "cascade" }),
    parchmentLotId: text("parchment_lot_id").notNull().references(() => parchmentLot.id),
    code: text("code").notNull(),
    grade: text("grade").notNull(),
    kgClean: kg("kg_clean").notNull(),
    createdAt: created(),
  },
  (t) => [uniqueIndex("graded_code_uidx").on(t.orgId, t.code)],
);

/** Sale of all or part of a graded lot. The buyer may be an exporter organisation on the platform. */
export const sale = pgTable(
  "sale",
  {
    id: id(),
    orgId: org(),
    gradedLotId: text("graded_lot_id").notNull().references(() => gradedLot.id),
    code: text("code").notNull(),
    channel: text("channel", { enum: ["nce", "direct"] }).notNull(),
    buyerOrgId: text("buyer_org_id").references(() => organization.id),
    buyerName: text("buyer_name").notNull(),
    kgClean: kg("kg_clean").notNull(),
    priceUsdPerKg: money("price_usd_per_kg").notNull(),
    soldOn: date("sold_on").notNull(),
    createdAt: created(),
  },
  (t) => [uniqueIndex("sale_code_uidx").on(t.orgId, t.code), index("sale_buyer_idx").on(t.buyerOrgId)],
);

export const payoutRun = pgTable("payout_run", {
  id: id(),
  orgId: org(),
  code: text("code").notNull(),
  parchmentLotId: text("parchment_lot_id").notNull().references(() => parchmentLot.id),
  status: text("status", { enum: ["awaiting_approval", "approved", "paid"] }).notNull(),
  approvalsNeeded: integer("approvals_needed").notNull().default(3),
  /** Exchange rate used to convert sale value to KES. */
  usdToKes: doublePrecision("usd_to_kes").notNull(),
  millingMarketingPct: doublePrecision("milling_marketing_pct").notNull(),
  levyPct: doublePrecision("levy_pct").notNull(),
  premiumUsdPerKg: doublePrecision("premium_usd_per_kg").notNull(),
  premiumFarmerShare: doublePrecision("premium_farmer_share").notNull(),
  lastSaleOn: date("last_sale_on").notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  createdAt: created(),
});

export const payoutApproval = pgTable(
  "payout_approval",
  {
    runId: text("run_id").notNull().references(() => payoutRun.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id),
    approvedAt: timestamp("approved_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.runId, t.userId] })],
);

export const payoutLine = pgTable(
  "payout_line",
  {
    id: id(),
    runId: text("run_id").notNull().references(() => payoutRun.id, { onDelete: "cascade" }),
    farmerId: text("farmer_id").notNull().references(() => farmer.id),
    kgCherry: kg("kg_cherry").notNull(),
    grossKes: money("gross_kes").notNull(),
    deductionsKes: money("deductions_kes").notNull(),
    advanceKes: money("advance_kes").notNull().default(0),
    premiumKes: money("premium_kes").notNull(),
    netKes: money("net_kes").notNull(),
    mpesaStatus: text("mpesa_status", { enum: ["queued", "sent", "failed", "number_check"] }).notNull(),
    mpesaRef: text("mpesa_ref"),
  },
  (t) => [index("payout_line_run_idx").on(t.runId)],
);

/** Who opened which farmers' plot data. Shown to the cooperative so it can answer any member. */
export const accessLog = pgTable(
  "access_log",
  {
    id: id(),
    coopOrgId: text("coop_org_id").notNull().references(() => organization.id, { onDelete: "cascade" }),
    actorName: text("actor_name").notNull(),
    actorOrgId: text("actor_org_id"),
    action: text("action").notNull(),
    subject: text("subject").notNull(),
    farmerCount: integer("farmer_count").notNull(),
    basis: text("basis", { enum: ["consent", "correction", "own_record"] }).notNull(),
    at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("access_log_coop_idx").on(t.coopOrgId, t.at)],
);

/** Messages that would go out by SMS (Africa's Talking). Locally they're kept here so you can read them. */
/**
 * Every SMS the platform sends. The web app only queues rows here; the separate SMS server
 * (`sms-server/`) picks them up, sends them through Africa's Talking and records the result.
 */
export const smsOutbox = pgTable(
  "sms_outbox",
  {
    id: id(),
    orgId: text("org_id").references(() => organization.id, { onDelete: "cascade" }),
    to: text("to").notNull(),
    body: text("body").notNull(),
    kind: text("kind", { enum: ["receipt", "statement", "payout", "sign_code", "test"] }).notNull(),
    /** queued → sending → sent → delivered, or failed / skipped (demo allowlist, not a phone number). */
    status: text("status", { enum: ["queued", "sending", "sent", "delivered", "failed", "skipped"] }).notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    providerId: text("provider_id"),
    cost: text("cost"),
    error: text("error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    at: created(),
  },
  (t) => [index("sms_outbox_status_idx").on(t.status, t.at), index("sms_outbox_provider_idx").on(t.providerId)],
);

/* ───────────── Exporter side ───────────── */

/** An EUDR evidence pack for one shipment. Versions supersede each other; old versions stay verifiable. */
export const evidencePack = pgTable(
  "evidence_pack",
  {
    id: id(),
    orgId: org(),
    code: text("code").notNull(),
    version: integer("version").notNull().default(1),
    supersedesId: text("supersedes_id"),
    status: text("status", { enum: ["draft", "generated", "superseded"] }).notNull(),
    shipmentRef: text("shipment_ref").notNull(),
    container: text("container"),
    route: text("route"),
    operatorName: text("operator_name").notNull(),
    operatorCountry: text("operator_country").notNull(),
    operatorEmail: text("operator_email"),
    /** Public share link token for the EU operator. */
    shareToken: text("share_token"),
    /** Code printed with the QR, e.g. 41D0-AA7C-2F91. */
    verifyCode: text("verify_code"),
    certificateNo: text("certificate_no"),
    generatedAt: timestamp("generated_at", { withTimezone: true }),
    signedBy: text("signed_by").references(() => user.id),
    signedByName: text("signed_by_name"),
    ddsRef: text("dds_ref"),
    createdAt: created(),
  },
  (t) => [uniqueIndex("pack_code_version_uidx").on(t.code, t.version), uniqueIndex("pack_share_uidx").on(t.shareToken), uniqueIndex("pack_verify_uidx").on(t.verifyCode)],
);

/** Which sales (whole or part) go into a pack. */
export const packItem = pgTable(
  "pack_item",
  {
    packId: text("pack_id").notNull().references(() => evidencePack.id, { onDelete: "cascade" }),
    saleId: text("sale_id").notNull().references(() => sale.id),
    kgClean: kg("kg_clean").notNull(),
  },
  (t) => [primaryKey({ columns: [t.packId, t.saleId] })],
);

/** Generated files, stored byte for byte so anyone can check a copy against its SHA-256. */
export const packFile = pgTable(
  "pack_file",
  {
    packId: text("pack_id").notNull().references(() => evidencePack.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    mime: text("mime").notNull(),
    sha256: text("sha256").notNull(),
    size: integer("size").notNull(),
    content: bytea("content").notNull(),
  },
  (t) => [primaryKey({ columns: [t.packId, t.name] }), index("pack_file_sha_idx").on(t.sha256)],
);

/** Downloads of a pack through the share link. Mirrored to each cooperative's access log. */
export const packDownload = pgTable("pack_download", {
  id: id(),
  packId: text("pack_id").notNull().references(() => evidencePack.id, { onDelete: "cascade" }),
  file: text("file").notNull(),
  by: text("by").notNull(),
  at: created(),
});

/** One-time codes for signing a pack (2-step). Stored hashed. */
export const signCode = pgTable("sign_code", {
  id: id(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  packId: text("pack_id").notNull().references(() => evidencePack.id, { onDelete: "cascade" }),
  codeHash: text("code_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

/* ───────────── Relations ───────────── */

export const factoryRelations = relations(factory, ({ many }) => ({ farmers: many(farmer), lots: many(parchmentLot) }));
export const farmerRelations = relations(farmer, ({ one, many }) => ({
  factory: one(factory, { fields: [farmer.factoryId], references: [factory.id] }),
  plots: many(plot),
  deliveries: many(delivery),
}));
export const plotRelations = relations(plot, ({ one }) => ({ farmer: one(farmer, { fields: [plot.farmerId], references: [farmer.id] }) }));
export const deliveryRelations = relations(delivery, ({ one }) => ({
  farmer: one(farmer, { fields: [delivery.farmerId], references: [farmer.id] }),
  plot: one(plot, { fields: [delivery.plotId], references: [plot.id] }),
  factory: one(factory, { fields: [delivery.factoryId], references: [factory.id] }),
}));
export const parchmentLotRelations = relations(parchmentLot, ({ one, many }) => ({
  factory: one(factory, { fields: [parchmentLot.factoryId], references: [factory.id] }),
  edges: many(lotDelivery),
  outturns: many(outturn),
  graded: many(gradedLot),
}));
export const lotDeliveryRelations = relations(lotDelivery, ({ one }) => ({
  lot: one(parchmentLot, { fields: [lotDelivery.lotId], references: [parchmentLot.id] }),
  delivery: one(delivery, { fields: [lotDelivery.deliveryId], references: [delivery.id] }),
}));
export const outturnRelations = relations(outturn, ({ one, many }) => ({
  lot: one(parchmentLot, { fields: [outturn.parchmentLotId], references: [parchmentLot.id] }),
  graded: many(gradedLot),
}));
export const gradedLotRelations = relations(gradedLot, ({ one, many }) => ({
  outturn: one(outturn, { fields: [gradedLot.outturnId], references: [outturn.id] }),
  parchment: one(parchmentLot, { fields: [gradedLot.parchmentLotId], references: [parchmentLot.id] }),
  sales: many(sale),
}));
export const saleRelations = relations(sale, ({ one }) => ({
  graded: one(gradedLot, { fields: [sale.gradedLotId], references: [gradedLot.id] }),
  coop: one(organization, { fields: [sale.orgId], references: [organization.id] }),
}));
export const payoutRunRelations = relations(payoutRun, ({ many, one }) => ({
  lines: many(payoutLine),
  approvals: many(payoutApproval),
  lot: one(parchmentLot, { fields: [payoutRun.parchmentLotId], references: [parchmentLot.id] }),
}));
export const payoutLineRelations = relations(payoutLine, ({ one }) => ({
  run: one(payoutRun, { fields: [payoutLine.runId], references: [payoutRun.id] }),
  farmer: one(farmer, { fields: [payoutLine.farmerId], references: [farmer.id] }),
}));
export const payoutApprovalRelations = relations(payoutApproval, ({ one }) => ({
  run: one(payoutRun, { fields: [payoutApproval.runId], references: [payoutRun.id] }),
  user: one(user, { fields: [payoutApproval.userId], references: [user.id] }),
}));
export const evidencePackRelations = relations(evidencePack, ({ many }) => ({ items: many(packItem), files: many(packFile), downloads: many(packDownload) }));
export const packItemRelations = relations(packItem, ({ one }) => ({
  pack: one(evidencePack, { fields: [packItem.packId], references: [evidencePack.id] }),
  sale: one(sale, { fields: [packItem.saleId], references: [sale.id] }),
}));
export const packFileRelations = relations(packFile, ({ one }) => ({ pack: one(evidencePack, { fields: [packFile.packId], references: [evidencePack.id] }) }));
export const packDownloadRelations = relations(packDownload, ({ one }) => ({ pack: one(evidencePack, { fields: [packDownload.packId], references: [evidencePack.id] }) }));
