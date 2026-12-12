import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Lock, Play, Sparkles, Unlock, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { SubVideo, Video } from '../types/database';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import {
  HomepageNativeBanner,
  HomepageSideAndDisplayBanners,
  useActiveAds,
} from '../components/HomepageAds';
import {
  extractGoogleDriveFileId,
  isDirectVideoFile,
  VideoPlayer,
} from '../components/VideoPlayer';
import {
  parseDurationToSeconds,
  toBanglaDigits,
  useAdGate,
} from '../hooks/useAdGate';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { useAuth } from '../context/AuthContext';

export function isImageUrl(url: string): boolean {
  const trimmed = url.trim().toLowerCase();
  if (!trimmed) return false;
  const cleanPath = trimmed.split('?')[0].split('#')[0];

  if (/\.(jpg|jpeg|png|webp|gif|avif|bmp)$/i.test(cleanPath)) {
    return true;
  }

  if (cleanPath.includes('/thumbnails/')) {
    return true;
  }

  if (
    trimmed.includes('images.unsplash.com') ||
    trimmed.includes('i.imgur.com') ||
    trimmed.includes('i.ibb.co') ||
    trimmed.includes('pbs.twimg.com/media') ||
    /res\.cloudinary\.com\/[^/]+\/image\//.test(trimmed)
  ) {
    return true;
  }

  return false;
}

function withTimeFragment(url: string): string {
  return url.includes('#t=') ? url : `${url}#t=1`;
}

function SubVideoPreviewBackground({
  sub,
  onDurationDetected,
}: {
  sub: SubVideo;
  onDurationDetected?: (seconds: number) => void;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <div className="absolute inset-0 bg-black" />;
  }

  if (sub.thumbnail_url?.trim()) {
    return (
      <img
        src={sub.thumbnail_url}
        alt=""
        onError={() => setFailed(true)}
        className="h-full w-full object-cover opacity-85 transition-transform duration-500 group-hover:scale-105"
      />
    );
  }

  const driveId = extractGoogleDriveFileId(sub.video_url);
  if (driveId) {
    return (
      <img
        src={`https://drive.google.com/thumbnail?id=${driveId}&sz=w800`}
        alt=""
        onError={() => setFailed(true)}
        className="h-full w-full object-cover opacity-85 transition-transform duration-500 group-hover:scale-105"
      />
    );
  }

  if (sub.video_type === 'direct' || isDirectVideoFile(sub.video_url)) {
    return (
      <video
        src={withTimeFragment(sub.video_url)}
        preload="metadata"
        playsInline
        muted
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) onDurationDetected?.(d);
        }}
        onError={() => setFailed(true)}
        className="pointer-events-none h-full w-full object-cover opacity-85 transition-transform duration-500 group-hover:scale-105"
      />
    );
  }

  if (sub.video_url.toLowerCase().includes('blogger.com/video.g')) {
    return (
      <video
        src={withTimeFragment(`/api/proxy-media?url=${encodeURIComponent(sub.video_url)}`)}
        preload="metadata"
        playsInline
        muted
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) onDurationDetected?.(d);
        }}
        onError={() => setFailed(true)}
        className="pointer-events-none h-full w-full object-cover opacity-85 transition-transform duration-500 group-hover:scale-105"
      />
    );
  }

  return <div className="absolute inset-0 bg-black" />;
}

export function VideoDetailPage() {
  const { slug, id } = useParams<{ slug?: string; id?: string }>();
  const navigate = useNavigate();
  const [video, setVideo] = useState<Video | null>(null);
  const [subVideos, setSubVideos] = useState<SubVideo[]>([]);
  const [playingSubIds, setPlayingSubIds] = useState<Record<string, boolean>>({});
  const [detectedDurations, setDetectedDurations] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const viewLoggedRef = useRef<string | null>(null);

  const { isAdmin, authLoading } = useAuth();
  const { getGateStatus, triggerGate, cooldownSeconds, warningMessage } = useAdGate();
  const { savePosition } = useScrollRestoration(!loading);
  const { displayCodes } = useActiveAds();
  const [isXlDesktop, setIsXlDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1280px)');
    const onChange = (e: MediaQueryListEvent) => setIsXlDesktop(e.matches);
    setIsXlDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadVideo() {
      const lookup = (id ?? slug ?? '').trim();
      if (!lookup) return;
      setLoading(true);
      setPlayingSubIds({});

      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          lookup
        );
      const column = id && isUuid ? 'id' : 'slug';

      const { data: videoData, error } = await supabase
        .from('videos')
        .select('*')
        .eq(column, lookup)
        .maybeSingle();

      if (!active) return;

      if (error || !videoData) {
        setVideo(null);
        setSubVideos([]);
        setLoading(false);
        return;
      }

      const typedVideo = videoData as Video;
      setVideo(typedVideo);
      document.title = `${typedVideo.title} — Dekhbi Naki`;

      const { data: subsData } = await supabase
        .from('sub_videos')
        .select('*')
        .eq('video_id', typedVideo.id)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });

      if (!active) return;
      setSubVideos((subsData as SubVideo[]) ?? []);
      setLoading(false);
    }

    loadVideo();
    return () => {
      active = false;
    };
  }, [slug, id]);

  useEffect(() => {
    if (!video?.id || authLoading || isAdmin) return;
    if (viewLoggedRef.current === video.id) return;

    const sessionKey = `viewed_${video.id}`;
    try {
      if (sessionStorage.getItem(sessionKey)) {
        viewLoggedRef.current = video.id;
        return;
      }
    } catch {
      // Ignore storage access errors
    }

    viewLoggedRef.current = video.id;
    const videoId = video.id;

    (async () => {
      const { error: rpcError } = await supabase.rpc('increment_video_view', {
        p_video_id: videoId,
      });

      if (rpcError) {
        console.error('Failed to increment video view:', rpcError.message);
        return;
      }

      try {
        sessionStorage.setItem(sessionKey, '1');
      } catch {
        // Ignore storage errors
      }

      setVideo((prev) =>
        prev && prev.id === videoId
          ? { ...prev, views_count: (prev.views_count || 0) + 1 }
          : prev
      );
    })();
  }, [video?.id, authLoading, isAdmin]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const { imageParts, videoParts } = useMemo(() => {
    const imgs: SubVideo[] = [];
    const vids: SubVideo[] = [];
    for (const part of subVideos) {
      if (isImageUrl(part.video_url)) {
        imgs.push(part);
      } else {
        vids.push(part);
      }
    }
    return { imageParts: imgs, videoParts: vids };
  }, [subVideos]);

  const getEffectiveDurationSeconds = (sub: SubVideo): number | null => {
    return (
      detectedDurations[sub.id] ??
      parseDurationToSeconds(sub.duration) ??
      parseDurationToSeconds(video?.duration)
    );
  };

  const handleSubCardClick = (sub: SubVideo) => {
    if (!video) return;
    savePosition(sub.id);
    const durationSeconds = getEffectiveDurationSeconds(sub);
    const result = triggerGate({
      gateType: 'sub',
      targetId: sub.id,
      videoId: video.id,
      customAdLink: video.custom_ad_link,
      durationSeconds,
    });

    if (result.unlocked) {
      setPlayingSubIds((prev) => ({ ...prev, [sub.id]: true }));
    } else {
      setToastMessage(
        `অ্যাডটি রান করে ${toBanglaDigits(cooldownSeconds)} সেকেন্ড অপেক্ষা করুন, তারপর ফিরে আসুন।`
      );
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col bg-[#0a0a0c] text-zinc-100">
        <Header />
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
          <div className="aspect-video w-full animate-pulse rounded-3xl bg-[#141418]" />
          <div className="mt-6 h-48 w-full animate-pulse rounded-2xl bg-[#141418]" />
        </main>
        <Footer />
      </div>
    );
  }

  if (!video) {
    return (
      <div className="flex min-h-screen flex-col bg-[#0a0a0c] text-zinc-100">
        <Header />
        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-24 text-center">
          <h1 className="text-2xl font-bold text-white">Video Not Found</h1>
          <p className="mt-2 text-sm text-zinc-400">
            This video may have been removed or unpublished.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0a0a0c] text-zinc-100">
      <Header />

      {/* Symmetric Centered 3-Column Layout on xl:, Centered Single Column on < xl */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-2 py-4 sm:px-6 sm:py-8">
        <div className="mx-auto max-w-3xl xl:max-w-none xl:grid xl:grid-cols-[300px_minmax(0,760px)_300px] xl:items-start xl:justify-center xl:gap-6">
          {/* Left Sticky Sidebar (Banner #1 when 2+ banners exist, else spacer to keep video dead-center) */}
          <aside className="hidden xl:flex flex-col gap-4 sticky top-20">
            {isXlDesktop && displayCodes.length >= 2 ? (
              <HomepageSideAndDisplayBanners slotIndex={0} compact />
            ) : (
              <div aria-hidden="true" />
            )}
          </aside>

          {/* Center Column (Always Dead-Center): Cover, Image Parts, Video Parts & Native Banners */}
          <div className="min-w-0 w-full space-y-6">
            {/* 100% Clean Top Cover Image Card */}
            <div className="rounded-3xl bg-gradient-to-r from-teal-400 via-cyan-500 to-purple-500 p-[2px] shadow-[0_0_40px_rgba(45,212,191,0.18)]">
              <div className="relative aspect-video w-full overflow-hidden rounded-[22px] bg-black">
                <img
                  src={video.thumbnail_url}
                  alt={video.title}
                  className="h-full w-full bg-black object-contain"
                />
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  aria-label="Back to Home"
                  className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-zinc-200 ring-1 ring-white/20 backdrop-blur-md transition-colors hover:bg-black hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* 1. ALL Image Parts First (1-Ad Click-Gate per image for non-admins) */}
            {imageParts.length > 0 && (
              <div className="space-y-6">
                {imageParts.map((imgPart) => {
                  const imgStatus = getGateStatus('image', imgPart.id, video.custom_ad_link);
                  const unlocked = isAdmin || imgStatus.unlocked;

                  return (
                    <div
                      key={imgPart.id}
                      data-video-anchor={imgPart.id}
                      className="rounded-2xl bg-gradient-to-r from-teal-400 via-purple-500 to-fuchsia-500 p-[1.5px] shadow-[0_0_28px_rgba(45,212,191,0.16)]"
                    >
                      <div className="relative overflow-hidden rounded-[15px] bg-black">
                        {unlocked ? (
                          <img
                            src={imgPart.video_url}
                            alt=""
                            loading="lazy"
                            className="h-auto w-full bg-black object-contain"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              savePosition(imgPart.id);
                              triggerGate({
                                gateType: 'image',
                                targetId: imgPart.id,
                                videoId: video.id,
                                customAdLink: video.custom_ad_link,
                              });
                            }}
                            className="group relative block min-h-[240px] w-full overflow-hidden bg-black focus:outline-none"
                          >
                            <img
                              src={imgPart.video_url}
                              alt=""
                              loading="lazy"
                              className="pointer-events-none h-auto max-h-[460px] w-full scale-105 bg-black object-cover brightness-50 blur-xl select-none"
                            />
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/35">
                              <span className="inline-flex items-center gap-2 rounded-full bg-purple-600/90 px-5 py-2.5 text-xs font-bold text-white shadow-[0_0_30px_rgba(147,51,234,0.8)] ring-2 ring-purple-300/40 transition-transform group-hover:scale-105 group-hover:bg-purple-500 sm:text-sm">
                                <Lock className="h-4 w-4" />
                                Unlock Image (1 Ad)
                              </span>
                            </div>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Inline Ad-Gate Verification Warning / Status */}
            {warningMessage && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-center text-xs font-semibold text-amber-300 sm:text-sm">
                {warningMessage}
              </div>
            )}

            {/* 2. ALL Video Parts Below with Click-Gate & In-Page Player */}
            {videoParts.length === 0 && imageParts.length === 0 ? (
              <>
                <div className="rounded-2xl border border-white/10 bg-[#141418] py-12 text-center text-sm text-zinc-500">
                  No video parts added yet.
                </div>
                {!isXlDesktop && <HomepageSideAndDisplayBanners slotIndex={0} compact />}
                {!isXlDesktop && <HomepageSideAndDisplayBanners fromIndex={1} compact />}
              </>
            ) : (
              videoParts.length > 0 ? (
                <>
                  <div className="space-y-6">
                    {videoParts.map((sub, idx) => {
                      const durationSeconds = getEffectiveDurationSeconds(sub);
                      const status = getGateStatus(
                        'sub',
                        sub.id,
                        video.custom_ad_link,
                        durationSeconds
                      );
                      const isPlaying = Boolean(playingSubIds[sub.id]);

                      return (
                        <div key={sub.id} data-video-anchor={sub.id} className="space-y-4">
                          <div
                            className={`rounded-2xl p-[1.5px] transition-all duration-300 ${
                              status.unlocked
                                ? 'bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-500 shadow-[0_0_28px_rgba(16,185,129,0.2)]'
                                : 'bg-gradient-to-r from-teal-400 via-purple-500 to-fuchsia-500 shadow-[0_0_28px_rgba(168,85,247,0.2)]'
                            }`}
                          >
                            <div className="overflow-hidden rounded-[15px] bg-black">
                              {isPlaying ? (
                                <VideoPlayer
                                  url={sub.video_url}
                                  videoType={sub.video_type}
                                  title={sub.title}
                                />
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSubCardClick(sub)}
                                  className="group relative block aspect-video w-full overflow-hidden bg-black text-left focus:outline-none"
                                >
                                  <SubVideoPreviewBackground
                                    sub={sub}
                                    onDurationDetected={(sec) =>
                                      setDetectedDurations((prev) =>
                                        prev[sub.id] === sec ? prev : { ...prev, [sub.id]: sec }
                                      )
                                    }
                                  />
                                  <div className="absolute inset-0 bg-black/40 transition-colors group-hover:bg-black/30" />

                                  {/* Center Glowing Purple Play Button + "Tap to play." Dark Pill */}
                                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-purple-600 text-white shadow-[0_0_35px_rgba(147,51,234,0.9)] ring-2 ring-purple-300/40 transition-transform group-hover:scale-110 group-hover:bg-purple-500">
                                      <Play className="ml-0.5 h-7 w-7 fill-current" />
                                    </span>
                                    <span className="rounded-full bg-black/80 px-4 py-1 text-xs font-semibold text-zinc-100 ring-1 ring-white/15 backdrop-blur-md">
                                      Tap to play.
                                    </span>
                                  </div>
                                </button>
                              )}

                              {/* Bottom Status Bar */}
                              <button
                                type="button"
                                onClick={() => handleSubCardClick(sub)}
                                className={`flex w-full flex-col items-center justify-center gap-1 px-4 py-3 text-center transition-colors ${
                                  status.unlocked
                                    ? 'border-t border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20'
                                    : 'border-t border-purple-500/30 bg-[#141418] text-amber-300 hover:bg-purple-500/15'
                                }`}
                              >
                                {status.unlocked ? (
                                  <span className="inline-flex items-center gap-2 text-xs font-bold sm:text-sm">
                                    <Unlock className="h-4 w-4 text-emerald-400" />
                                    <span>ভিডিওটি আনলক হয়েছে — এখন দেখুন</span>
                                  </span>
                                ) : (
                                  <>
                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 sm:text-sm">
                                      <Lock className="h-4 w-4 shrink-0 text-amber-400" />
                                      <span>
                                        লক করা আছে • আনলক করতে{' '}
                                        {toBanglaDigits(status.clicksRequired)}টি অ্যাড ক্লিক করুন (বাকি:{' '}
                                        {toBanglaDigits(status.remainingClicks)})
                                      </span>
                                    </span>
                                    <span className="text-[11px] font-medium text-zinc-400 sm:text-xs">
                                      অ্যাডটি রান করে {toBanglaDigits(cooldownSeconds)} সেকেন্ড অপেক্ষা
                                      করুন, তারপর ফিরে আসুন।
                                    </span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Mobile/Tablet: Display Banner #1 immediately below the first video player & lock bar */}
                          {!isXlDesktop && idx === 0 && (
                            <HomepageSideAndDisplayBanners slotIndex={0} compact />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Mobile/Tablet: Display Banner #2+ below the sub-video parts list */}
                  {!isXlDesktop && <HomepageSideAndDisplayBanners fromIndex={1} compact />}
                </>
              ) : (
                <>
                  {!isXlDesktop && <HomepageSideAndDisplayBanners slotIndex={0} compact />}
                  {!isXlDesktop && <HomepageSideAndDisplayBanners fromIndex={1} compact />}
                </>
              )
            )}

            {/* Native Banner #1 below sub-video parts */}
            <HomepageNativeBanner slotIndex={0} compact />

            {/* Additional Native Banners (#2+) at bottom with generous spacing */}
            <HomepageNativeBanner fromIndex={1} compact />
          </div>

          {/* Right Sticky Sidebar (Banner #2+ when 2+ banners exist, or Banner #1 when only 1 exists) */}
          <aside className="hidden xl:flex flex-col gap-4 sticky top-20">
            {isXlDesktop && displayCodes.length >= 2 ? (
              <HomepageSideAndDisplayBanners fromIndex={1} compact />
            ) : isXlDesktop && displayCodes.length === 1 ? (
              <HomepageSideAndDisplayBanners slotIndex={0} compact />
            ) : null}
          </aside>
        </div>
      </main>

      <Footer />

      {(warningMessage || toastMessage) && (
        <div className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-amber-500/40 bg-[#141418]/95 px-4 py-3 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur-md">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{warningMessage || toastMessage}</span>
        </div>
      )}
    </div>
  );
}
