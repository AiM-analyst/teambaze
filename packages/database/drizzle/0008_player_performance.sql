CREATE TYPE "public"."injury_severity" AS ENUM('minor', 'moderate', 'serious');--> statement-breakpoint
CREATE TYPE "public"."injury_status" AS ENUM('active', 'recovering', 'cleared');--> statement-breakpoint
CREATE TYPE "public"."rsvp_status" AS ENUM('pending', 'available', 'unavailable', 'tentative');--> statement-breakpoint
CREATE TABLE "competition_standings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"club_id" uuid NOT NULL,
	"competition_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"played" integer DEFAULT 0 NOT NULL,
	"won" integer DEFAULT 0 NOT NULL,
	"drawn" integer DEFAULT 0 NOT NULL,
	"lost" integer DEFAULT 0 NOT NULL,
	"scored_for" integer DEFAULT 0 NOT NULL,
	"scored_against" integer DEFAULT 0 NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	"position" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "fixture_rsvps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"club_id" uuid NOT NULL,
	"fixture_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"rsvp_status" "rsvp_status" DEFAULT 'pending' NOT NULL,
	"note" text,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "player_injury_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"club_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"team_id" uuid,
	"injury_type" varchar(200) NOT NULL,
	"severity" "injury_severity" DEFAULT 'minor' NOT NULL,
	"status" "injury_status" DEFAULT 'active' NOT NULL,
	"onset_date" date,
	"expected_return_date" date,
	"cleared_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "player_performance_stats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"club_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"team_id" uuid,
	"fixture_id" uuid,
	"appearances" integer DEFAULT 0 NOT NULL,
	"minutes_played" integer,
	"metrics" jsonb DEFAULT '{}'::jsonb,
	"notes" text,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "competition_standings" ADD CONSTRAINT "competition_standings_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_standings" ADD CONSTRAINT "competition_standings_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_standings" ADD CONSTRAINT "competition_standings_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixture_rsvps" ADD CONSTRAINT "fixture_rsvps_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixture_rsvps" ADD CONSTRAINT "fixture_rsvps_fixture_id_fixtures_id_fk" FOREIGN KEY ("fixture_id") REFERENCES "public"."fixtures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixture_rsvps" ADD CONSTRAINT "fixture_rsvps_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_injury_records" ADD CONSTRAINT "player_injury_records_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_injury_records" ADD CONSTRAINT "player_injury_records_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_injury_records" ADD CONSTRAINT "player_injury_records_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_performance_stats" ADD CONSTRAINT "player_performance_stats_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_performance_stats" ADD CONSTRAINT "player_performance_stats_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_performance_stats" ADD CONSTRAINT "player_performance_stats_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_performance_stats" ADD CONSTRAINT "player_performance_stats_fixture_id_fixtures_id_fk" FOREIGN KEY ("fixture_id") REFERENCES "public"."fixtures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "standings_club_idx" ON "competition_standings" USING btree ("club_id");--> statement-breakpoint
CREATE INDEX "standings_competition_idx" ON "competition_standings" USING btree ("competition_id");--> statement-breakpoint
CREATE UNIQUE INDEX "standings_competition_team_unique" ON "competition_standings" USING btree ("competition_id","team_id");--> statement-breakpoint
CREATE INDEX "fixture_rsvps_club_idx" ON "fixture_rsvps" USING btree ("club_id");--> statement-breakpoint
CREATE INDEX "fixture_rsvps_fixture_idx" ON "fixture_rsvps" USING btree ("fixture_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fixture_rsvps_fixture_user_unique" ON "fixture_rsvps" USING btree ("fixture_id","user_id");--> statement-breakpoint
CREATE INDEX "injury_records_club_idx" ON "player_injury_records" USING btree ("club_id");--> statement-breakpoint
CREATE INDEX "injury_records_user_idx" ON "player_injury_records" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "injury_records_status_idx" ON "player_injury_records" USING btree ("status");--> statement-breakpoint
CREATE INDEX "player_perf_club_idx" ON "player_performance_stats" USING btree ("club_id");--> statement-breakpoint
CREATE INDEX "player_perf_user_idx" ON "player_performance_stats" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "player_perf_fixture_idx" ON "player_performance_stats" USING btree ("fixture_id");--> statement-breakpoint
CREATE UNIQUE INDEX "player_perf_user_fixture_unique" ON "player_performance_stats" USING btree ("user_id","fixture_id");
