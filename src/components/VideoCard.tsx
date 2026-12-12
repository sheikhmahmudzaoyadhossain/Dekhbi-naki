import { useEffect, useState } from 'react';
import { Eye, Play } from 'lucide-react';
import { isDirectVideoFile } from './VideoPlayer';
import type { VideoWithSubCount } from '../types/database';

interface VideoCardProps {
  video: VideoWithSubCount;
  variant?: 'fresh' | 'trending';
  onCardClick: (video: VideoWithSubCount) => void;
}

export function getViralScore(video: {
  views_count?: number | null;
  ad_clicks?: number | null;
}): number {
  return (video.views_count || 0) + (video.ad_clicks || 0) * 3;
}

export function formatMonthYear(dateStr: string): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';
  const month = date.toLocaleString('en-US', { month: 'short' });
  const year = date.getFullYear();
  return `${month} • ${year}`;
}

export function formatCompactViews(views: number): string {
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(views);
}

function withTimeFragment(url: string): string {
  return url.includes('#t=') ? url : `${url}#t=1`;
}

export function VideoCard({
  video,
  variant = 'trending',
  onCardClick,
}: VideoCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [video.thumbnail_url]);

  const hasThumb = Boolean(video.thumbnail_url?.trim()) && !imgFailed;
  const firstDirectSub = video.sub_videos?.find(
    (s) =>
      s.video_url &&
      (s.video_type === 'direct' || isDirectVideoFile(s.video_url))
  );

  return (
    <button
      type="button"
      data-video-anchor={video.id}
      onClick={() => onCardClick(video)}
      className="group flex w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#141418] text-left transition-all duration-300 hover:-translate-y-1 hover:border-amber-500/50 hover:shadow-[0_10px_30px_rgba(245,158,11,0.12)] focus:outline-none focus:ring-2 focus:ring-amber-500/40"
    >
      {/* 16:9 Thumbnail or Direct Video Frame Fallback */}
      <div className="relative aspect-video w-full overflow-hidden bg-zinc-950">
        {hasThumb ? (
          <img
            src={video.thumbnail_url}
            alt={video.title}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : firstDirectSub?.video_url ? (
          <video
            src={withTimeFragment(firstDirectSub.video_url)}
            preload="metadata"
            muted
            playsInline
            className="pointer-events-none h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="h-full w-full bg-zinc-950" />
        )}

        {/* Subtle gradient */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141418]/75 via-transparent to-black/20" />

        {/* Center Play Icon on Hover */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-500 text-black shadow-[0_0_25px_rgba(245,158,11,0.6)]">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </div>
        </div>

        {/* Trending variant: small orange/red VIDEO badge in top-left */}
        {variant === 'trending' && (
          <span className="absolute left-2 top-2 rounded-md bg-gradient-to-r from-orange-500 to-rose-500 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white uppercase shadow-sm">
            VIDEO
          </span>
        )}

        {/* Fresh variant: small views pill in bottom-right */}
        {variant === 'fresh' && (
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-zinc-100 backdrop-blur-md">
            <Eye className="h-3 w-3 text-amber-400" />
            {formatCompactViews(video.views_count)}
          </span>
        )}
      </div>

      {/* Card Body: ONLY Title and Month • Year */}
      <div className="flex flex-1 flex-col justify-between p-3">
        <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-zinc-100 transition-colors group-hover:text-amber-400 sm:text-sm">
          {video.title}
        </h3>

        <p className="mt-2 text-[11px] font-medium text-zinc-400">
          {formatMonthYear(video.created_at)}
        </p>
      </div>
    </button>
  );
}
