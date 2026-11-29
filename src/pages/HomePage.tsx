import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ExternalLink, Flame, Sparkles, VideoOff } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { VideoWithSubCount } from '../types/database';
import { Header } from '../components/Header';
import { VideoCard } from '../components/VideoCard';
import { useAdGate } from '../hooks/useAdGate';

export function HomePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [videos, setVideos] = useState<VideoWithSubCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>(searchParams.get('q') ?? '');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const { getGateStatus, triggerGate } = useAdGate();

  useEffect(() => {
    let active = true;
    async function loadVideos() {
      setLoading(true);
      const { data, error } = await supabase
        .from('videos')
        .select('*, sub_videos(count)')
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
    loadVideos();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    videos.forEach((v) => {
      if (v.category?.trim()) set.add(v.category.trim());
    });
    return Array.from(set);
  }, [videos]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return videos.filter((v) => {
      const matchesCategory =
        selectedCategory === 'All' || v.category === selectedCategory;
      const matchesSearch =
        !q ||
        v.title.toLowerCase().includes(q) ||
        (v.description ?? '').toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [videos, selectedCategory, searchQuery]);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (value.trim()) {
      setSearchParams({ q: value }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const handleCardClick = (video: VideoWithSubCount) => {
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
          ? `Unlocked "${video.title}"! Click the video card again to watch.`
          : `Ad opened! Click ${remaining} more time${remaining > 1 ? 's' : ''} to unlock.`
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <Header searchQuery={searchQuery} onSearchChange={handleSearchChange} />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Category Pills */}
        <div className="mb-6 flex items-center gap-2 overflow-x-auto pb-2">
          <span className="mr-1 inline-flex shrink-0 items-center gap-1 text-xs font-medium text-zinc-400">
            <Flame className="h-3.5 w-3.5 text-rose-500" />
            Categories:
          </span>
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                  active
                    ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25'
                    : 'border border-zinc-800 bg-[#18181b] text-zinc-300 hover:border-zinc-700 hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Video Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-zinc-800 bg-[#18181b]"
              >
                <div className="aspect-video w-full animate-pulse bg-zinc-800/80" />
                <div className="space-y-2.5 p-3.5">
                  <div className="h-4 w-4/5 animate-pulse rounded bg-zinc-800" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-800/70" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredVideos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800/80 bg-[#18181b]/50 py-20 text-center">
            <VideoOff className="mb-3 h-10 w-10 text-zinc-600" />
            <h2 className="text-base font-semibold text-zinc-200">No videos found</h2>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              {searchQuery || selectedCategory !== 'All'
                ? 'Try clearing your search or selecting a different category.'
                : 'No published videos yet. Add your first video from the Admin Panel.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredVideos.map((video) => {
              const status = getGateStatus('main', video.id, video.custom_ad_link);
              return (
                <VideoCard
                  key={video.id}
                  video={video}
                  isUnlocked={status.unlocked}
                  clicksDone={status.clicksDone}
                  clicksRequired={status.clicksRequired}
                  onCardClick={handleCardClick}
                />
              );
            })}
          </div>
        )}
      </main>

      {/* Click-Gate Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-rose-500/40 bg-zinc-900/95 px-4 py-3 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur-md">
          <Sparkles className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{toastMessage}</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
        </div>
      )}
    </div>
  );
}
