CREATE TABLE "website_articles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"website_id" uuid NOT NULL,
	"slug" varchar(120) NOT NULL,
	"title" varchar(200) NOT NULL,
	"summary" varchar(400) DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"published_content" jsonb,
	"published_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "website_articles" ADD CONSTRAINT "website_articles_website_id_club_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."club_websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "website_articles_website_slug_unique" ON "website_articles" USING btree ("website_id","slug");--> statement-breakpoint
CREATE INDEX "website_articles_publication_idx" ON "website_articles" USING btree ("website_id","published_at");