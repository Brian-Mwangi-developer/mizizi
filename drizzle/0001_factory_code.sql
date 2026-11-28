ALTER TABLE "factory" ADD COLUMN "code" text;--> statement-breakpoint
UPDATE "factory" f SET "code" = sub.prefix FROM (
  SELECT DISTINCT ON (d.factory_id) d.factory_id, substring(d.receipt_no from '^([A-Z]+)-') AS prefix
  FROM "delivery" d
  WHERE d.corrects_id IS NULL AND d.receipt_no ~ '^[A-Z]+-[0-9]+-[0-9]+$'
  ORDER BY d.factory_id, d.created_at
) sub WHERE sub.factory_id = f.id AND f.code IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "factory_code_uidx" ON "factory" USING btree ("org_id","code");