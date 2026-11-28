ALTER TABLE "sms_outbox" ADD COLUMN "status" text DEFAULT 'queued' NOT NULL;--> statement-breakpoint
ALTER TABLE "sms_outbox" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sms_outbox" ADD COLUMN "provider_id" text;--> statement-breakpoint
ALTER TABLE "sms_outbox" ADD COLUMN "cost" text;--> statement-breakpoint
ALTER TABLE "sms_outbox" ADD COLUMN "error" text;--> statement-breakpoint
ALTER TABLE "sms_outbox" ADD COLUMN "sent_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "sms_outbox_status_idx" ON "sms_outbox" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "sms_outbox_provider_idx" ON "sms_outbox" USING btree ("provider_id");--> statement-breakpoint
-- Messages recorded before the SMS server existed were never sent; don't send them now.
UPDATE "sms_outbox" SET "status" = 'skipped', "error" = 'Recorded before the SMS server was connected';--> statement-breakpoint
-- Wake the SMS server as soon as a message is queued (it also polls, in case it misses one).
CREATE OR REPLACE FUNCTION notify_sms_outbox() RETURNS trigger AS $$
BEGIN
  PERFORM pg_notify('sms_outbox', NEW.id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER sms_outbox_notify AFTER INSERT ON "sms_outbox" FOR EACH ROW WHEN (NEW.status = 'queued') EXECUTE FUNCTION notify_sms_outbox();
