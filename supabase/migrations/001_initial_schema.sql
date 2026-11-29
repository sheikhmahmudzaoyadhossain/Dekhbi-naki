-- ============================================================================
-- Dekhbi Naki — Video Portal & Direct-Link Ad (Click-Gate) Schema
-- Run this SQL in your Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. site_settings
CREATE TABLE IF NOT EXISTS public.site_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  site_name text NOT NULL DEFAULT 'Dekhbi Naki',
  logo_url text,
  ad_direct_links jsonb NOT NULL DEFAULT '[]'::jsonb,
  clicks_required_main int NOT NULL DEFAULT 1 CHECK (clicks_required_main >= 0),
  clicks_required_sub int NOT NULL DEFAULT 1 CHECK (clicks_required_sub >= 0),
  ad_cooldown_minutes int NOT NULL DEFAULT 10 CHECK (ad_cooldown_minutes >= 1),
  header_ad_script text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Seed default settings row
INSERT INTO public.site_settings (id, site_name, ad_direct_links, clicks_required_main, clicks_required_sub, ad_cooldown_minutes)
VALUES (1, 'Dekhbi Naki', '[]'::jsonb, 1, 1, 10)
ON CONFLICT (id) DO NOTHING;

-- 2. videos
CREATE TABLE IF NOT EXISTS public.videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text UNIQUE NOT NULL,
  thumbnail_url text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  description text,
  main_video_url text,
  video_type text NOT NULL DEFAULT 'embed' CHECK (video_type IN ('embed', 'direct', 'external')),
  custom_ad_link text,
  duration text NOT NULL DEFAULT '05:00',
  is_featured boolean NOT NULL DEFAULT false,
  is_fresh boolean NOT NULL DEFAULT true,
  views_count int NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_videos_slug ON public.videos (slug);
CREATE INDEX IF NOT EXISTS idx_videos_category ON public.videos (category);
CREATE INDEX IF NOT EXISTS idx_videos_published_created ON public.videos (is_published, created_at DESC);

-- 3. sub_videos
CREATE TABLE IF NOT EXISTS public.sub_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  title text NOT NULL,
  thumbnail_url text,
  video_url text NOT NULL,
  video_type text NOT NULL DEFAULT 'embed' CHECK (video_type IN ('embed', 'direct', 'external')),
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sub_videos_video_id ON public.sub_videos (video_id, sort_order ASC);

-- 4. ad_analytics
CREATE TABLE IF NOT EXISTS public.ad_analytics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL CHECK (event_type IN ('main_ad_click', 'sub_ad_click', 'video_view')),
  video_id uuid REFERENCES public.videos(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ad_analytics_event_type ON public.ad_analytics (event_type, created_at DESC);

-- ============================================================================
-- Helper RPC to safely increment video views from public clients
-- ============================================================================
CREATE OR REPLACE FUNCTION public.increment_video_views(target_video_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.videos
  SET views_count = views_count + 1
  WHERE id = target_video_id;

  INSERT INTO public.ad_analytics (event_type, video_id)
  VALUES ('video_view', target_video_id);
END;
$$;

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sub_videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_analytics ENABLE ROW LEVEL SECURITY;

-- Public SELECT policies
CREATE POLICY "Public can read site_settings"
  ON public.site_settings FOR SELECT
  USING (true);

CREATE POLICY "Public can read published videos"
  ON public.videos FOR SELECT
  USING (is_published = true OR auth.role() = 'authenticated');

CREATE POLICY "Public can read sub_videos"
  ON public.sub_videos FOR SELECT
  USING (true);

-- Public INSERT for ad_analytics (so visitors can log ad clicks)
CREATE POLICY "Public can insert ad_analytics"
  ON public.ad_analytics FOR INSERT
  WITH CHECK (event_type IN ('main_ad_click', 'sub_ad_click', 'video_view'));

-- Authenticated Admin policies
CREATE POLICY "Authenticated can read ad_analytics"
  ON public.ad_analytics FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated can manage site_settings"
  ON public.site_settings FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated can manage videos"
  ON public.videos FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated can manage sub_videos"
  ON public.sub_videos FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- Storage Bucket & Policies for 'thumbnails'
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('thumbnails', 'thumbnails', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public can view thumbnails"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'thumbnails');

CREATE POLICY "Authenticated can upload thumbnails"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'thumbnails');

CREATE POLICY "Authenticated can update thumbnails"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'thumbnails');

CREATE POLICY "Authenticated can delete thumbnails"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'thumbnails');
