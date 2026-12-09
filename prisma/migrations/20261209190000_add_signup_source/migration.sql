-- 2026-12-09: first-touch signup source; funnel(days, 'source') treats users created before this migration as 'before tracking'.
ALTER TABLE "users" ADD COLUMN "utm_source" TEXT,
ADD COLUMN "utm_medium" TEXT,
ADD COLUMN "utm_campaign" TEXT,
ADD COLUMN "referrer" TEXT,
ADD COLUMN "landing_path" TEXT;
