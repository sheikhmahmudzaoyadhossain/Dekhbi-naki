import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Eye,
  Layers,
  Lock,
  Play,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { SubVideo, Video } from '../types/database';
import { Header } from '../components/Header';
import { VideoPlayer } from '../components/VideoPlayer';
import { useAdGate } from '../hooks/useAdGate';

export function VideoDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [video, setVideo] = useState<Video | null>(null);
  const [subVideos, setSubVideos] = useState<SubVideo[]>([]);
  const [playingMain, setPlayingMain] = useState(false);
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
      setPlayingMain(false);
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
      if (sub.video_type === 'external') {
        window.open(sub.video_url, '_blank', 'noopener,noreferrer');
      } else {
        setPlayingSubIds((prev) => ({ ...prev, [sub.id]: true }));
      }
    } else {
      const remaining = Math.max(0, result.clicksRequired - result.clicksDone);
      setToastMessage(
        remaining === 0
          ? `"${sub.title}" আনলক হয়েছে! এখন আবার ট্যাপ করে দেখুন।`
          : `অ্যাড ওপেন হয়েছে! আনলক করতে আরও ${remaining} বার ক্লিক করুন।`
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
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-5">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-amber-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Portal
          </Link>
        </div>

        {/* Top Cover Banner Card with Glowing Teal-to-Purple Neon Gradient Border */}
        <div className="rounded-3xl bg-gradient-to-r from-teal-400 via-cyan-500 to-purple-500 p-[2px] shadow-[0_0_40px_rgba(45,212,191,0.18)]">
          <div className="overflow-hidden rounded-[22px] bg-[#141418]">
            {playingMain && video.main_video_url ? (
              <VideoPlayer
                url={video.main_video_url}
                videoType={video.video_type}
                title={video.title}
                poster={video.thumbnail_url}
              />
            ) : (
              <div className="relative aspect-video w-full overflow-hidden bg-black">
                <img
                  src={video.thumbnail_url}
                  alt={video.title}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#141418] via-black/30 to-transparent" />

                {video.main_video_url && (
                  <button
                    type="button"
                    onClick={() => {
                      if (video.video_type === 'external') {
                        window.open(video.main_video_url!, '_blank', 'noopener,noreferrer');
                      } else {
                        setPlayingMain(true);
                      }
                    }}
                    className="group absolute inset-0 flex items-center justify-center"
                  >
                    <span className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-6 py-3 text-sm font-bold text-black shadow-[0_0_30px_rgba(245,158,11,0.6)] transition-transform group-hover:scale-105">
                      <Play className="h-4 w-4 fill-current" />
                      Play Main Video
                    </span>
                  </button>
                )}

                <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-md bg-black/80 px-2 py-0.5 text-xs font-semibold text-amber-300 backdrop-blur-md">
                  <Clock className="h-3 w-3" />
                  {video.duration || '05:00'}
                </span>
              </div>
            )}

            {/* Cover Metadata */}
            <div className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="rounded-full bg-amber-500/15 px-3 py-0.5 text-xs font-bold text-amber-400 ring-1 ring-amber-500/30">
                  {video.category}
                </span>

                <div className="flex items-center gap-4 text-xs text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5 text-zinc-500" />
                    {video.views_count.toLocaleString()} views
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                    {new Date(video.created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <h1 className="mt-3 text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                {video.title}
              </h1>

              {video.description && (
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-zinc-300">
                  {video.description}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Stacked Video Player Cards for Sub-Videos */}
        {subVideos.length > 0 && (
          <section className="mt-10 space-y-6">
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-amber-400" />
              <h2 className="text-lg font-bold text-white">
                Video Parts ({subVideos.length})
              </h2>
            </div>

            <div className="space-y-6">
              {subVideos.map((sub, idx) => {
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
                    <div className="overflow-hidden rounded-[15px] bg-[#141418]">
                      {/* Card Header */}
                      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold text-amber-400">
                            PART {idx + 1}
                          </span>
                          <h3 className="text-sm font-bold text-white sm:text-base">
                            {sub.title}
                          </h3>
                        </div>
                      </div>

                      {/* Player or Tap to Play Cover */}
                      {isPlaying ? (
                        <VideoPlayer
                          url={sub.video_url}
                          videoType={sub.video_type}
                          title={sub.title}
                          poster={sub.thumbnail_url || video.thumbnail_url}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSubCardClick(sub)}
                          className="group relative block aspect-video w-full overflow-hidden bg-black text-left focus:outline-none"
                        >
                          <img
                            src={sub.thumbnail_url || video.thumbnail_url}
                            alt={sub.title}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-black/45 transition-colors group-hover:bg-black/35" />

                          {/* Centered Glowing Purple "Tap to play" Button */}
                          <div className="absolute inset-0 flex items-center justify-center">
                            <span className="inline-flex items-center gap-2.5 rounded-full bg-purple-600 px-6 py-3 text-sm font-bold text-white shadow-[0_0_30px_rgba(147,51,234,0.85)] ring-1 ring-purple-300/40 transition-all group-hover:scale-105 group-hover:bg-purple-500">
                              <Play className="h-4 w-4 fill-current" />
                              Tap to play
                            </span>
                          </div>
                        </button>
                      )}

                      {/* Interactive Bottom Status Bar */}
                      <button
                        type="button"
                        onClick={() => handleSubCardClick(sub)}
                        className={`flex w-full items-center justify-center gap-2 px-4 py-3 text-xs font-bold transition-colors sm:text-sm ${
                          status.unlocked
                            ? 'border-t border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20'
                            : 'border-t border-purple-500/30 bg-purple-500/10 text-amber-300 hover:bg-purple-500/20'
                        }`}
                      >
                        {status.unlocked ? (
                          <>
                            <Unlock className="h-4 w-4 text-emerald-400" />
                            <span>ভিডিওটি আনলক হয়েছে — এখন দেখুন</span>
                          </>
                        ) : (
                          <>
                            <Lock className="h-4 w-4 text-amber-400" />
                            <span>অ্যাড দেখে ভিডিওটি আনলক করুন</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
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
