CREATE TABLE "cricket_scorecards" (
	"fixture_id" uuid PRIMARY KEY NOT NULL,
	"club_id" uuid NOT NULL,
	"draft" jsonb NOT NULL,
	"published" jsonb,
	"published_at" timestamp with time zone,
	"play_cricket_match_id" varchar(15),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cricket_scorecards" ADD CONSTRAINT "cricket_scorecards_fixture_id_fixtures_id_fk" FOREIGN KEY ("fixture_id") REFERENCES "public"."fixtures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cricket_scorecards" ADD CONSTRAINT "cricket_scorecards_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cricket_scorecards_club_idx" ON "cricket_scorecards" USING btree ("club_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cricket_scorecards_club_provider_match_unique" ON "cricket_scorecards" USING btree ("club_id","play_cricket_match_id");