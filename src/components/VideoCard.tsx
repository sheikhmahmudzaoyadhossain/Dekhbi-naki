import { Clock, Eye, Layers, Lock, Play, Unlock } from 'lucide-react';
import type { VideoWithSubCount } from '../types/database';

interface VideoCardProps {
  video: VideoWithSubCount;
  isUnlocked: boolean;
  clicksDone: number;
  clicksRequired: number;
  badgeLabel?: 'VIDEO' | 'NEW';
  onCardClick: (video: VideoWithSubCount) => void;
}

export function VideoCard({
  video,
  isUnlocked,
  clicksDone,
  clicksRequired,
  badgeLabel = 'VIDEO',
  onCardClick,
}: VideoCardProps) {
  const subCount = video.sub_videos?.[0]?.count ?? 0;

  return (
    <button
      type="button"
      onClick={() => onCardClick(video)}
      className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#141418] text-left transition-all duration-300 hover:-translate-y-1 hover:border-amber-500/50 hover:shadow-[0_10px_30px_rgba(245,158,11,0.12)] focus:outline-none focus:ring-2 focus:ring-amber-500/40"
    >
      {/* 16:9 Thumbnail */}
      <div className="relative aspect-video w-full overflow-hidden bg-zinc-950">
        <img
          src={video.thumbnail_url}
          alt={video.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />

        {/* Cinematic vignette */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141418]/90 via-transparent to-black/30" />

        {/* Center Play Icon on Hover */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-500 text-black shadow-[0_0_25px_rgba(245,158,11,0.6)]">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </div>
        </div>

        {/* Top-left VIDEO / NEW badge */}
        <span
          className={`absolute left-2 top-2 rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase backdrop-blur-md ${
            badgeLabel === 'NEW'
              ? 'bg-amber-500 text-black shadow-sm shadow-amber-500/40'
              : 'bg-black/70 text-zinc-200 ring-1 ring-white/15'
          }`}
        >
          {badgeLabel}
        </span>

        {/* Top-right Gate Status Badge */}
        {clicksRequired > 0 && (
          <span
            className={`absolute right-2 top-2 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold backdrop-blur-md ${
              isUnlocked
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                : 'bg-black/75 text-amber-300 ring-1 ring-amber-500/35'
            }`}
          >
            {isUnlocked ? (
              <>
                <Unlock className="h-2.5 w-2.5" />
                <span className="hidden sm:inline">Unlocked</span>
              </>
            ) : (
              <>
                <Lock className="h-2.5 w-2.5" />
                {clicksDone}/{clicksRequired}
              </>
            )}
          </span>
        )}

        {/* Bottom-left Parts count */}
        {subCount > 0 && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-200 backdrop-blur-md">
            <Layers className="h-2.5 w-2.5 text-amber-400" />
            {subCount} {subCount === 1 ? 'Part' : 'Parts'}
          </span>
        )}

        {/* Bottom-right Duration Badge */}
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-100 backdrop-blur-md">
          <Clock className="h-2.5 w-2.5 text-amber-400" />
          {video.duration || '05:00'}
        </span>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col justify-between p-3">
        <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-zinc-100 transition-colors group-hover:text-amber-400 sm:text-sm">
          {video.title}
        </h3>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-400">
          <span className="truncate text-amber-400/90 font-medium">{video.category}</span>
          <span className="inline-flex shrink-0 items-center gap-1 text-zinc-400">
            <Eye className="h-3 w-3 text-zinc-500" />
            {video.views_count.toLocaleString()}
          </span>
        </div>
      </div>
    </button>
  );
}
