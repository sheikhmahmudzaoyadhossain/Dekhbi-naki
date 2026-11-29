import { ExternalLink, PlayCircle } from 'lucide-react';
import type { VideoType } from '../types/database';

interface VideoPlayerProps {
  url: string | null;
  videoType: VideoType;
  title: string;
  poster?: string;
}

export interface ParsedVideo {
  url: string;
  type: VideoType;
  isGoogleDrive: boolean;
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

/**
 * Converts Google Drive links (/file/d/<ID>/view, /open?id=<ID>, /uc?id=<ID>)
 * into /file/d/<ID>/preview for seamless in-player iframe embedding.
 */
export function parseVideoUrl(rawUrl: string, fallbackType: VideoType): ParsedVideo {
  const trimmed = rawUrl.trim();

  // Match drive.google.com/file/d/<ID>/...
  const fileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (fileMatch?.[1]) {
    return {
      url: `https://drive.google.com/file/d/${fileMatch[1]}/preview`,
      type: 'embed',
      isGoogleDrive: true,
    };
  }

  // Match drive.google.com/open?id=<ID> or drive.google.com/uc?id=<ID>
  const queryMatch = trimmed.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
  if (queryMatch?.[1]) {
    return {
      url: `https://drive.google.com/file/d/${queryMatch[1]}/preview`,
      type: 'embed',
      isGoogleDrive: true,
    };
  }

  if (fallbackType === 'direct' || (fallbackType === 'embed' && isDirectVideoFile(trimmed))) {
    return { url: trimmed, type: 'direct', isGoogleDrive: false };
  }

  return { url: trimmed, type: fallbackType, isGoogleDrive: false };
}

export function VideoPlayer({ url, videoType, title, poster }: VideoPlayerProps) {
  if (!url?.trim()) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#141418] p-6 text-center">
        <PlayCircle className="mb-2 h-10 w-10 text-zinc-600" />
        <p className="text-sm font-medium text-zinc-300">No video URL set.</p>
      </div>
    );
  }

  const parsed = parseVideoUrl(url, videoType);

  if (parsed.type === 'external') {
    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden bg-zinc-950 p-6 text-center"
      >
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
            href={parsed.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-bold text-black shadow-lg shadow-amber-500/25 transition-all hover:bg-amber-400"
          >
            <ExternalLink className="h-4 w-4" />
            Watch Video Now
          </a>
        </div>
      </div>
    );
  }

  if (parsed.type === 'direct') {
    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        className="relative aspect-video w-full overflow-hidden bg-black select-none"
      >
        <video
          key={parsed.url}
          src={parsed.url}
          poster={poster}
          controls
          playsInline
          controlsList="nodownload noplaybackrate"
          disablePictureInPicture
          onContextMenu={(e) => e.preventDefault()}
          className="h-full w-full object-contain"
        >
          Your browser does not support HTML5 video playback.
        </video>
      </div>
    );
  }

  // Embedded iframe (including Google Drive /preview) with top-right pop-out/download blocker
  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative aspect-video w-full overflow-hidden bg-black select-none"
    >
      {/* Transparent overlay blocking top-right pop-out / download button */}
      <div
        aria-hidden="true"
        onContextMenu={(e) => e.preventDefault()}
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: '64px',
          height: '64px',
          zIndex: 20,
        }}
      />
      <iframe
        key={parsed.url}
        src={parsed.url}
        title={title}
        allowFullScreen
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        className="h-full w-full border-0"
      />
    </div>
  );
}
