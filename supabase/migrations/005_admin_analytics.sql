-- ============================================================================
-- Dekhbi Naki — v5 Live Analytics & Admin Overhaul Migration
-- Run this SQL in your Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Add ad_clicks column to videos
ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS ad_clicks bigint NOT NULL DEFAULT 0;

-- 2. Create analytics_events table for hourly traffic & click charts
CREATE TABLE IF NOT EXISTS public.analytics_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('view', 'ad_click')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_created ON public.analytics_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_video ON public.analytics_events (video_id, event_type);

ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;

-- Public can INSERT analytics events (anon & authenticated)
CREATE POLICY "Public can insert analytics_events"
  ON public.analytics_events FOR INSERT
  TO anon, authenticated
  WITH CHECK (event_type IN ('view', 'ad_click'));

-- Only authenticated admin can SELECT analytics_events
CREATE POLICY "Authenticated can read analytics_events"
  ON public.analytics_events FOR SELECT
  TO authenticated
  USING (true);

-- 3. Update increment_video_views to also log into analytics_events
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

  INSERT INTO public.analytics_events (video_id, event_type)
  VALUES (target_video_id, 'view');
END;
$$;

-- 4. RPC to increment video ad_clicks and insert 'ad_click' into analytics_events
CREATE OR REPLACE FUNCTION public.increment_video_ad_click(p_video_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.videos
  SET ad_clicks = ad_clicks + 1
  WHERE id = p_video_id;

  INSERT INTO public.analytics_events (video_id, event_type)
  VALUES (p_video_id, 'ad_click');
END;
$$;
