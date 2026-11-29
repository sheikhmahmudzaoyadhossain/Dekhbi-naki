import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  Flame,
  Play,
  Sparkles,
  TrendingUp,
  VideoOff,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { VideoWithSubCount } from '../types/database';
import { Header } from '../components/Header';
import {
  HomepageFloatingScripts,
  HomepageNativeBanner,
  HomepageSideAndDisplayBanners,
} from '../components/HomepageAds';
import { VideoCard } from '../components/VideoCard';
import { useAdGate } from '../hooks/useAdGate';

type FilterTab = 'all' | 'trending' | 'latest' | 'most_viewed' | 'fresh';

const ITEMS_PER_PAGE = 12;

export function HomePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [videos, setVideos] = useState<VideoWithSubCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState<string>(searchParams.get('q') ?? '');
  const [activeFilter, setActiveFilter] = useState<FilterTab>(
    (searchParams.get('filter') as FilterTab) || 'all'
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const { getGateStatus, triggerGate } = useAdGate();

  useEffect(() => {
    const paramFilter = searchParams.get('filter') as FilterTab | null;
    if (paramFilter && ['all', 'trending', 'latest', 'most_viewed', 'fresh'].includes(paramFilter)) {
      setActiveFilter(paramFilter);
    }
  }, [searchParams]);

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

  const featuredVideo = useMemo(() => {
    if (videos.length === 0) return null;
    return videos.find((v) => v.is_featured) ?? videos[0];
  }, [videos]);

  const freshVideos = useMemo(() => {
    const flagged = videos.filter((v) => v.is_fresh);
    return flagged.length > 0 ? flagged.slice(0, 12) : videos.slice(0, 8);
  }, [videos]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = videos.filter((v) => {
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        (v.description ?? '').toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q)
      );
    });

    if (activeFilter === 'fresh') {
      list = list.filter((v) => v.is_fresh);
    }

    if (activeFilter === 'most_viewed' || activeFilter === 'trending') {
      list = [...list].sort((a, b) => b.views_count - a.views_count);
    } else {
      list = [...list].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }

    return list;
  }, [videos, searchQuery, activeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredVideos.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedVideos = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredVideos.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredVideos, safePage]);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1);
    const next = new URLSearchParams(searchParams);
    if (value.trim()) next.set('q', value);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };

  const handleFilterSelect = (filterKey: string) => {
    const normalized: FilterTab =
      filterKey === 'home' ? 'all' : (filterKey as FilterTab);
    setActiveFilter(normalized);
    setCurrentPage(1);
    const next = new URLSearchParams(searchParams);
    if (normalized === 'all') next.delete('filter');
    else next.set('filter', normalized);
    setSearchParams(next, { replace: true });
  };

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

  const filterPills: { key: FilterTab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'trending', label: 'Trending' },
    { key: 'latest', label: 'Latest' },
    { key: 'most_viewed', label: 'Most Viewed' },
  ];

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-zinc-100">
      <Header
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        activeFilter={activeFilter}
        onFilterSelect={handleFilterSelect}
      />

      {/* Homepage-Only Floating / Popunder / Social Bar Ad Scripts */}
      <HomepageFloatingScripts />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6">
        {/* 1. Weekly Highlights Hero */}
        {!loading && featuredVideo && !searchQuery && (
          <section>
            <div className="mb-3 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
                Weekly Highlights
              </h2>
            </div>

            <div className="group relative aspect-video max-h-[460px] w-full overflow-hidden rounded-3xl border border-white/10 bg-[#141418] shadow-2xl">
              <img
                src={featuredVideo.thumbnail_url}
                alt={featuredVideo.title}
                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0c] via-[#0a0a0c]/55 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0a0a0c]/90 via-[#0a0a0c]/40 to-transparent" />

              {/* #1 Amber Badge */}
              <div className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3 py-1 text-xs font-extrabold text-black shadow-[0_0_20px_rgba(245,158,11,0.55)] sm:left-6 sm:top-6">
                <span>#1</span>
                <span className="uppercase tracking-wide">Featured</span>
              </div>

              {/* Hero Content */}
              <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-8">
                <div className="max-w-2xl">
                  <div className="mb-2 flex flex-wrap items-center gap-3 text-xs text-zinc-300">
                    <span className="rounded-md bg-white/10 px-2.5 py-0.5 font-semibold text-amber-300 backdrop-blur-md">
                      {featuredVideo.category}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-amber-400" />
                      {featuredVideo.duration || '05:00'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5 text-zinc-400" />
                      {featuredVideo.views_count.toLocaleString()} views
                    </span>
                  </div>

                  <h1 className="line-clamp-2 text-xl font-extrabold tracking-tight text-white sm:text-3xl">
                    {featuredVideo.title}
                  </h1>

                  {featuredVideo.description && (
                    <p className="mt-2 hidden line-clamp-2 text-sm text-zinc-300 sm:block">
                      {featuredVideo.description}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => handleVideoTrigger(featuredVideo)}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-bold text-black shadow-[0_0_30px_rgba(245,158,11,0.5)] transition-all hover:bg-amber-400 hover:shadow-[0_0_40px_rgba(245,158,11,0.7)]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Watch Now
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 2. Filter Pills */}
        <section className="flex flex-wrap items-center gap-2">
          {filterPills.map((pill) => {
            const active = activeFilter === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => handleFilterSelect(pill.key)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'bg-amber-500 text-black shadow-[0_0_20px_rgba(245,158,11,0.35)]'
                    : 'border border-white/10 bg-[#141418] text-zinc-300 hover:border-amber-500/40 hover:text-white'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </section>

        {/* 3. Fresh in 24 Hours Horizontal Scrollable Row */}
        {!loading && freshVideos.length > 0 && !searchQuery && (
          <section>
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-400" />
                <h2 className="text-base font-bold text-white">Fresh in 24 Hours</h2>
              </div>
              <button
                type="button"
                onClick={() => handleFilterSelect('fresh')}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300"
              >
                View all
              </button>
            </div>

            <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
              {freshVideos.map((video) => {
                const status = getGateStatus('main', video.id, video.custom_ad_link);
                return (
                  <div key={video.id} className="w-56 shrink-0 sm:w-64">
                    <VideoCard
                      video={video}
                      isUnlocked={status.unlocked}
                      clicksDone={status.clicksDone}
                      clicksRequired={status.clicksRequired}
                      badgeLabel="NEW"
                      onCardClick={handleVideoTrigger}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Dedicated Centered Native Banner Slot (between Fresh in 24 Hours and Trending Now) */}
        <HomepageNativeBanner />

        {/* 4. Trending Now Grid (4-col desktop / 2-col mobile) + Numbered Pagination */}
        <section>
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-bold text-white">
              {activeFilter === 'latest'
                ? 'Latest Releases'
                : activeFilter === 'most_viewed'
                ? 'Most Viewed'
                : activeFilter === 'fresh'
                ? 'Fresh in 24 Hours'
                : 'Trending Now'}
            </h2>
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
              <h3 className="text-base font-semibold text-zinc-200">No videos found</h3>
              <p className="mt-1 max-w-sm text-xs text-zinc-500">
                Try clearing your search or switching filters.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
                {paginatedVideos.map((video) => {
                  const status = getGateStatus('main', video.id, video.custom_ad_link);
                  return (
                    <VideoCard
                      key={video.id}
                      video={video}
                      isUnlocked={status.unlocked}
                      clicksDone={status.clicksDone}
                      clicksRequired={status.clicksRequired}
                      badgeLabel="VIDEO"
                      onCardClick={handleVideoTrigger}
                    />
                  );
                })}
              </div>

              {/* Clean Numbered Pagination (1 2 3 4 >) */}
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
        </section>

        {/* Side / Display Banners (Desktop side rails + mobile non-overlapping footer slot) */}
        <HomepageSideAndDisplayBanners />
      </main>

      {/* Click-Gate Toast Notification */}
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
