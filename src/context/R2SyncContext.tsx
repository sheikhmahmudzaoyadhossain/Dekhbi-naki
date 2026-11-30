import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { supabase } from '../lib/supabase';
import {
  getR2StorageUsage,
  isExternalMirrorableUrl,
  mirrorExternalUrlToR2WithResult,
  type R2StorageUsage,
} from '../lib/storageUpload';
import type { R2SyncJob } from '../types/database';

function isImageLikeUrl(url: string): boolean {
  const clean = url.toLowerCase().split('?')[0].split('#')[0];
  return /\.(jpg|jpeg|png|webp|gif|avif|bmp)$/i.test(clean) || clean.includes('/thumbnails/');
}

interface R2SyncContextValue {
  job: R2SyncJob | null;
  usage: R2StorageUsage;
  loadingUsage: boolean;
  stopping: boolean;
  syncError: string | null;
  refreshUsage: () => Promise<R2StorageUsage>;
  refreshJob: () => Promise<R2SyncJob | null>;
  startSync: () => Promise<void>;
  stopSync: () => Promise<void>;
}

const R2SyncContext = createContext<R2SyncContextValue>({
  job: null,
  usage: { connected: false, totalFiles: 0, totalBytes: 0, basePublicUrl: null },
  loadingUsage: false,
  stopping: false,
  syncError: null,
  refreshUsage: async () => ({
    connected: false,
    totalFiles: 0,
    totalBytes: 0,
    basePublicUrl: null,
  }),
  refreshJob: async () => null,
  startSync: async () => {},
  stopSync: async () => {},
});

export function R2SyncProvider({ children }: { children: React.ReactNode }) {
  const [job, setJob] = useState<R2SyncJob | null>(null);
  const [usage, setUsage] = useState<R2StorageUsage>({
    connected: false,
    totalFiles: 0,
    totalBytes: 0,
    basePublicUrl: null,
  });
  const [loadingUsage, setLoadingUsage] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const stopRequestedRef = useRef(false);
  const localLoopRunningRef = useRef(false);

  const refreshUsage = useCallback(async (): Promise<R2StorageUsage> => {
    setLoadingUsage(true);
    try {
      const data = await getR2StorageUsage();
      setUsage(data);
      return data;
    } catch (err) {
      console.warn('Unable to fetch R2 usage:', err);
      return usage;
    } finally {
      setLoadingUsage(false);
    }
  }, []);

  const refreshJob = useCallback(async (): Promise<R2SyncJob | null> => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) return null;

    const { data, error } = await supabase
      .from('r2_sync_jobs')
      .select('*')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && data) {
      const typed = data as R2SyncJob;
      setJob(typed);
      return typed;
    }
    return null;
  }, []);

  // Load initial job when authenticated
  useEffect(() => {
    void refreshJob();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        void refreshJob();
      } else {
        setJob(null);
      }
    });
    return () => subscription.unsubscribe();
  }, [refreshJob]);

  // Poll r2_sync_jobs every 5 seconds while status === 'running'
  useEffect(() => {
    if (job?.status !== 'running') return;
    const interval = setInterval(() => {
      void refreshJob().then((latest) => {
        if (latest && latest.status !== 'running') {
          void refreshUsage();
        }
      });
    }, 5000);
    return () => clearInterval(interval);
  }, [job?.status, refreshJob, refreshUsage]);

  const startSync = useCallback(async () => {
    if (localLoopRunningRef.current) return;
    setSyncError(null);
    setStopping(false);
    stopRequestedRef.current = false;

    const currentUsage = await refreshUsage();
    if (!currentUsage.connected || !currentUsage.basePublicUrl) {
      setSyncError('Enable and save valid R2 credentials before syncing.');
      return;
    }

    localLoopRunningRef.current = true;

    try {
      const [{ data: vids }, { data: subs }] = await Promise.all([
        supabase.from('videos').select('id, thumbnail_url'),
        supabase.from('sub_videos').select('id, video_url, thumbnail_url'),
      ]);

      type SyncTask = {
        table: 'videos' | 'sub_videos';
        id: string;
        column: 'thumbnail_url' | 'video_url';
        url: string;
        folder: 'thumbnails' | 'videos';
      };

      const tasks: SyncTask[] = [];
      let skipped = 0;

      for (const v of vids ?? []) {
        if (isExternalMirrorableUrl(v.thumbnail_url, currentUsage.basePublicUrl)) {
          tasks.push({
            table: 'videos',
            id: v.id,
            column: 'thumbnail_url',
            url: v.thumbnail_url,
            folder: 'thumbnails',
          });
        } else {
          skipped += 1;
        }
      }

      for (const s of subs ?? []) {
        if (isExternalMirrorableUrl(s.video_url, currentUsage.basePublicUrl)) {
          tasks.push({
            table: 'sub_videos',
            id: s.id,
            column: 'video_url',
            url: s.video_url,
            folder: isImageLikeUrl(s.video_url) ? 'thumbnails' : 'videos',
          });
        } else {
          skipped += 1;
        }

        if (s.thumbnail_url) {
          if (isExternalMirrorableUrl(s.thumbnail_url, currentUsage.basePublicUrl)) {
            tasks.push({
              table: 'sub_videos',
              id: s.id,
              column: 'thumbnail_url',
              url: s.thumbnail_url,
              folder: 'thumbnails',
            });
          } else {
            skipped += 1;
          }
        }
      }

      const { data: createdJob, error: jobErr } = await supabase
        .from('r2_sync_jobs')
        .insert({
          status: tasks.length === 0 ? 'completed' : 'running',
          total_items: tasks.length,
          synced_count: 0,
          skipped_count: skipped,
          failed_count: 0,
          last_error: null,
          started_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (jobErr || !createdJob) {
        setSyncError(jobErr?.message || 'Failed to create sync job in database.');
        return;
      }

      const activeJob = createdJob as R2SyncJob;
      setJob(activeJob);

      if (tasks.length === 0) {
        return;
      }

      let synced = 0;
      let failed = 0;
      let lastError: string | null = null;
      const BATCH_SIZE = 2;

      for (let i = 0; i < tasks.length; i += BATCH_SIZE) {
        if (stopRequestedRef.current) break;

        const batch = tasks.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async (task) => {
            const result = await mirrorExternalUrlToR2WithResult(task.url, task.folder);

            if (result.mirrored && result.url !== task.url) {
              const updatePayload: Record<string, string> = {
                [task.column]: result.url,
              };
              if (
                task.table === 'sub_videos' &&
                task.column === 'video_url' &&
                !isImageLikeUrl(result.url)
              ) {
                updatePayload.video_type = 'direct';
              }

              const { error: updateErr } = await supabase
                .from(task.table)
                .update(updatePayload)
                .eq('id', task.id);

              if (updateErr) {
                failed += 1;
                lastError = `DB update failed: ${updateErr.message}`;
              } else {
                synced += 1;
              }
            } else {
              failed += 1;
              if (result.error) lastError = result.error;
            }
          })
        );

        const nextStatus = stopRequestedRef.current ? 'stopped' : 'running';
        const { data: updatedJob } = await supabase
          .from('r2_sync_jobs')
          .update({
            status: nextStatus,
            synced_count: synced,
            failed_count: failed,
            last_error: lastError,
            updated_at: new Date().toISOString(),
          })
          .eq('id', activeJob.id)
          .select('*')
          .single();

        if (updatedJob) {
          setJob(updatedJob as R2SyncJob);
        }
      }

      const finalStatus = stopRequestedRef.current ? 'stopped' : 'completed';
      const { data: finishedJob } = await supabase
        .from('r2_sync_jobs')
        .update({
          status: finalStatus,
          synced_count: synced,
          failed_count: failed,
          last_error: lastError,
          updated_at: new Date().toISOString(),
        })
        .eq('id', activeJob.id)
        .select('*')
        .single();

      if (finishedJob) {
        setJob(finishedJob as R2SyncJob);
      }

      await refreshUsage();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      localLoopRunningRef.current = false;
      stopRequestedRef.current = false;
      setStopping(false);
    }
  }, [refreshUsage]);

  const stopSync = useCallback(async () => {
    stopRequestedRef.current = true;
    setStopping(true);

    if (job?.id && job.status === 'running') {
      const { data } = await supabase
        .from('r2_sync_jobs')
        .update({
          status: 'stopped',
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id)
        .select('*')
        .single();

      if (data) {
        setJob(data as R2SyncJob);
      }
    }
  }, [job?.id, job?.status]);

  return (
    <R2SyncContext.Provider
      value={{
        job,
        usage,
        loadingUsage,
        stopping,
        syncError,
        refreshUsage,
        refreshJob,
        startSync,
        stopSync,
      }}
    >
      {children}
    </R2SyncContext.Provider>
  );
}

export function useR2Sync() {
  return useContext(R2SyncContext);
}
