-- 0007: give every existing website a home page.
--
-- 0005 added website_pages.is_home with a false default, so sites created
-- before it have no page flagged as home. Promote the first page (by sort
-- order) of each such website.

UPDATE "website_pages" p
SET "is_home" = true
WHERE p."id" IN (
  SELECT DISTINCT ON (w."id") pg."id"
  FROM "club_websites" w
  JOIN "website_pages" pg ON pg."website_id" = w."id"
  WHERE NOT EXISTS (
    SELECT 1 FROM "website_pages" h
    WHERE h."website_id" = w."id" AND h."is_home" = true
  )
  ORDER BY w."id", pg."sort_order", pg."created_at"
);
