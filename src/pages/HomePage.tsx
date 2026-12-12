import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flame,
  Play,
  Sparkles,
  TrendingUp,
  VideoOff,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { VideoWithSubCount } from '../types/database';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import {
  HomepageNativeBanner,
  HomepageSideAndDisplayBanners,
} from '../components/HomepageAds';
import { formatMonthYear, getViralScore, VideoCard } from '../components/VideoCard';
import { Pagination } from '../components/Pagination';
import { toBanglaDigits, useAdGate } from '../hooks/useAdGate';
import { useScrollRestoration } from '../hooks/useScrollRestoration';

type FilterTab = 'all' | 'trending' | 'latest' | 'most_viewed' | 'fresh';

const ITEMS_PER_PAGE = 12;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const HIGHLIGHT_LIMIT = 5;

export function HomePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [videos, setVideos] = useState<VideoWithSubCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState<string>(searchParams.get('q') ?? '');
  const [activeFilter, setActiveFilter] = useState<FilterTab>(
    (searchParams.get('filter') as FilterTab) || 'all'
  );
  const [currentPage, setCurrentPage] = useState(() => {
    const p = Number(searchParams.get('page'));
    return Number.isFinite(p) && p >= 1 ? Math.floor(p) : 1;
  });
  const [heroIndex, setHeroIndex] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const { triggerGate, cooldownSeconds, warningMessage } = useAdGate();
  const { savePosition } = useScrollRestoration(!loading);

  useEffect(() => {
    const directVideoId = searchParams.get('v')?.trim();
    if (directVideoId) {
      navigate(`/v/${encodeURIComponent(directVideoId)}`, { replace: true });
      return;
    }

    const paramFilter = searchParams.get('filter') as FilterTab | null;
    if (
      paramFilter &&
      ['all', 'trending', 'latest', 'most_viewed', 'fresh'].includes(paramFilter)
    ) {
      setActiveFilter(paramFilter);
    }
  }, [searchParams, navigate]);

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

  const heroVideos = useMemo(() => {
    if (videos.length === 0) return [];
    const now = Date.now();
    const byViralDesc = (a: VideoWithSubCount, b: VideoWithSubCount) => {
      const scoreDiff = getViralScore(b) - getViralScore(a);
      if (scoreDiff !== 0) return scoreDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    };

    const recent7d = videos
      .filter((v) => now - new Date(v.created_at).getTime() <= SEVEN_DAYS_MS)
      .sort(byViralDesc);

    const selected = recent7d.slice(0, HIGHLIGHT_LIMIT);
    if (selected.length < HIGHLIGHT_LIMIT) {
      const selectedIds = new Set(selected.map((v) => v.id));
      const overallTop = [...videos]
        .filter((v) => !selectedIds.has(v.id))
        .sort(byViralDesc)
        .slice(0, HIGHLIGHT_LIMIT - selected.length);
      selected.push(...overallTop);
    }

    return selected;
  }, [videos]);

  useEffect(() => {
    setHeroIndex(0);
  }, [heroVideos.length]);

  useEffect(() => {
    if (heroVideos.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroVideos.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [heroVideos.length]);

  const freshVideos = useMemo(() => {
    const now = Date.now();
    const recent24h = videos.filter(
      (v) => now - new Date(v.created_at).getTime() <= TWENTY_FOUR_HOURS_MS
    );
    if (recent24h.length > 0) return recent24h.slice(0, 12);
    const flagged = videos.filter((v) => v.is_fresh);
    return flagged.length > 0 ? flagged.slice(0, 12) : videos.slice(0, 8);
  }, [videos]);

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

    if (activeFilter === 'fresh') {
      const recent24h = list.filter(
        (v) => now - new Date(v.created_at).getTime() <= TWENTY_FOUR_HOURS_MS
      );
      list = recent24h.length > 0 ? recent24h : list.filter((v) => v.is_fresh);
    }

    if (activeFilter === 'trending') {
      list = [...list].sort((a, b) => {
        const diff = getViralScore(b) - getViralScore(a);
        return diff !== 0
          ? diff
          : new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
    } else if (activeFilter === 'most_viewed') {
      list = [...list].sort((a, b) => (b.views_count || 0) - (a.views_count || 0));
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
      savePosition(video.id);
      navigate(`/video/${video.slug}`);
    } else {
      const remaining = Math.max(0, result.clicksRequired - result.clicksDone);
      setToastMessage(
        remaining === 0
          ? `Unlocked "${video.title}"! Click again to watch.`
          : `অ্যাডটি রান করে ${toBanglaDigits(cooldownSeconds)} সেকেন্ড অপেক্ষা করুন, তারপর ফিরে আসুন। (বাকি: ${toBanglaDigits(remaining)})`
      );
    }
  };

  const filterPills: { key: FilterTab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'trending', label: 'Trending' },
    { key: 'latest', label: 'Latest' },
    { key: 'most_viewed', label: 'Most Viewed' },
  ];

  const activeHero = heroVideos[heroIndex] ?? heroVideos[0];

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-zinc-100">
      <Header
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        activeFilter={activeFilter}
        onFilterSelect={handleFilterSelect}
      />

      <main className="mx-auto max-w-7xl space-y-8 px-3 py-5 sm:px-6 sm:py-6">
        {/* 1. Weekly Highlights Auto-Sliding Hero Carousel */}
        {!loading && activeHero && !searchQuery && (
          <section>
            <div className="mb-3 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
                Weekly Highlights
              </h2>
            </div>

            <div
              onTouchStart={(e) => {
                touchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartXRef.current === null || heroVideos.length <= 1) return;
                const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
                const diff = touchStartXRef.current - endX;
                if (diff > 40) {
                  setHeroIndex((prev) => (prev + 1) % heroVideos.length);
                } else if (diff < -40) {
                  setHeroIndex((prev) => (prev - 1 + heroVideos.length) % heroVideos.length);
                }
                touchStartXRef.current = null;
              }}
              className="group relative aspect-video max-h-[460px] w-full overflow-hidden rounded-3xl border border-white/10 bg-[#141418] shadow-2xl"
            >
              <img
                key={activeHero.id}
                src={activeHero.thumbnail_url}
                alt={activeHero.title}
                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0c] via-[#0a0a0c]/50 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0a0a0c]/90 via-[#0a0a0c]/40 to-transparent" />

              {/* Left/Right Carousel Arrows */}
              {heroVideos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous highlight"
                    onClick={() =>
                      setHeroIndex((prev) => (prev - 1 + heroVideos.length) % heroVideos.length)
                    }
                    className="absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/55 p-2 text-white opacity-0 backdrop-blur-md transition-opacity hover:bg-black/80 group-hover:opacity-100"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next highlight"
                    onClick={() => setHeroIndex((prev) => (prev + 1) % heroVideos.length)}
                    className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/55 p-2 text-white opacity-0 backdrop-blur-md transition-opacity hover:bg-black/80 group-hover:opacity-100"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}

              {/* Minimal Bottom-Left Overlay: Label, Title, Month • Year, Watch now */}
              <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-8">
                <div className="max-w-2xl">
                  <p className="mb-1.5 text-[11px] font-bold tracking-widest text-amber-400 uppercase">
                    MOST VIEWED THIS WEEK
                  </p>

                  <h1 className="line-clamp-2 text-xl font-extrabold tracking-tight text-white sm:text-3xl">
                    {activeHero.title}
                  </h1>

                  <p className="mt-1.5 text-xs font-medium text-zinc-300">
                    {formatMonthYear(activeHero.created_at)}
                  </p>

                  <button
                    type="button"
                    onClick={() => handleVideoTrigger(activeHero)}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-bold text-black shadow-[0_0_30px_rgba(245,158,11,0.5)] transition-all hover:bg-amber-400 hover:shadow-[0_0_40px_rgba(245,158,11,0.7)]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Watch now
                  </button>
                </div>
              </div>

              {/* Clickable Pagination Indicator Dots (Bottom-Right) */}
              {heroVideos.length > 1 && (
                <div className="absolute bottom-5 right-5 z-10 flex items-center gap-1.5 sm:bottom-8 sm:right-8">
                  {heroVideos.map((hv, idx) => (
                    <button
                      key={hv.id}
                      type="button"
                      aria-label={`Slide ${idx + 1}`}
                      onClick={() => setHeroIndex(idx)}
                      className={`h-2 rounded-full transition-all ${
                        idx === heroIndex
                          ? 'w-6 bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.7)]'
                          : 'w-2 bg-white/35 hover:bg-white/60'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* 2. Filter Pills */}
        <section className="no-scrollbar flex items-center gap-2 overflow-x-auto whitespace-nowrap pb-1">
          {filterPills.map((pill) => {
            const active = activeFilter === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => handleFilterSelect(pill.key)}
                className={`min-h-[40px] shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-all ${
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
                onClick={() => navigate('/fresh')}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300"
              >
                View all
              </button>
            </div>

            <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
              {freshVideos.map((video) => (
                <div key={video.id} className="w-52 shrink-0 sm:w-60">
                  <VideoCard
                    video={video}
                    variant="fresh"
                    onCardClick={handleVideoTrigger}
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Dedicated Centered Native Banner #1 Slot (between Fresh in 24 Hours and Trending Now) */}
        <HomepageNativeBanner slotIndex={0} />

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
                {paginatedVideos.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    variant="trending"
                    onCardClick={handleVideoTrigger}
                  />
                ))}
              </div>

              <Pagination
                currentPage={safePage}
                totalPages={totalPages}
                onPageChange={(page) => {
                  setCurrentPage(page);
                  const next = new URLSearchParams(searchParams);
                  if (page > 1) next.set('page', String(page));
                  else next.delete('page');
                  setSearchParams(next, { replace: true });
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </>
          )}
        </section>

        {/* Side / Display Banners & Additional Native Banners */}
        <HomepageSideAndDisplayBanners />
        <HomepageNativeBanner fromIndex={1} />
      </main>

      <Footer />

      {/* Click-Gate Toast Notification */}
      {(warningMessage || toastMessage) && (
        <div className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-amber-500/40 bg-[#141418]/95 px-4 py-3 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur-md">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{warningMessage || toastMessage}</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
        </div>
      )}
    </div>
  );
}
