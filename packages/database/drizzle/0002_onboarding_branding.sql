ALTER TABLE "clubs" ADD COLUMN IF NOT EXISTS "organisation_type" varchar(32);
--> statement-breakpoint
ALTER TABLE "clubs" ADD COLUMN IF NOT EXISTS "short_name" varchar(64);
--> statement-breakpoint
ALTER TABLE "clubs" ADD COLUMN IF NOT EXISTS "history" text;
--> statement-breakpoint
ALTER TABLE "clubs" ADD COLUMN IF NOT EXISTS "favicon_asset_id" uuid;
--> statement-breakpoint
ALTER TABLE "clubs" ADD COLUMN IF NOT EXISTS "cover_asset_id" uuid;
--> statement-breakpoint
ALTER TABLE "clubs" ADD COLUMN IF NOT EXISTS "home_venue_id" uuid;
--> statement-breakpoint
ALTER TABLE "clubs" ADD COLUMN IF NOT EXISTS "social_profiles" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "clubs" ADD COLUMN IF NOT EXISTS "onboarding_draft" jsonb DEFAULT '{}'::jsonb NOT NULL;
