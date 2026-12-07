-- 0006: public site contact-form messages.

CREATE TABLE IF NOT EXISTS "website_enquiries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "club_id" uuid NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
  "website_id" uuid NOT NULL REFERENCES "club_websites"("id") ON DELETE CASCADE,
  "name" varchar(200) NOT NULL,
  "email" varchar(255) NOT NULL,
  "message" text NOT NULL,
  "handled_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "website_enquiries_club_idx" ON "website_enquiries" ("club_id");
CREATE INDEX IF NOT EXISTS "website_enquiries_created_idx" ON "website_enquiries" ("created_at");
