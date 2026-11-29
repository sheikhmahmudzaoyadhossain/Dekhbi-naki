-- ============================================================================
-- Dekhbi Naki — v4 Homepage Ad Unit Enable/Disable Toggles
-- Run this SQL in your Supabase Dashboard -> SQL Editor
-- ============================================================================

ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS ad_popunder_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS ad_social_bar_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS ad_native_banner_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS ad_sidebar_banner_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS ad_smartlink_enabled boolean NOT NULL DEFAULT true;
