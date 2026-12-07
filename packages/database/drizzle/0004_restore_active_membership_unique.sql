CREATE UNIQUE INDEX IF NOT EXISTS "club_memberships_active_unique"
  ON "club_memberships" USING btree ("club_id", "user_id")
  WHERE "membership_status" = 'active';
