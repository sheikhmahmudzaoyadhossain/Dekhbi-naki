-- ============================================================================
-- Dekhbi Naki — v7 Fix Total Views RPC & Permissions
-- Run this SQL in your Supabase Dashboard -> SQL Editor
-- ============================================================================

CREATE OR REPLACE FUNCTION public.increment_video_view(p_video_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.videos
  SET views_count = COALESCE(views_count, 0) + 1
  WHERE id = p_video_id;

  IF to_regclass('public.analytics_events') IS NOT NULL THEN
    INSERT INTO public.analytics_events (video_id, event_type)
    VALUES (p_video_id, 'view');
  END IF;

  IF to_regclass('public.ad_analytics') IS NOT NULL THEN
    INSERT INTO public.ad_analytics (event_type, video_id)
    VALUES ('video_view', p_video_id);
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_video_view(uuid) TO anon, authenticated;

-- Keep legacy RPC name granted as well
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc WHERE proname = 'increment_video_views'
  ) THEN
    GRANT EXECUTE ON FUNCTION public.increment_video_views(uuid) TO anon, authenticated;
  END IF;
END;
$$;
