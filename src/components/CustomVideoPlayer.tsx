import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface CustomVideoPlayerProps {
  src: string;
  poster?: string;
  onError?: () => void;
}

const SPEED_OPTIONS = [
  { label: '0.5x', value: 0.5 },
  { label: '0.75x', value: 0.75 },
  { label: '1x (Normal)', value: 1 },
  { label: '1.25x', value: 1.25 },
  { label: '1.5x', value: 1.5 },
  { label: '2x', value: 2 },
];

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function CustomVideoPlayer({ src, poster, onError }: CustomVideoPlayerProps) {
  const playerId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [qualityLabel, setQualityLabel] = useState('Auto (HD)');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [seekFeedback, setSeekFeedback] = useState<'left' | 'right' | null>(null);

  const scheduleHide = useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (!isPlaying || settingsOpen || isDragging) {
      setControlsVisible(true);
      return;
    }
    hideTimerRef.current = setTimeout(() => {
      setControlsVisible(false);
    }, 3000);
  }, [isPlaying, settingsOpen, isDragging]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  useEffect(() => {
    scheduleHide();
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [scheduleHide]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const onOtherPlay = (e: Event) => {
      const detail = (e as CustomEvent<{ playerId?: string }>).detail;
      if (detail?.playerId && detail.playerId !== playerId) {
        videoRef.current?.pause();
      }
    };
    window.addEventListener('dekhbi:video-play', onOtherPlay);
    return () => window.removeEventListener('dekhbi:video-play', onOtherPlay);
  }, [playerId]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) {
      void v.play();
    } else {
      v.pause();
    }
    revealControls();
  }, [revealControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v) return;
      const maxDur = Number.isFinite(v.duration) ? v.duration : duration;
      v.currentTime = Math.max(0, Math.min(maxDur || 0, v.currentTime + delta));
      setCurrentTime(v.currentTime);
      setSeekFeedback(delta < 0 ? 'left' : 'right');
      setTimeout(() => setSeekFeedback(null), 600);
      revealControls();
    },
    [duration, revealControls]
  );

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const nextMuted = !v.muted;
    v.muted = nextMuted;
    setIsMuted(nextMuted);
    revealControls();
  }, [revealControls]);

  const handleVolumeChange = (nextVol: number) => {
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.max(0, Math.min(1, nextVol));
    v.volume = clamped;
    v.muted = clamped === 0;
    setVolume(clamped);
    setIsMuted(clamped === 0);
    revealControls();
  };

  const handleSpeedSelect = (rate: number) => {
    const v = videoRef.current;
    if (v) v.playbackRate = rate;
    setPlaybackRate(rate);
    setSettingsOpen(false);
    revealControls();
  };

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
    revealControls();
  }, [revealControls]);

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const bar = progressRef.current;
      const v = videoRef.current;
      if (!bar || !v || !duration) return;
      const rect = bar.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const targetTime = ratio * duration;
      v.currentTime = targetTime;
      setCurrentTime(targetTime);
    },
    [duration]
  );

  const handleVideoSurfaceTap = (e: React.MouseEvent<HTMLDivElement>) => {
    // Ignore clicks on controls bar or settings popover
    if ((e.target as HTMLElement).closest('[data-player-ui="true"]')) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const side: 'left' | 'right' =
      e.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
    const now = Date.now();

    if (
      lastTapRef.current &&
      now - lastTapRef.current.time < 280 &&
      lastTapRef.current.side === side
    ) {
      lastTapRef.current = null;
      seekBy(side === 'left' ? -10 : 10);
      return;
    }

    lastTapRef.current = { time: now, side };
    togglePlay();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === ' ' || e.key === 'k') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      seekBy(-10);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      seekBy(10);
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      toggleFullscreen();
    } else if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      toggleMute();
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseMove={revealControls}
      onTouchStart={revealControls}
      onMouseLeave={() => {
        if (isPlaying && !settingsOpen && !isDragging) setControlsVisible(false);
      }}
      onClick={handleVideoSurfaceTap}
      onContextMenu={(e) => e.preventDefault()}
      className="group/player relative aspect-video w-full overflow-hidden bg-black outline-none select-none"
    >
      <video
        ref={videoRef}
        key={src}
        src={src}
        poster={poster}
        autoPlay
        playsInline
        controlsList="nodownload noplaybackrate"
        disablePictureInPicture
        onContextMenu={(e) => e.preventDefault()}
        onError={onError}
        onPlay={() => {
          setIsPlaying(true);
          window.dispatchEvent(
            new CustomEvent('dekhbi:video-play', { detail: { playerId } })
          );
          document.querySelectorAll('video').forEach((el) => {
            if (el !== videoRef.current && !el.paused) {
              el.pause();
            }
          });
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setControlsVisible(true);
        }}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setDuration(Number.isFinite(v.duration) ? v.duration : 0);
          v.playbackRate = playbackRate;
          if (v.videoHeight > 0) {
            setQualityLabel(`Auto (${v.videoHeight}p)`);
          }
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (!isDragging) setCurrentTime(v.currentTime);
          if (v.buffered.length > 0) {
            setBufferedEnd(v.buffered.end(v.buffered.length - 1));
          }
        }}
        className="h-full w-full object-contain"
      />

      {/* Double-tap Seek Feedback Badges */}
      {seekFeedback === 'left' && (
        <div className="pointer-events-none absolute left-8 top-1/2 -translate-y-1/2 rounded-full bg-black/75 px-4 py-2 text-xs font-bold text-amber-400 ring-1 ring-amber-500/40 backdrop-blur-md">
          -10s
        </div>
      )}
      {seekFeedback === 'right' && (
        <div className="pointer-events-none absolute right-8 top-1/2 -translate-y-1/2 rounded-full bg-black/75 px-4 py-2 text-xs font-bold text-amber-400 ring-1 ring-amber-500/40 backdrop-blur-md">
          +10s
        </div>
      )}

      {/* Center Play/Pause Button (shown when paused or controls visible) */}
      {!isPlaying && (
        <button
          type="button"
          data-player-ui="true"
          onClick={togglePlay}
          aria-label="Play video"
          className="absolute left-1/2 top-1/2 z-10 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-amber-500 text-black shadow-[0_0_30px_rgba(245,158,11,0.65)] transition-transform hover:scale-105"
        >
          <Play className="ml-0.5 h-7 w-7 fill-current" />
        </button>
      )}

      {/* Bottom Controls Overlay */}
      <div
        data-player-ui="true"
        className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-3 pb-3 pt-10 transition-opacity duration-300 sm:px-4 ${
          controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {/* Draggable Progress / Seek Bar */}
        <div
          ref={progressRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setIsDragging(true);
            seekFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!isDragging) return;
            seekFromClientX(e.clientX);
          }}
          onPointerUp={(e) => {
            if (!isDragging) return;
            seekFromClientX(e.clientX);
            setIsDragging(false);
            scheduleHide();
          }}
          className="group/bar relative mb-2.5 flex h-4 cursor-pointer items-center"
        >
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/20 transition-all group-hover/bar:h-2">
            {/* Buffered */}
            <div
              className="absolute inset-y-0 left-0 bg-white/30"
              style={{ width: `${bufferedPct}%` }}
            />
            {/* Played */}
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.8)]"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {/* Scrubber Thumb */}
          <div
            className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.9)] transition-transform group-hover/bar:scale-125"
            style={{ left: `${progressPct}%` }}
          />
        </div>

        {/* Control Buttons Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {/* Play / Pause */}
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/10 hover:text-amber-400 sm:h-8 sm:w-8"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
            </button>

            {/* -10s */}
            <button
              type="button"
              onClick={() => seekBy(-10)}
              aria-label="Skip backward 10 seconds"
              className="inline-flex h-10 items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-zinc-200 transition-colors hover:bg-white/10 hover:text-amber-400 sm:h-8 sm:px-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">10s</span>
            </button>

            {/* +10s */}
            <button
              type="button"
              onClick={() => seekBy(10)}
              aria-label="Skip forward 10 seconds"
              className="inline-flex h-10 items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-zinc-200 transition-colors hover:bg-white/10 hover:text-amber-400 sm:h-8 sm:px-1.5"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">10s</span>
            </button>

            {/* Volume */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/10 hover:text-amber-400 sm:h-8 sm:w-8"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-zinc-400" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                className="hidden h-1 w-16 cursor-pointer accent-amber-500 sm:block"
              />
            </div>

            {/* Time Display */}
            <span className="ml-1 font-mono text-[11px] font-medium text-zinc-300">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          {/* Right: Settings Gear & Fullscreen */}
          <div className="relative flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setSettingsOpen((v) => !v);
                revealControls();
              }}
              aria-label="Player settings"
              className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-white/10 sm:h-8 sm:w-8 ${
                settingsOpen ? 'text-amber-400' : 'text-white'
              }`}
            >
              <Settings className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/10 hover:text-amber-400 sm:h-8 sm:w-8"
            >
              {isFullscreen ? (
                <Minimize className="h-4 w-4" />
              ) : (
                <Maximize className="h-4 w-4" />
              )}
            </button>

            {/* Settings Popover (Playback Speed & Quality ONLY) */}
            {settingsOpen && (
              <div className="absolute bottom-12 right-0 z-30 max-h-[52vh] w-52 overflow-y-auto rounded-xl border border-white/10 bg-[#12141a]/95 p-3 text-xs shadow-2xl backdrop-blur-xl">
                <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-semibold text-zinc-400">Quality</span>
                  <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-bold text-amber-400">
                    {qualityLabel}
                  </span>
                </div>

                <div>
                  <p className="mb-1.5 font-semibold text-zinc-400">Playback Speed</p>
                  <div className="grid grid-cols-2 gap-1">
                    {SPEED_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleSpeedSelect(opt.value)}
                        className={`rounded-lg px-2 py-1 text-left text-[11px] font-semibold transition-colors ${
                          playbackRate === opt.value
                            ? 'bg-amber-500 text-black'
                            : 'bg-white/5 text-zinc-200 hover:bg-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
