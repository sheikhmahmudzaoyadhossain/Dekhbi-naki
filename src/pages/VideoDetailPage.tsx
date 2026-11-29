import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Lock, Play, Sparkles, Unlock, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { SubVideo, Video } from '../types/database';
import { Header } from '../components/Header';
import {
  extractGoogleDriveFileId,
  isDirectVideoFile,
  VideoPlayer,
} from '../components/VideoPlayer';
import { useAdGate } from '../hooks/useAdGate';

function SubVideoPreviewBackground({ sub }: { sub: SubVideo }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <div className="absolute inset-0 bg-black" />;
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
        src={`${sub.video_url}#t=0.5`}
        preload="metadata"
        playsInline
        muted
        onError={() => setFailed(true)}
        className="h-full w-full object-cover opacity-85 transition-transform duration-500 group-hover:scale-105"
      />
    );
  }

  return <div className="absolute inset-0 bg-black" />;
}

export function VideoDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [video, setVideo] = useState<Video | null>(null);
  const [subVideos, setSubVideos] = useState<SubVideo[]>([]);
  const [playingSubIds, setPlayingSubIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const viewLoggedRef = useRef<string | null>(null);

  const { getGateStatus, triggerGate } = useAdGate();

  useEffect(() => {
    let active = true;
    async function loadVideo() {
      if (!slug) return;
      setLoading(true);
      setPlayingSubIds({});

      const { data: videoData, error } = await supabase
        .from('videos')
        .select('*')
        .eq('slug', slug)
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

      const { data: subsData } = await supabase
        .from('sub_videos')
        .select('*')
        .eq('video_id', typedVideo.id)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });

      if (!active) return;
      setSubVideos((subsData as SubVideo[]) ?? []);
      setLoading(false);

      if (viewLoggedRef.current !== typedVideo.id) {
        viewLoggedRef.current = typedVideo.id;
        void supabase.rpc('increment_video_views', {
          target_video_id: typedVideo.id,
        });
      }
    }

    loadVideo();
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const handleSubCardClick = (sub: SubVideo) => {
    if (!video) return;
    const result = triggerGate({
      gateType: 'sub',
      targetId: sub.id,
      videoId: video.id,
      customAdLink: video.custom_ad_link,
    });

    if (result.unlocked) {
      // Always play strictly in-page (never open a new tab once unlocked)
      setPlayingSubIds((prev) => ({ ...prev, [sub.id]: true }));
    } else {
      const remaining = Math.max(0, result.clicksRequired - result.clicksDone);
      setToastMessage(
        remaining === 0
          ? 'আনলক হয়েছে! এখন আবার ক্লিক করে দেখুন।'
          : `Ads এলে Back করে আবার click করুন। (${remaining} বার বাকি)`
      );
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0c] text-zinc-100">
        <Header />
        <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
          <div className="aspect-video w-full animate-pulse rounded-3xl bg-[#141418]" />
          <div className="mt-6 h-48 w-full animate-pulse rounded-2xl bg-[#141418]" />
        </main>
      </div>
    );
  }

  if (!video) {
    return (
      <div className="min-h-screen bg-[#0a0a0c] text-zinc-100">
        <Header />
        <main className="mx-auto flex max-w-2xl flex-col items-center justify-center px-4 py-24 text-center">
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
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-zinc-100">
      <Header />

      {/* Centered Dark Theatre Layout */}
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* 100% Clean Top Cover Image Card (No title, category, duration, views, or date) */}
        <div className="rounded-3xl bg-gradient-to-r from-teal-400 via-cyan-500 to-purple-500 p-[2px] shadow-[0_0_40px_rgba(45,212,191,0.18)]">
          <div className="relative aspect-video w-full overflow-hidden rounded-[22px] bg-black">
            <img
              src={video.thumbnail_url}
              alt={video.title}
              className="h-full w-full object-contain bg-black"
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

        {/* Stacked Sub-Video Cards (No section heading, no part top bar, no repeated cover thumbnail) */}
        {subVideos.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#141418] py-12 text-center text-sm text-zinc-500">
            No video parts added yet.
          </div>
        ) : (
          <div className="space-y-6">
            {subVideos.map((sub) => {
              const status = getGateStatus('sub', sub.id, video.custom_ad_link);
              const isPlaying = Boolean(playingSubIds[sub.id]);

              return (
                <div
                  key={sub.id}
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
                        <SubVideoPreviewBackground sub={sub} />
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
                      className={`flex w-full items-center justify-center gap-2 px-4 py-3 text-xs font-bold transition-colors sm:text-sm ${
                        status.unlocked
                          ? 'border-t border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20'
                          : 'border-t border-purple-500/30 bg-[#141418] text-amber-300 hover:bg-purple-500/15'
                      }`}
                    >
                      {status.unlocked ? (
                        <>
                          <Unlock className="h-4 w-4 text-emerald-400" />
                          <span>Ads এলে Back করে আবার click করুন।</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-4 w-4 text-amber-400" />
                          <span>Ads এলে Back করে আবার click করুন।</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-amber-500/40 bg-[#141418]/95 px-4 py-3 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur-md">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
