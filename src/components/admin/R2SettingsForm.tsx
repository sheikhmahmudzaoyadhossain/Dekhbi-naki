import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Cloud,
  Eye,
  EyeOff,
  HardDrive,
  RefreshCw,
  Save,
  Sparkles,
  Square,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  getR2StorageUsage,
  isExternalMirrorableUrl,
  mirrorExternalUrlToR2WithResult,
  type R2StorageUsage,
} from '../../lib/storageUpload';
import type { R2Settings } from '../../types/database';

const TEN_GB_BYTES = 10 * 1024 * 1024 * 1024;

function formatGb(bytes: number): string {
  return (bytes / (1024 * 1024 * 1024)).toFixed(2);
}

function isImageLikeUrl(url: string): boolean {
  const clean = url.toLowerCase().split('?')[0].split('#')[0];
  return /\.(jpg|jpeg|png|webp|gif|avif|bmp)$/i.test(clean) || clean.includes('/thumbnails/');
}

export function R2SettingsForm({ onUsageUpdated }: { onUsageUpdated?: () => void }) {
  const [enabled, setEnabled] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [accessKeyId, setAccessKeyId] = useState('');
  const [secretAccessKey, setSecretAccessKey] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [bucketName, setBucketName] = useState('');
  const [publicUrl, setPublicUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Storage Gauge State
  const [usage, setUsage] = useState<R2StorageUsage>({
    connected: false,
    totalFiles: 0,
    totalBytes: 0,
    basePublicUrl: null,
  });
  const [loadingUsage, setLoadingUsage] = useState(false);

  // Manual Sync State
  const [syncing, setSyncing] = useState(false);
  const [stoppingSync, setStoppingSync] = useState(false);
  const stopSyncRef = useRef(false);
  const [syncProgress, setSyncProgress] = useState({ current: 0, total: 0 });
  const [syncSummary, setSyncSummary] = useState<{
    synced: number;
    skipped: number;
    failed: number;
    lastError?: string;
  } | null>(null);

  const refreshUsage = useCallback(async () => {
    setLoadingUsage(true);
    try {
      const data = await getR2StorageUsage();
      setUsage(data);
      onUsageUpdated?.();
    } catch (err) {
      console.warn('Unable to fetch R2 usage:', err);
    } finally {
      setLoadingUsage(false);
    }
  }, [onUsageUpdated]);

  useEffect(() => {
    let active = true;
    async function loadR2() {
      const { data, error } = await supabase
        .from('r2_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (!active) return;
      if (error) {
        setErrorMsg(error.message);
      } else if (data) {
        const r2 = data as R2Settings;
        setEnabled(Boolean(r2.enabled));
        setAccountId(r2.account_id ?? '');
        setAccessKeyId(r2.access_key_id ?? '');
        setSecretAccessKey(r2.secret_access_key ?? '');
        setBucketName(r2.bucket_name ?? '');
        setPublicUrl(r2.public_url ?? '');
      }
      setLoading(false);
      void refreshUsage();
    }
    void loadR2();
    return () => {
      active = false;
    };
  }, [refreshUsage]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);

    const { error } = await supabase.from('r2_settings').upsert(
      {
        id: 1,
        enabled,
        account_id: accountId.trim() || null,
        access_key_id: accessKeyId.trim() || null,
        secret_access_key: secretAccessKey.trim() || null,
        bucket_name: bucketName.trim() || null,
        public_url: publicUrl.trim().replace(/\/$/, '') || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    if (error) {
      setErrorMsg(error.message);
    } else {
      setSavedMsg('Cloudflare R2 credentials saved!');
      setTimeout(() => setSavedMsg(null), 3500);
      await refreshUsage();
    }
    setSaving(false);
  };

  const handleSyncAllToR2 = async () => {
    if (!usage.connected || !usage.basePublicUrl) {
      setErrorMsg('Enable and save valid R2 credentials before syncing.');
      return;
    }

    setSyncing(true);
    setStoppingSync(false);
    stopSyncRef.current = false;
    setSyncSummary(null);
    setErrorMsg(null);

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
        if (isExternalMirrorableUrl(v.thumbnail_url, usage.basePublicUrl)) {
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
        if (isExternalMirrorableUrl(s.video_url, usage.basePublicUrl)) {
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
          if (isExternalMirrorableUrl(s.thumbnail_url, usage.basePublicUrl)) {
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

      setSyncProgress({ current: 0, total: tasks.length });

      let synced = 0;
      let failed = 0;
      let completed = 0;
      let lastError: string | undefined;
      const BATCH_SIZE = 2;

      for (let i = 0; i < tasks.length; i += BATCH_SIZE) {
        if (stopSyncRef.current) break;

        const batch = tasks.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async (task) => {
            const result = await mirrorExternalUrlToR2WithResult(task.url, task.folder);

            if (result.mirrored && result.url !== task.url) {
              const updatePayload: Record<string, string> = {
                [task.column]: result.url,
              };
              if (task.table === 'sub_videos' && task.column === 'video_url' && !isImageLikeUrl(result.url)) {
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

            completed += 1;
            setSyncProgress({ current: completed, total: tasks.length });
          })
        );
      }

      setSyncSummary({ synced, skipped, failed, lastError });
      await refreshUsage();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncing(false);
      setStoppingSync(false);
      stopSyncRef.current = false;
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 p-6 text-sm text-zinc-400 backdrop-blur-md">
        Loading R2 Storage Control Center...
      </div>
    );
  }

  const usedPct = Math.min(100, (usage.totalBytes / TEN_GB_BYTES) * 100);
  const freeBytes = Math.max(0, TEN_GB_BYTES - usage.totalBytes);
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (usedPct / 100) * circumference;

  return (
    <div className="space-y-6">
      {/* Top Card: Storage Overview + Circular Donut Gauge */}
      <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 p-6 backdrop-blur-md">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="flex items-center gap-6">
            {/* Circular Donut Gauge */}
            <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
              <svg className="h-32 w-32 -rotate-90" viewBox="0 0 120 120">
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="10"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-700"
                  style={{ filter: 'drop-shadow(0 0 8px rgba(245,158,11,0.6))' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-extrabold text-white">
                  {usedPct.toFixed(1)}%
                </span>
                <span className="text-[10px] font-medium text-zinc-400">USED</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-bold text-white">R2 Storage Overview</h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    usage.connected
                      ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                      : 'bg-zinc-800 text-zinc-400 ring-1 ring-white/10'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      usage.connected ? 'bg-emerald-400' : 'bg-zinc-500'
                    }`}
                  />
                  {usage.connected ? 'Connected' : 'Disconnected'}
                </span>
              </div>
              <p className="text-sm font-semibold text-amber-400">
                {formatGb(usage.totalBytes)} GB / 10 GB Used
              </p>
              <div className="flex flex-wrap gap-4 text-xs text-zinc-400">
                <span>{formatGb(freeBytes)} GB Free</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-zinc-300">
                  <HardDrive className="h-3.5 w-3.5 text-amber-400" />
                  {usage.totalFiles.toLocaleString()} Total Files
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={loadingUsage}
            onClick={() => void refreshUsage()}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-amber-500/40 hover:text-amber-400 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingUsage ? 'animate-spin' : ''}`} />
            {loadingUsage ? 'Refreshing...' : 'Refresh Usage'}
          </button>
        </div>
      </div>

      {/* Middle Card: Manual Sync All Media to R2 */}
      <div className="rounded-2xl border border-amber-500/25 bg-[#12141a]/85 p-6 backdrop-blur-md">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <h3 className="text-base font-bold text-white">
                Sync All External Media to Cloudflare R2
              </h3>
            </div>
            <p className="text-xs text-zinc-400">
              Scans all videos & parts, skips Google Drive & existing R2 URLs, and mirrors
              remaining external images/videos directly to your R2 bucket.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={syncing || !usage.connected}
              onClick={() => void handleSyncAllToR2()}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-extrabold text-black shadow-[0_0_25px_rgba(245,158,11,0.35)] transition-all hover:bg-amber-400 disabled:opacity-50"
            >
              <Cloud className="h-4 w-4" />
              {syncing
                ? `Syncing ${syncProgress.current} / ${syncProgress.total}...`
                : 'Sync All to R2'}
            </button>

            {syncing && (
              <button
                type="button"
                disabled={stoppingSync}
                onClick={() => {
                  stopSyncRef.current = true;
                  setStoppingSync(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/15 px-4 py-2.5 text-xs font-bold text-red-300 hover:bg-red-500/25 disabled:opacity-60"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                {stoppingSync ? 'Stopping...' : 'Stop Sync'}
              </button>
            )}
          </div>
        </div>

        {syncing && syncProgress.total > 0 && (
          <div className="mt-4 space-y-1.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-900">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-300"
                style={{
                  width: `${Math.round((syncProgress.current / syncProgress.total) * 100)}%`,
                }}
              />
            </div>
            <p className="text-[11px] text-zinc-400">
              Syncing {syncProgress.current} of {syncProgress.total} external media items...
            </p>
          </div>
        )}

        {syncSummary && (
          <div className="mt-4 space-y-2">
            <div className="flex flex-wrap gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
              <span>Synced: {syncSummary.synced}</span>
              <span>•</span>
              <span>Skipped (Drive/R2): {syncSummary.skipped}</span>
              <span>•</span>
              <span>Failed: {syncSummary.failed}</span>
            </div>
            {syncSummary.failed > 0 && syncSummary.lastError && (
              <div className="truncate rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-300">
                Last error: {syncSummary.lastError}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Card: Cloudflare R2 API Credentials */}
      <form
        onSubmit={handleSave}
        className="space-y-6 rounded-2xl border border-white/10 bg-[#12141a]/85 p-6 backdrop-blur-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                Cloudflare R2 API Credentials
              </h2>
              <p className="text-xs text-zinc-400">
                Admin-only S3-compatible storage for thumbnails, logos, and videos.
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-200">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 rounded accent-amber-500"
            />
            Enable R2 Uploads
          </label>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {errorMsg}
          </div>
        )}

        {savedMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
            <Check className="h-4 w-4" />
            {savedMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Account ID
            </label>
            <input
              type="text"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              placeholder="e.g. 9f3a1c2d4e..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Bucket Name
            </label>
            <input
              type="text"
              value={bucketName}
              onChange={(e) => setBucketName(e.target.value)}
              placeholder="e.g. dekhbi-naki-media"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Access Key ID
            </label>
            <input
              type="text"
              value={accessKeyId}
              onChange={(e) => setAccessKeyId(e.target.value)}
              placeholder="R2 Access Key ID"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Public URL (R2.dev or Custom Domain)
            </label>
            <input
              type="url"
              value={publicUrl}
              onChange={(e) => setPublicUrl(e.target.value)}
              placeholder="https://pub-xxxx.r2.dev"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Secret Access Key
          </label>
          <div className="relative">
            <input
              type={showSecret ? 'text' : 'password'}
              value={secretAccessKey}
              onChange={(e) => setSecretAccessKey(e.target.value)}
              placeholder="••••••••••••••••"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 pr-10 text-sm text-white outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={() => setShowSecret((v) => !v)}
              aria-label={showSecret ? 'Hide secret key' : 'Show secret key'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
            >
              {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-black shadow-lg shadow-amber-500/20 hover:bg-amber-400 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save API Credentials'}
          </button>
        </div>
      </form>
    </div>
  );
}
