-- ============================================================================
-- Dekhbi Naki — v6 Persistent Background R2 Sync Jobs
-- Run this SQL in your Supabase Dashboard -> SQL Editor
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.r2_sync_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'running', 'stopped', 'completed', 'failed')),
  total_items int NOT NULL DEFAULT 0,
  synced_count int NOT NULL DEFAULT 0,
  skipped_count int NOT NULL DEFAULT 0,
  failed_count int NOT NULL DEFAULT 0,
  last_error text,
  started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.r2_sync_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can manage r2_sync_jobs"
  ON public.r2_sync_jobs FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
