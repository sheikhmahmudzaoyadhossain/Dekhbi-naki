import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  Film,
  Flame,
  Sparkles,
  TrendingUp,
  VideoOff,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { VideoWithSubCount } from '../types/database';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { VideoCard } from '../components/VideoCard';
import { useAdGate } from '../hooks/useAdGate';

export type VideoListMode = 'all' | 'trending' | 'latest' | 'most_viewed' | 'fresh';

interface VideoListPageProps {
  mode: VideoListMode;
}

const ITEMS_PER_PAGE = 16;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

const MODE_META: Record<
  VideoListMode,
  { title: string; subtitle: string; icon: typeof Film }
> = {
  all: {
    title: 'All Videos',
    subtitle: 'Browse the complete collection of videos.',
    icon: Film,
  },
  trending: {
    title: 'Trending',
    subtitle: 'Top performing and trending videos right now.',
    icon: Flame,
  },
  latest: {
    title: 'Latest',
    subtitle: 'Most recently added releases, newest first.',
    icon: Clock,
  },
  most_viewed: {
    title: 'Most Viewed',
    subtitle: 'Sorted by total views from highest to lowest.',
    icon: Eye,
  },
  fresh: {
    title: 'Fresh in 24 Hours',
    subtitle: 'Brand new uploads from the last 24 hours.',
    icon: Sparkles,
  },
};

export function VideoListPage({ mode }: VideoListPageProps) {
  const navigate = useNavigate();
  const [videos, setVideos] = useState<VideoWithSubCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const { triggerGate } = useAdGate();

  useEffect(() => {
    setCurrentPage(1);
  }, [mode]);

  useEffect(() => {
    let active = true;
    async function loadVideos() {
      setLoading(true);
      const { data, error } = await supabase
        .from('videos')
        .select('*, sub_videos(video_url, video_type)')
        .eq('is_published', true)
        .order('created_at', { ascending: false });

      if (!active) return;
      if (error) {
        console.error('Error fetching videos:', error.message);
      } else if (data) {
        setVideos(data as VideoWithSubCount[]);
      }
      setLoading(false);
    }
    void loadVideos();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    let list = videos.filter((v) => {
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        (v.description ?? '').toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q)
      );
    });

    if (mode === 'fresh') {
      const recent24h = list.filter(
        (v) => now - new Date(v.created_at).getTime() <= TWENTY_FOUR_HOURS_MS
      );
      list = recent24h.length > 0 ? recent24h : list.filter((v) => v.is_fresh);
    }

    if (mode === 'most_viewed' || mode === 'trending') {
      list = [...list].sort((a, b) => b.views_count - a.views_count);
    } else {
      list = [...list].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }

    return list;
  }, [videos, searchQuery, mode]);

  const totalPages = Math.max(1, Math.ceil(filteredVideos.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedVideos = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredVideos.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredVideos, safePage]);

  const handleVideoTrigger = (video: VideoWithSubCount) => {
    const result = triggerGate({
      gateType: 'main',
      targetId: video.id,
      videoId: video.id,
      customAdLink: video.custom_ad_link,
    });

    if (result.unlocked) {
      navigate(`/video/${video.slug}`);
    } else {
      const remaining = Math.max(0, result.clicksRequired - result.clicksDone);
      setToastMessage(
        remaining === 0
          ? `Unlocked "${video.title}"! Click again to watch.`
          : `Ad opened! Click ${remaining} more time${remaining > 1 ? 's' : ''} to unlock.`
      );
    }
  };

  const meta = MODE_META[mode];
  const Icon = meta.icon || TrendingUp;

  return (
    <div className="flex min-h-screen flex-col bg-[#0a0a0c] text-zinc-100">
      <Header
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setCurrentPage(1);
        }}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              {meta.title}
            </h1>
            <p className="text-xs text-zinc-400">{meta.subtitle}</p>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-white/10 bg-[#141418]"
              >
                <div className="aspect-video w-full animate-pulse bg-zinc-900" />
                <div className="space-y-2 p-3">
                  <div className="h-3.5 w-4/5 animate-pulse rounded bg-zinc-800" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-800/70" />
                </div>
              </div>
            ))}
          </div>
        ) : paginatedVideos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#141418] py-20 text-center">
            <VideoOff className="mb-3 h-10 w-10 text-zinc-600" />
            <h2 className="text-base font-semibold text-zinc-200">No videos found</h2>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              Try clearing your search or check back later.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
              {paginatedVideos.map((video) => (
                <VideoCard
                  key={video.id}
                  video={video}
                  variant={mode === 'fresh' ? 'fresh' : 'trending'}
                  onCardClick={handleVideoTrigger}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <div className="mt-8 flex items-center justify-center gap-2">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => {
                      setCurrentPage(page);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold transition-all ${
                      safePage === page
                        ? 'bg-amber-500 text-black shadow-[0_0_15px_rgba(245,158,11,0.4)]'
                        : 'border border-white/10 bg-[#141418] text-zinc-300 hover:border-amber-500/40 hover:text-white'
                    }`}
                  >
                    {page}
                  </button>
                ))}

                {safePage < totalPages && (
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentPage(safePage + 1);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    aria-label="Next page"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#141418] text-zinc-300 hover:border-amber-500/40 hover:text-amber-400"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </main>

      <Footer />

      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-amber-500/40 bg-[#141418]/95 px-4 py-3 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur-md">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{toastMessage}</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
        </div>
      )}
    </div>
  );
}
