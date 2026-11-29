import { Eye, Layers, Lock, Play, Unlock } from 'lucide-react';
import type { VideoWithSubCount } from '../types/database';

interface VideoCardProps {
  video: VideoWithSubCount;
  isUnlocked: boolean;
  clicksDone: number;
  clicksRequired: number;
  onCardClick: (video: VideoWithSubCount) => void;
}

export function VideoCard({
  video,
  isUnlocked,
  clicksDone,
  clicksRequired,
  onCardClick,
}: VideoCardProps) {
  const subCount = video.sub_videos?.[0]?.count ?? 0;

  return (
    <button
      type="button"
      onClick={() => onCardClick(video)}
      className="group flex flex-col overflow-hidden rounded-xl border border-zinc-800/90 bg-[#18181b] text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-rose-500/40 hover:shadow-xl hover:shadow-rose-500/5 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
    >
      {/* 16:9 Thumbnail */}
      <div className="relative aspect-video w-full overflow-hidden bg-zinc-900">
        <img
          src={video.thumbnail_url}
          alt={video.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />

        {/* Subtle gradient overlay */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />

        {/* Center Play Icon on Hover */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/90 text-white shadow-lg shadow-rose-500/30 backdrop-blur-sm">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </div>
        </div>

        {/* Top-left Category Badge */}
        <span className="absolute left-2.5 top-2.5 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-medium text-zinc-200 backdrop-blur-sm">
          {video.category}
        </span>

        {/* Top-right Gate Status Badge */}
        {clicksRequired > 0 && (
          <span
            className={`absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium backdrop-blur-sm ${
              isUnlocked
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                : 'bg-black/70 text-amber-300 ring-1 ring-amber-500/30'
            }`}
          >
            {isUnlocked ? (
              <>
                <Unlock className="h-3 w-3" />
                Unlocked
              </>
            ) : (
              <>
                <Lock className="h-3 w-3" />
                {clicksDone}/{clicksRequired}
              </>
            )}
          </span>
        )}

        {/* Bottom-right Parts / Sub-videos count */}
        {subCount > 0 && (
          <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-black/80 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
            <Layers className="h-3 w-3 text-rose-400" />
            {subCount} {subCount === 1 ? 'Part' : 'Parts'}
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col justify-between p-3.5">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-zinc-100 transition-colors group-hover:text-rose-400 sm:text-base">
          {video.title}
        </h3>

        <div className="mt-2.5 flex items-center justify-between text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <Eye className="h-3.5 w-3.5 text-zinc-500" />
            {video.views_count.toLocaleString()} views
          </span>
          <span className="text-[11px] text-zinc-500">
            {new Date(video.created_at).toLocaleDateString()}
          </span>
        </div>
      </div>
    </button>
  );
}
