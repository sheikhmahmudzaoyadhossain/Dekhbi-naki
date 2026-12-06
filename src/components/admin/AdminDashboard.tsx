import { useMemo, useState } from 'react';
import {
  BarChart3,
  ExternalLink,
  Eye,
  Film,
  Flame,
  HardDrive,
  MousePointerClick,
  TrendingUp,
  X,
} from 'lucide-react';
import type { AnalyticsEvent, VideoWithSubCount } from '../../types/database';
import type { R2StorageUsage } from '../../lib/storageUpload';

interface AdminDashboardProps {
  videos: VideoWithSubCount[];
  events: AnalyticsEvent[];
  r2Usage: R2StorageUsage;
  onNavigateTab: (tab: 'videos' | 'r2') => void;
}

const TEN_GB_BYTES = 10 * 1024 * 1024 * 1024;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export function AdminDashboard({
  videos,
  events,
  r2Usage,
  onNavigateTab,
}: AdminDashboardProps) {
  const [breakdownModal, setBreakdownModal] = useState<'views' | 'clicks' | null>(null);

  const totalViews = useMemo(
    () => videos.reduce((acc, v) => acc + (v.views_count || 0), 0),
    [videos]
  );

  const totalAdClicks = useMemo(
    () => videos.reduce((acc, v) => acc + (v.ad_clicks || 0), 0),
    [videos]
  );

  const clicksPerViewer = totalViews > 0 ? (totalAdClicks / totalViews).toFixed(2) : '0.00';

  // 24h events aggregation
  const { views24hByVideo, hourlyBuckets } = useMemo(() => {
    const now = Date.now();
    const vMap = new Map<string, number>();
    const buckets = Array.from({ length: 12 }, (_, idx) => ({
      label: `${String(idx * 2).padStart(2, '0')}:00`,
      views: 0,
      clicks: 0,
    }));

    for (const ev of events) {
      const ts = new Date(ev.created_at).getTime();
      if (now - ts <= TWENTY_FOUR_HOURS_MS) {
        if (ev.event_type === 'view') {
          vMap.set(ev.video_id, (vMap.get(ev.video_id) ?? 0) + 1);
        }
        const hour = new Date(ev.created_at).getHours();
        const bucketIdx = Math.min(11, Math.floor(hour / 2));
        if (ev.event_type === 'view') buckets[bucketIdx].views += 1;
        else buckets[bucketIdx].clicks += 1;
      }
    }

    return { views24hByVideo: vMap, hourlyBuckets: buckets };
  }, [events]);

  const maxHourlyValue = useMemo(() => {
    let max = 1;
    for (const b of hourlyBuckets) {
      if (b.views > max) max = b.views;
      if (b.clicks > max) max = b.clicks;
    }
    return max;
  }, [hourlyBuckets]);

  const todaysHotVideos = useMemo(() => {
    const sorted = [...videos].sort((a, b) => {
      const diff = (views24hByVideo.get(b.id) ?? 0) - (views24hByVideo.get(a.id) ?? 0);
      return diff !== 0 ? diff : b.views_count - a.views_count;
    });
    return sorted.slice(0, 5);
  }, [videos, views24hByVideo]);

  const mostClickedVideos = useMemo(
    () => [...videos].sort((a, b) => (b.ad_clicks || 0) - (a.ad_clicks || 0)).slice(0, 5),
    [videos]
  );

  const trendingVideos = useMemo(() => {
    const scored = [...videos].sort((a, b) => {
      const scoreA = (views24hByVideo.get(a.id) ?? 0) * 3 + a.views_count + (a.ad_clicks || 0) * 2;
      const scoreB = (views24hByVideo.get(b.id) ?? 0) * 3 + b.views_count + (b.ad_clicks || 0) * 2;
      return scoreB - scoreA;
    });
    return scored.slice(0, 5);
  }, [videos, views24hByVideo]);

  const topTrendingSpotlight = todaysHotVideos[0] ?? videos[0] ?? null;
  const maxTrendScore = useMemo(() => {
    if (trendingVideos.length === 0) return 1;
    const top = trendingVideos[0];
    return Math.max(
      1,
      (views24hByVideo.get(top.id) ?? 0) * 3 + top.views_count + (top.ad_clicks || 0) * 2
    );
  }, [trendingVideos, views24hByVideo]);

  const r2UsedGb = (r2Usage.totalBytes / (1024 * 1024 * 1024)).toFixed(2);
  const r2Pct = Math.min(100, (r2Usage.totalBytes / TEN_GB_BYTES) * 100);

  const modalVideos = useMemo(() => {
    if (!breakdownModal) return [];
    return [...videos].sort((a, b) =>
      breakdownModal === 'views'
        ? b.views_count - a.views_count
        : (b.ad_clicks || 0) - (a.ad_clicks || 0)
    );
  }, [videos, breakdownModal]);

  return (
    <div className="space-y-6">
      {/* Row 1 — 4 Clickable KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {/* 1. Total Videos */}
        <button
          type="button"
          onClick={() => onNavigateTab('videos')}
          className="group rounded-2xl border border-white/10 bg-[#12141a]/85 p-4 text-left backdrop-blur-md transition-all hover:border-amber-500/40 hover:shadow-[0_0_25px_rgba(245,158,11,0.1)] sm:p-5"
        >
          <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>Total Videos</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Film className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-xl font-extrabold text-white sm:text-3xl">{videos.length}</p>
          <p className="mt-1 text-[11px] text-zinc-500 group-hover:text-amber-400">
            Open Video Manager →
          </p>
        </button>

        {/* 2. Total Views (Clickable Breakdown Modal) */}
        <button
          type="button"
          onClick={() => setBreakdownModal('views')}
          className="group rounded-2xl border border-white/10 bg-[#12141a]/85 p-4 text-left backdrop-blur-md transition-all hover:border-violet-500/40 hover:shadow-[0_0_25px_rgba(139,92,246,0.12)] sm:p-5"
        >
          <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>Total Views</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
              <Eye className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-xl font-extrabold text-white sm:text-3xl">
            {totalViews.toLocaleString()}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500 group-hover:text-violet-400">
            Click for breakdown →
          </p>
        </button>

        {/* 3. Total Ad Clicks (Clickable Breakdown Modal) */}
        <button
          type="button"
          onClick={() => setBreakdownModal('clicks')}
          className="group rounded-2xl border border-white/10 bg-[#12141a]/85 p-4 text-left backdrop-blur-md transition-all hover:border-emerald-500/40 hover:shadow-[0_0_25px_rgba(16,185,129,0.12)] sm:p-5"
        >
          <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>Total Ad Clicks</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <MousePointerClick className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-baseline gap-1.5 sm:gap-2.5">
            <p className="text-xl font-extrabold text-white sm:text-3xl">
              {totalAdClicks.toLocaleString()}
            </p>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              {clicksPerViewer}x
            </span>
          </div>
          <p className="mt-1 text-[11px] text-zinc-500 group-hover:text-emerald-400">
            Click for breakdown →
          </p>
        </button>

        {/* 4. R2 Storage */}
        <button
          type="button"
          onClick={() => onNavigateTab('r2')}
          className="group rounded-2xl border border-white/10 bg-[#12141a]/85 p-4 text-left backdrop-blur-md transition-all hover:border-amber-500/40 sm:p-5"
        >
          <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>R2 Storage</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <HardDrive className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-lg font-extrabold text-white sm:text-xl">
            {r2Usage.connected ? `${r2UsedGb} GB` : 'Not Connected'}
            {r2Usage.connected && (
              <span className="ml-1 text-xs font-medium text-zinc-400">/ 10 GB</span>
            )}
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 shadow-[0_0_10px_rgba(245,158,11,0.5)]"
              style={{ width: `${r2Usage.connected ? Math.max(4, r2Pct) : 0}%` }}
            />
          </div>
        </button>
      </div>

      {/* Row 2 — 2 Side-by-Side Feature Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left: Today's #1 Trending Video Spotlight */}
        <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 p-5 backdrop-blur-md">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-bold text-white">
                Today&apos;s #1 Trending Video
              </h2>
            </div>
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
              SPOTLIGHT
            </span>
          </div>

          {topTrendingSpotlight ? (
            <div className="flex flex-col gap-4 sm:flex-row">
              <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-black sm:w-52">
                <img
                  src={topTrendingSpotlight.thumbnail_url}
                  alt={topTrendingSpotlight.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-between">
                <div>
                  <h3 className="line-clamp-2 text-base font-bold text-white">
                    {topTrendingSpotlight.title}
                  </h3>
                  <div className="mt-2.5 flex flex-wrap gap-3 text-xs text-zinc-400">
                    <span className="inline-flex items-center gap-1 text-violet-300">
                      <Eye className="h-3.5 w-3.5" />
                      {topTrendingSpotlight.views_count.toLocaleString()} views
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <MousePointerClick className="h-3.5 w-3.5" />
                      {(topTrendingSpotlight.ad_clicks || 0).toLocaleString()} clicks
                    </span>
                  </div>
                </div>

                <a
                  href={`/video/${topTrendingSpotlight.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-black hover:bg-amber-400"
                >
                  Open Video
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          ) : (
            <p className="py-10 text-center text-xs text-zinc-500">
              No videos available yet.
            </p>
          )}
        </div>

        {/* Right: Hourly Clicks & Traffic Glowing Bar Chart */}
        <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 p-5 backdrop-blur-md">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-violet-400" />
              <h2 className="text-sm font-bold text-white">
                Hourly Clicks &amp; Traffic (24h)
              </h2>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-violet-400" />
                Views
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                Clicks
              </span>
            </div>
          </div>

          <div className="no-scrollbar overflow-x-auto">
            <div className="flex h-40 min-w-[320px] items-end justify-between gap-1.5 pt-4">
            {hourlyBuckets.map((bucket) => {
              const viewHeight = Math.max(4, Math.round((bucket.views / maxHourlyValue) * 100));
              const clickHeight = Math.max(4, Math.round((bucket.clicks / maxHourlyValue) * 100));
              return (
                <div
                  key={bucket.label}
                  className="group relative flex flex-1 flex-col items-center gap-1.5"
                >
                  {/* Hover Tooltip */}
                  <div className="pointer-events-none absolute -top-9 z-10 hidden whitespace-nowrap rounded-lg border border-white/10 bg-zinc-950 px-2 py-1 text-[10px] text-zinc-200 shadow-xl group-hover:block">
                    {bucket.label}: {bucket.views}v / {bucket.clicks}c
                  </div>

                  <div className="flex h-28 w-full items-end justify-center gap-0.5">
                    <div
                      className="w-1.5 rounded-t bg-violet-500/80 shadow-[0_0_8px_rgba(139,92,246,0.5)] transition-all"
                      style={{ height: `${viewHeight}%` }}
                    />
                    <div
                      className="w-1.5 rounded-t bg-amber-500/90 shadow-[0_0_8px_rgba(245,158,11,0.5)] transition-all"
                      style={{ height: `${clickHeight}%` }}
                    />
                  </div>
                  <span className="text-[9px] text-zinc-500">{bucket.label.slice(0, 2)}</span>
                </div>
              );
            })}
            </div>
          </div>
        </div>
      </div>

      {/* Row 3 — 3 Equal-Width Leaderboard Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* 1. Today's Hot Videos */}
        <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 p-5 backdrop-blur-md">
          <div className="mb-3 flex items-center gap-2">
            <Flame className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-bold text-white">Today&apos;s Hot Videos</h3>
          </div>
          <ul className="space-y-2.5">
            {todaysHotVideos.map((v, idx) => (
              <li
                key={v.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/5 bg-zinc-950/60 px-3 py-2 text-xs"
              >
                <span className="truncate font-medium text-zinc-200">
                  <span className="mr-2 font-bold text-amber-400">#{idx + 1}</span>
                  {v.title}
                </span>
                <span className="shrink-0 font-semibold text-violet-300">
                  {(views24hByVideo.get(v.id) ?? v.views_count).toLocaleString()} v
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* 2. Most Clicked */}
        <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 p-5 backdrop-blur-md">
          <div className="mb-3 flex items-center gap-2">
            <MousePointerClick className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Most Clicked</h3>
          </div>
          <ul className="space-y-2.5">
            {mostClickedVideos.map((v, idx) => (
              <li
                key={v.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/5 bg-zinc-950/60 px-3 py-2 text-xs"
              >
                <span className="truncate font-medium text-zinc-200">
                  <span className="mr-2 font-bold text-emerald-400">#{idx + 1}</span>
                  {v.title}
                </span>
                <span className="shrink-0 font-semibold text-emerald-300">
                  {(v.ad_clicks || 0).toLocaleString()} clicks
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* 3. Trending Now */}
        <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 p-5 backdrop-blur-md">
          <div className="mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-violet-400" />
            <h3 className="text-sm font-bold text-white">Trending Now</h3>
          </div>
          <ul className="space-y-3">
            {trendingVideos.map((v, idx) => {
              const score =
                (views24hByVideo.get(v.id) ?? 0) * 3 + v.views_count + (v.ad_clicks || 0) * 2;
              const pct = Math.max(8, Math.round((score / maxTrendScore) * 100));
              const rankLabel =
                idx === 0 ? '1st' : idx === 1 ? '2nd' : idx === 2 ? '3rd' : `${idx + 1}th`;
              return (
                <li key={v.id} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-zinc-200">
                      <span className="mr-2 font-bold text-amber-400">{rankLabel}</span>
                      {v.title}
                    </span>
                    <span className="shrink-0 text-[11px] text-zinc-400">{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-amber-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Views / Ad Clicks Breakdown Modal */}
      {breakdownModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4">
          <div className="flex max-h-[85vh] w-[94vw] max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#12141a] shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#12141a] px-4 py-3.5 sm:px-6 sm:py-4">
              <h3 className="text-base font-bold text-white sm:text-lg">
                {breakdownModal === 'views'
                  ? 'Per-Video Views Breakdown'
                  : 'Per-Video Ad Clicks Breakdown'}
              </h3>
              <button
                type="button"
                onClick={() => setBreakdownModal(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4 sm:p-6">
              {modalVideos.map((v, idx) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-zinc-950/70 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="w-6 shrink-0 font-bold text-amber-400">
                      #{idx + 1}
                    </span>
                    <img
                      src={v.thumbnail_url}
                      alt={v.title}
                      className="h-9 w-16 shrink-0 rounded object-cover"
                    />
                    <span className="truncate font-semibold text-white">{v.title}</span>
                  </div>
                  <span
                    className={`shrink-0 font-bold ${
                      breakdownModal === 'views' ? 'text-violet-300' : 'text-emerald-300'
                    }`}
                  >
                    {breakdownModal === 'views'
                      ? `${v.views_count.toLocaleString()} views`
                      : `${(v.ad_clicks || 0).toLocaleString()} clicks`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
