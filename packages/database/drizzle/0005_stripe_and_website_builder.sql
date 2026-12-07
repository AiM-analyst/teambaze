-- 0005: per-club Stripe connections + website builder page controls.
--
-- Stripe: a club connects its own account so payments taken on any page are
-- readable inside TeamBaze. Secrets are sealed (AES-256-GCM) before insert;
-- this table can never hold a plaintext key.

CREATE TABLE IF NOT EXISTS "club_payment_providers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "club_id" uuid NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
  "provider" varchar(32) DEFAULT 'stripe' NOT NULL,
  "secret_key_sealed" text NOT NULL,
  "publishable_key" varchar(255),
  "webhook_secret_sealed" text,
  "provider_account_id" varchar(255),
  "provider_account_name" varchar(255),
  "livemode" boolean DEFAULT false NOT NULL,
  "status" varchar(32) DEFAULT 'connected' NOT NULL,
  "last_verified_at" timestamp with time zone,
  "last_synced_at" timestamp with time zone,
  "last_sync_error" text,
  "connected_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "club_payment_providers_club_provider_unique"
  ON "club_payment_providers" ("club_id", "provider");
CREATE INDEX IF NOT EXISTS "club_payment_providers_club_idx"
  ON "club_payment_providers" ("club_id");

-- Website builder: a home page and per-page navigation visibility.
ALTER TABLE "website_pages" ADD COLUMN IF NOT EXISTS "is_home" boolean DEFAULT false NOT NULL;
ALTER TABLE "website_pages" ADD COLUMN IF NOT EXISTS "show_in_nav" boolean DEFAULT true NOT NULL;

-- At most one home page per website.
CREATE UNIQUE INDEX IF NOT EXISTS "website_pages_website_home_unique"
  ON "website_pages" ("website_id") WHERE "is_home" = true;
