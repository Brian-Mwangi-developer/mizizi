CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invitation" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"email" text NOT NULL,
	"role" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"inviter_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "member" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organization" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"logo" text,
	"created_at" timestamp NOT NULL,
	"metadata" text,
	"kind" text NOT NULL,
	"status" text DEFAULT 'pending',
	"registration_no" text,
	"county" text,
	"licence_type" text,
	"licence_no" text,
	CONSTRAINT "organization_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"active_organization_id" text,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "access_log" (
	"id" text PRIMARY KEY NOT NULL,
	"coop_org_id" text NOT NULL,
	"actor_name" text NOT NULL,
	"actor_org_id" text,
	"action" text NOT NULL,
	"subject" text NOT NULL,
	"farmer_count" integer NOT NULL,
	"basis" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delivery" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"factory_id" text NOT NULL,
	"farmer_id" text NOT NULL,
	"plot_id" text NOT NULL,
	"receipt_no" text NOT NULL,
	"kg_cherry" numeric(12, 2) NOT NULL,
	"quality" text NOT NULL,
	"delivered_at" timestamp with time zone NOT NULL,
	"recorded_by" text,
	"corrects_id" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evidence_pack" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"supersedes_id" text,
	"status" text NOT NULL,
	"shipment_ref" text NOT NULL,
	"container" text,
	"route" text,
	"operator_name" text NOT NULL,
	"operator_country" text NOT NULL,
	"operator_email" text,
	"share_token" text,
	"verify_code" text,
	"certificate_no" text,
	"generated_at" timestamp with time zone,
	"signed_by" text,
	"signed_by_name" text,
	"dds_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "factory" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"name" text NOT NULL,
	"cherry_to_parchment" double precision DEFAULT 5.4 NOT NULL,
	"tolerance" double precision DEFAULT 0.01 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "farmer" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"factory_id" text NOT NULL,
	"member_no" text NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"id_last4" text,
	"consent_plot_sharing" boolean DEFAULT false NOT NULL,
	"consent_at" timestamp with time zone,
	"consent_lending" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "graded_lot" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"outturn_id" text NOT NULL,
	"parchment_lot_id" text NOT NULL,
	"code" text NOT NULL,
	"grade" text NOT NULL,
	"kg_clean" numeric(12, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lot_delivery" (
	"lot_id" text NOT NULL,
	"delivery_id" text NOT NULL,
	"kg_cherry" numeric(12, 2) NOT NULL,
	CONSTRAINT "lot_delivery_lot_id_delivery_id_pk" PRIMARY KEY("lot_id","delivery_id")
);
--> statement-breakpoint
CREATE TABLE "outturn" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"parchment_lot_id" text NOT NULL,
	"mill_name" text NOT NULL,
	"statement_no" text NOT NULL,
	"milled_on" date NOT NULL,
	"recorded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pack_download" (
	"id" text PRIMARY KEY NOT NULL,
	"pack_id" text NOT NULL,
	"file" text NOT NULL,
	"by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pack_file" (
	"pack_id" text NOT NULL,
	"name" text NOT NULL,
	"mime" text NOT NULL,
	"sha256" text NOT NULL,
	"size" integer NOT NULL,
	"content" "bytea" NOT NULL,
	CONSTRAINT "pack_file_pack_id_name_pk" PRIMARY KEY("pack_id","name")
);
--> statement-breakpoint
CREATE TABLE "pack_item" (
	"pack_id" text NOT NULL,
	"sale_id" text NOT NULL,
	"kg_clean" numeric(12, 2) NOT NULL,
	CONSTRAINT "pack_item_pack_id_sale_id_pk" PRIMARY KEY("pack_id","sale_id")
);
--> statement-breakpoint
CREATE TABLE "parchment_lot" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"factory_id" text NOT NULL,
	"code" text NOT NULL,
	"status" text NOT NULL,
	"parchment_kg" numeric(12, 2),
	"pooled_from" date,
	"pooled_to" date,
	"sent_to_mill_on" date,
	"mill_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payout_approval" (
	"run_id" text NOT NULL,
	"user_id" text NOT NULL,
	"approved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payout_approval_run_id_user_id_pk" PRIMARY KEY("run_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "payout_line" (
	"id" text PRIMARY KEY NOT NULL,
	"run_id" text NOT NULL,
	"farmer_id" text NOT NULL,
	"kg_cherry" numeric(12, 2) NOT NULL,
	"gross_kes" numeric(14, 2) NOT NULL,
	"deductions_kes" numeric(14, 2) NOT NULL,
	"advance_kes" numeric(14, 2) DEFAULT 0 NOT NULL,
	"premium_kes" numeric(14, 2) NOT NULL,
	"net_kes" numeric(14, 2) NOT NULL,
	"mpesa_status" text NOT NULL,
	"mpesa_ref" text
);
--> statement-breakpoint
CREATE TABLE "payout_run" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"code" text NOT NULL,
	"parchment_lot_id" text NOT NULL,
	"status" text NOT NULL,
	"approvals_needed" integer DEFAULT 3 NOT NULL,
	"usd_to_kes" double precision NOT NULL,
	"milling_marketing_pct" double precision NOT NULL,
	"levy_pct" double precision NOT NULL,
	"premium_usd_per_kg" double precision NOT NULL,
	"premium_farmer_share" double precision NOT NULL,
	"last_sale_on" date NOT NULL,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plot" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"farmer_id" text NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"area_ha" double precision NOT NULL,
	"geometry_type" text NOT NULL,
	"lat" double precision,
	"lon" double precision,
	"polygon" jsonb,
	"check_status" text NOT NULL,
	"check_source" text,
	"checked_on" date,
	"mapped_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sale" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"graded_lot_id" text NOT NULL,
	"code" text NOT NULL,
	"channel" text NOT NULL,
	"buyer_org_id" text,
	"buyer_name" text NOT NULL,
	"kg_clean" numeric(12, 2) NOT NULL,
	"price_usd_per_kg" numeric(14, 2) NOT NULL,
	"sold_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sign_code" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"pack_id" text NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sms_outbox" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text,
	"to" text NOT NULL,
	"body" text NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_inviter_id_user_id_fk" FOREIGN KEY ("inviter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_log" ADD CONSTRAINT "access_log_coop_org_id_organization_id_fk" FOREIGN KEY ("coop_org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery" ADD CONSTRAINT "delivery_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery" ADD CONSTRAINT "delivery_factory_id_factory_id_fk" FOREIGN KEY ("factory_id") REFERENCES "public"."factory"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery" ADD CONSTRAINT "delivery_farmer_id_farmer_id_fk" FOREIGN KEY ("farmer_id") REFERENCES "public"."farmer"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery" ADD CONSTRAINT "delivery_plot_id_plot_id_fk" FOREIGN KEY ("plot_id") REFERENCES "public"."plot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery" ADD CONSTRAINT "delivery_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_pack" ADD CONSTRAINT "evidence_pack_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_pack" ADD CONSTRAINT "evidence_pack_signed_by_user_id_fk" FOREIGN KEY ("signed_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "factory" ADD CONSTRAINT "factory_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "farmer" ADD CONSTRAINT "farmer_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "farmer" ADD CONSTRAINT "farmer_factory_id_factory_id_fk" FOREIGN KEY ("factory_id") REFERENCES "public"."factory"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graded_lot" ADD CONSTRAINT "graded_lot_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graded_lot" ADD CONSTRAINT "graded_lot_outturn_id_outturn_id_fk" FOREIGN KEY ("outturn_id") REFERENCES "public"."outturn"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graded_lot" ADD CONSTRAINT "graded_lot_parchment_lot_id_parchment_lot_id_fk" FOREIGN KEY ("parchment_lot_id") REFERENCES "public"."parchment_lot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lot_delivery" ADD CONSTRAINT "lot_delivery_lot_id_parchment_lot_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."parchment_lot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lot_delivery" ADD CONSTRAINT "lot_delivery_delivery_id_delivery_id_fk" FOREIGN KEY ("delivery_id") REFERENCES "public"."delivery"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outturn" ADD CONSTRAINT "outturn_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outturn" ADD CONSTRAINT "outturn_parchment_lot_id_parchment_lot_id_fk" FOREIGN KEY ("parchment_lot_id") REFERENCES "public"."parchment_lot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outturn" ADD CONSTRAINT "outturn_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pack_download" ADD CONSTRAINT "pack_download_pack_id_evidence_pack_id_fk" FOREIGN KEY ("pack_id") REFERENCES "public"."evidence_pack"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pack_file" ADD CONSTRAINT "pack_file_pack_id_evidence_pack_id_fk" FOREIGN KEY ("pack_id") REFERENCES "public"."evidence_pack"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pack_item" ADD CONSTRAINT "pack_item_pack_id_evidence_pack_id_fk" FOREIGN KEY ("pack_id") REFERENCES "public"."evidence_pack"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pack_item" ADD CONSTRAINT "pack_item_sale_id_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sale"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parchment_lot" ADD CONSTRAINT "parchment_lot_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parchment_lot" ADD CONSTRAINT "parchment_lot_factory_id_factory_id_fk" FOREIGN KEY ("factory_id") REFERENCES "public"."factory"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_approval" ADD CONSTRAINT "payout_approval_run_id_payout_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."payout_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_approval" ADD CONSTRAINT "payout_approval_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_line" ADD CONSTRAINT "payout_line_run_id_payout_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."payout_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_line" ADD CONSTRAINT "payout_line_farmer_id_farmer_id_fk" FOREIGN KEY ("farmer_id") REFERENCES "public"."farmer"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_run" ADD CONSTRAINT "payout_run_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_run" ADD CONSTRAINT "payout_run_parchment_lot_id_parchment_lot_id_fk" FOREIGN KEY ("parchment_lot_id") REFERENCES "public"."parchment_lot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plot" ADD CONSTRAINT "plot_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plot" ADD CONSTRAINT "plot_farmer_id_farmer_id_fk" FOREIGN KEY ("farmer_id") REFERENCES "public"."farmer"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale" ADD CONSTRAINT "sale_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale" ADD CONSTRAINT "sale_graded_lot_id_graded_lot_id_fk" FOREIGN KEY ("graded_lot_id") REFERENCES "public"."graded_lot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale" ADD CONSTRAINT "sale_buyer_org_id_organization_id_fk" FOREIGN KEY ("buyer_org_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sign_code" ADD CONSTRAINT "sign_code_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sign_code" ADD CONSTRAINT "sign_code_pack_id_evidence_pack_id_fk" FOREIGN KEY ("pack_id") REFERENCES "public"."evidence_pack"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_outbox" ADD CONSTRAINT "sms_outbox_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "invitation_organizationId_idx" ON "invitation" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "invitation_email_idx" ON "invitation" USING btree ("email");--> statement-breakpoint
CREATE INDEX "member_organizationId_idx" ON "member" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "member_userId_idx" ON "member" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_slug_uidx" ON "organization" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "access_log_coop_idx" ON "access_log" USING btree ("coop_org_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_receipt_uidx" ON "delivery" USING btree ("org_id","receipt_no");--> statement-breakpoint
CREATE INDEX "delivery_farmer_idx" ON "delivery" USING btree ("farmer_id");--> statement-breakpoint
CREATE INDEX "delivery_time_idx" ON "delivery" USING btree ("org_id","delivered_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pack_code_version_uidx" ON "evidence_pack" USING btree ("code","version");--> statement-breakpoint
CREATE UNIQUE INDEX "pack_share_uidx" ON "evidence_pack" USING btree ("share_token");--> statement-breakpoint
CREATE UNIQUE INDEX "pack_verify_uidx" ON "evidence_pack" USING btree ("verify_code");--> statement-breakpoint
CREATE UNIQUE INDEX "farmer_member_no_uidx" ON "farmer" USING btree ("org_id","member_no");--> statement-breakpoint
CREATE UNIQUE INDEX "graded_code_uidx" ON "graded_lot" USING btree ("org_id","code");--> statement-breakpoint
CREATE INDEX "lot_delivery_delivery_idx" ON "lot_delivery" USING btree ("delivery_id");--> statement-breakpoint
CREATE INDEX "pack_file_sha_idx" ON "pack_file" USING btree ("sha256");--> statement-breakpoint
CREATE UNIQUE INDEX "parchment_code_uidx" ON "parchment_lot" USING btree ("org_id","code");--> statement-breakpoint
CREATE INDEX "payout_line_run_idx" ON "payout_line" USING btree ("run_id");--> statement-breakpoint
CREATE UNIQUE INDEX "plot_code_uidx" ON "plot" USING btree ("org_id","code");--> statement-breakpoint
CREATE INDEX "plot_farmer_idx" ON "plot" USING btree ("farmer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sale_code_uidx" ON "sale" USING btree ("org_id","code");--> statement-breakpoint
CREATE INDEX "sale_buyer_idx" ON "sale" USING btree ("buyer_org_id");