-- ============================================================================
-- Dekhbi Naki — v9 Duration-Based Video Ad Click-Gates
-- Run this SQL in your Supabase Dashboard -> SQL Editor
-- ============================================================================

ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS ad_clicks_short_video integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS ad_clicks_long_video integer NOT NULL DEFAULT 2;
