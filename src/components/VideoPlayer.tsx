import { ExternalLink, PlayCircle } from 'lucide-react';
import type { VideoType } from '../types/database';

interface VideoPlayerProps {
  url: string | null;
  videoType: VideoType;
  title: string;
  poster?: string;
}

function isDirectVideoFile(url: string): boolean {
  const lower = url.toLowerCase().split('?')[0];
  return (
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.ogg') ||
    lower.endsWith('.m3u8')
  );
}

export function VideoPlayer({ url, videoType, title, poster }: VideoPlayerProps) {
  if (!url?.trim()) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-[#18181b] p-6 text-center">
        <PlayCircle className="mb-2 h-10 w-10 text-zinc-600" />
        <p className="text-sm font-medium text-zinc-300">
          No main stream URL set for this post.
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          Select one of the parts / sub-videos below to watch.
        </p>
      </div>
    );
  }

  const trimmedUrl = url.trim();
  const effectiveType: VideoType =
    videoType === 'direct' || (videoType === 'embed' && isDirectVideoFile(trimmedUrl))
      ? 'direct'
      : videoType;

  if (effectiveType === 'external') {
    return (
      <div className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-center">
        {poster && (
          <img
            src={poster}
            alt={title}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 blur-sm"
          />
        )}
        <div className="relative z-10 flex max-w-md flex-col items-center">
          <h3 className="text-lg font-semibold text-white">{title}</h3>
          <p className="mt-1.5 text-sm text-zinc-300">
            This video is hosted on an external player.
          </p>
          <a
            href={trimmedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-rose-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-rose-500/25 transition-all hover:bg-rose-600"
          >
            <ExternalLink className="h-4 w-4" />
            Watch Video Now
          </a>
        </div>
      </div>
    );
  }

  if (effectiveType === 'direct') {
    return (
      <div className="aspect-video w-full overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-2xl">
        <video
          key={trimmedUrl}
          src={trimmedUrl}
          poster={poster}
          controls
          playsInline
          className="h-full w-full object-contain"
        >
          Your browser does not support HTML5 video playback.
        </video>
      </div>
    );
  }

  // Default: iframe embed
  return (
    <div className="aspect-video w-full overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-2xl">
      <iframe
        key={trimmedUrl}
        src={trimmedUrl}
        title={title}
        allowFullScreen
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        className="h-full w-full border-0"
      />
    </div>
  );
}
