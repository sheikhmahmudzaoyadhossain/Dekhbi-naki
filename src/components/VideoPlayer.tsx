import { useEffect, useState } from 'react';
import { PlayCircle } from 'lucide-react';
import { CustomVideoPlayer } from './CustomVideoPlayer';
import type { VideoType } from '../types/database';

interface VideoPlayerProps {
  url: string | null;
  videoType: VideoType;
  title: string;
  poster?: string;
}

export interface ParsedVideo {
  url: string;
  type: 'direct' | 'embed';
  isGoogleDrive: boolean;
  isBlogger: boolean;
}

export function isDirectVideoFile(url: string): boolean {
  const lower = url.toLowerCase().split('?')[0].split('#')[0];
  return (
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.ogg') ||
    lower.endsWith('.m3u8')
  );
}

export function isBloggerEmbedUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return lower.includes('blogger.com/video.g') || lower.includes('blogspot.com');
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  const fileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (fileMatch?.[1]) return fileMatch[1];

  const queryMatch = trimmed.match(
    /drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i
  );
  if (queryMatch?.[1]) return queryMatch[1];

  return null;
}

/**
 * Normalizes any video URL for strict in-page playback:
 * - Google Drive links -> /file/d/<ID>/preview iframe
 * - Direct video files (or videoType === 'direct') -> CustomVideoPlayer
 * - Blogger embed links -> proxied through /api/proxy-media into CustomVideoPlayer (with iframe fallback)
 * - Any other external website link -> in-page <iframe>
 */
export function parseVideoUrl(rawUrl: string, fallbackType: VideoType): ParsedVideo {
  const trimmed = rawUrl.trim();

  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return {
      url: `https://drive.google.com/file/d/${driveId}/preview`,
      type: 'embed',
      isGoogleDrive: true,
      isBlogger: false,
    };
  }

  if (fallbackType === 'direct' || isDirectVideoFile(trimmed)) {
    return {
      url: trimmed,
      type: 'direct',
      isGoogleDrive: false,
      isBlogger: false,
    };
  }

  return {
    url: trimmed,
    type: 'embed',
    isGoogleDrive: false,
    isBlogger: isBloggerEmbedUrl(trimmed),
  };
}

export function VideoPlayer({ url, videoType, title, poster }: VideoPlayerProps) {
  const [proxyFailed, setProxyFailed] = useState(false);

  useEffect(() => {
    setProxyFailed(false);
  }, [url]);

  const trimmed = url?.trim() ?? '';
  if (!trimmed) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center bg-black p-6 text-center">
        <PlayCircle className="mb-2 h-10 w-10 text-zinc-600" />
        <p className="text-sm font-medium text-zinc-300">No video URL set.</p>
      </div>
    );
  }

  // Never redirect to t.me or prompt "Open in Telegram" for unresolved tg:// references
  if (/^(tg:\/\/|https?:\/\/(?:www\.)?(?:t\.me|telegram\.me)\/)/i.test(trimmed)) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center bg-black p-6 text-center">
        <PlayCircle className="mb-2 h-10 w-10 text-amber-400/70" />
        <p className="text-sm font-semibold text-zinc-200">
          Video stream is being prepared for in-page playback.
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          Direct playback is required on the website without leaving the player.
        </p>
      </div>
    );
  }

  const parsed = parseVideoUrl(trimmed, videoType);

  if (parsed.type === 'direct') {
    return <CustomVideoPlayer src={parsed.url} poster={poster} />;
  }

  if (parsed.isBlogger && !proxyFailed) {
    return (
      <CustomVideoPlayer
        src={`/api/proxy-media?url=${encodeURIComponent(parsed.url)}`}
        poster={poster}
        onError={() => setProxyFailed(true)}
      />
    );
  }

  // Embedded iframe (Google Drive /preview, Blogger fallback, or other external website video link)
  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative aspect-video w-full overflow-hidden bg-black select-none"
    >
      {/* Transparent overlay blocking top-right pop-out / download button */}
      {parsed.isGoogleDrive && (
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
      )}
      <iframe
        key={parsed.url}
        src={parsed.url}
        title={title}
        allowFullScreen
        referrerPolicy="no-referrer"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        className="h-full w-full border-0"
      />
    </div>
  );
}
