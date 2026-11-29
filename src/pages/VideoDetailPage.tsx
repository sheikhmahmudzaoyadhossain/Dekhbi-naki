import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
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
  const [activeSubVideo, setActiveSubVideo] = useState<SubVideo | null>(null);
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const viewLoggedRef = useRef<string | null>(null);
  const playerSectionRef = useRef<HTMLDivElement>(null);

  const { getGateStatus, triggerGate } = useAdGate();

  useEffect(() => {
    let active = true;
    async function loadVideo() {
      if (!slug) return;
      setLoading(true);
      setActiveSubVideo(null);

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

      // Increment view count once per loaded video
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

  const handleSubVideoClick = (sub: SubVideo) => {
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
        setActiveSubVideo(sub);
        playerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else {
      const remaining = Math.max(0, result.clicksRequired - result.clicksDone);
      setToastMessage(
        remaining === 0
          ? `Unlocked "${sub.title}"! Click it again to play.`
          : `Ad opened! Click ${remaining} more time${remaining > 1 ? 's' : ''} to unlock "${sub.title}".`
      );
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090b] text-zinc-100">
        <Header />
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <div className="aspect-video w-full animate-pulse rounded-2xl bg-zinc-900" />
          <div className="mt-4 h-6 w-1/2 animate-pulse rounded bg-zinc-800" />
        </main>
      </div>
    );
  }

  if (!video) {
    return (
      <div className="min-h-screen bg-[#09090b] text-zinc-100">
        <Header />
        <main className="mx-auto flex max-w-2xl flex-col items-center justify-center px-4 py-24 text-center">
          <h1 className="text-2xl font-bold text-white">Video Not Found</h1>
          <p className="mt-2 text-sm text-zinc-400">
            This video may have been removed or unpublished.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-600"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </main>
      </div>
    );
  }

  const currentUrl = activeSubVideo ? activeSubVideo.video_url : video.main_video_url;
  const currentType = activeSubVideo ? activeSubVideo.video_type : video.video_type;
  const currentTitle = activeSubVideo ? `${video.title} — ${activeSubVideo.title}` : video.title;
  const currentPoster = activeSubVideo?.thumbnail_url || video.thumbnail_url;

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <Header />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Breadcrumb / Back */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Videos
          </Link>

          {activeSubVideo && (
            <button
              type="button"
              onClick={() => setActiveSubVideo(null)}
              className="rounded-lg border border-zinc-800 bg-[#18181b] px-3 py-1 text-xs font-medium text-rose-400 hover:border-rose-500/40 hover:text-rose-300"
            >
              Switch back to Main Video
            </button>
          )}
        </div>

        {/* Video Player */}
        <div ref={playerSectionRef}>
          <VideoPlayer
            url={currentUrl}
            videoType={currentType}
            title={currentTitle}
            poster={currentPoster}
          />
        </div>

        {/* Metadata */}
        <div className="mt-5 rounded-2xl border border-zinc-800/80 bg-[#18181b] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-block rounded-md bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-400">
                {video.category}
              </span>
              <h1 className="mt-2 text-xl font-bold text-white sm:text-2xl">
                {currentTitle}
              </h1>
            </div>
            <div className="flex items-center gap-4 text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <Eye className="h-4 w-4 text-zinc-500" />
                {video.views_count.toLocaleString()} views
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-zinc-500" />
                {new Date(video.created_at).toLocaleDateString()}
              </span>
            </div>
          </div>

          {video.description && (
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-zinc-300">
              {video.description}
            </p>
          )}
        </div>

        {/* Sub-Videos / Parts Grid */}
        {subVideos.length > 0 && (
          <section className="mt-8">
            <div className="mb-4 flex items-center gap-2">
              <Layers className="h-5 w-5 text-rose-500" />
              <h2 className="text-lg font-bold text-white">
                Parts & Sub-Videos ({subVideos.length})
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {subVideos.map((sub, idx) => {
                const status = getGateStatus('sub', sub.id, video.custom_ad_link);
                const isPlaying = activeSubVideo?.id === sub.id;

                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => handleSubVideoClick(sub)}
                    className={`group flex items-center gap-3.5 overflow-hidden rounded-xl border p-3 text-left transition-all ${
                      isPlaying
                        ? 'border-rose-500 bg-rose-500/10 ring-1 ring-rose-500/40'
                        : 'border-zinc-800 bg-[#18181b] hover:border-rose-500/40 hover:bg-zinc-900'
                    }`}
                  >
                    {/* Thumbnail */}
                    <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-zinc-900">
                      <img
                        src={sub.thumbnail_url || video.thumbnail_url}
                        alt={sub.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                        <Play className="h-5 w-5 fill-white text-white opacity-90" />
                      </div>
                    </div>

                    {/* Info */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                          Part {idx + 1}
                        </span>
                        {status.clicksRequired > 0 && (
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              status.unlocked
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {status.unlocked ? (
                              <>
                                <Unlock className="h-2.5 w-2.5" />
                                Unlocked
                              </>
                            ) : (
                              <>
                                <Lock className="h-2.5 w-2.5" />
                                {status.clicksDone}/{status.clicksRequired}
                              </>
                            )}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-sm font-semibold text-zinc-100 group-hover:text-rose-400">
                        {sub.title}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-rose-500/40 bg-zinc-900/95 px-4 py-3 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur-md">
          <Sparkles className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
