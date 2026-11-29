-- ============================================================================
-- Dekhbi Naki — v3 Homepage-Only Ad Units & Fixes Migration
-- Run this SQL in your Supabase Dashboard -> SQL Editor
-- ============================================================================

ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS ad_popunder_code text,
  ADD COLUMN IF NOT EXISTS ad_social_bar_code text,
  ADD COLUMN IF NOT EXISTS ad_native_banner_code text,
  ADD COLUMN IF NOT EXISTS ad_sidebar_banner_code text,
  ADD COLUMN IF NOT EXISTS ad_smartlink_url text;
