-- ============================================================================
-- Dekhbi Naki — v2 Upgrades Migration
-- Run this SQL in your Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Add ad_cooldown_seconds to site_settings
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS ad_cooldown_seconds int NOT NULL DEFAULT 30 CHECK (ad_cooldown_seconds >= 1);

UPDATE public.site_settings
SET ad_cooldown_seconds = COALESCE(ad_cooldown_seconds, 30)
WHERE id = 1;

-- 2. Categories table
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  slug text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.categories (name, slug)
VALUES ('General', 'general')
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read categories"
  ON public.categories FOR SELECT
  USING (true);

CREATE POLICY "Authenticated can manage categories"
  ON public.categories FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 3. Private Admin-Only R2 Storage Settings table
CREATE TABLE IF NOT EXISTS public.r2_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT false,
  account_id text,
  access_key_id text,
  secret_access_key text,
  bucket_name text,
  public_url text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.r2_settings (id, enabled)
VALUES (1, false)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.r2_settings ENABLE ROW LEVEL SECURITY;

-- Strictly authenticated admin access ONLY — never allow public anon access
CREATE POLICY "Authenticated can manage r2_settings"
  ON public.r2_settings FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 4. Optional Supabase Storage bucket 'videos' for direct video uploads when R2 is disabled
INSERT INTO storage.buckets (id, name, public)
VALUES ('videos', 'videos', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public can view videos bucket"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'videos');

CREATE POLICY "Authenticated can upload to videos bucket"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'videos');

CREATE POLICY "Authenticated can update videos bucket"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'videos');

CREATE POLICY "Authenticated can delete from videos bucket"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'videos');
