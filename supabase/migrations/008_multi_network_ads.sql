-- ============================================================================
-- Dekhbi Naki — v8 Multi-Network Ad Manager
-- Run this SQL in your Supabase Dashboard -> SQL Editor
-- ============================================================================

ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS ad_networks jsonb NOT NULL DEFAULT '[]'::jsonb;
