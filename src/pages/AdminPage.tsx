import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import {
  ArrowLeft,
  BarChart3,
  Cloud,
  Film,
  FolderKanban,
  LogOut,
  Settings,
  TrendingUp,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { getR2StorageUsage, type R2StorageUsage } from '../lib/storageUpload';
import { useSiteSettings } from '../context/SiteSettingsContext';
import type { AnalyticsEvent, Category, VideoWithSubCount } from '../types/database';
import { AdminLogin } from '../components/admin/AdminLogin';
import { AdminDashboard } from '../components/admin/AdminDashboard';
import { VideoManager } from '../components/admin/VideoManager';
import { CategoryManager } from '../components/admin/CategoryManager';
import { R2SettingsForm } from '../components/admin/R2SettingsForm';
import { SiteSettingsForm } from '../components/admin/SiteSettingsForm';

type AdminTab = 'dashboard' | 'videos' | 'categories' | 'r2' | 'settings';

export function AdminPage() {
  const { settings } = useSiteSettings();
  const [logoError, setLogoError] = useState(false);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    setLogoError(false);
  }, [settings.logo_url]);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');

  const [videos, setVideos] = useState<VideoWithSubCount[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [events, setEvents] = useState<AnalyticsEvent[]>([]);
  const [r2Usage, setR2Usage] = useState<R2StorageUsage>({
    connected: false,
    totalFiles: 0,
    totalBytes: 0,
    basePublicUrl: null,
  });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => subscription.unsubscribe();
  }, []);

  const loadDashboardData = useCallback(async () => {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const [videosRes, categoriesRes, eventsRes, usageRes] = await Promise.all([
      supabase
        .from('videos')
        .select('*, sub_videos(count)')
        .order('created_at', { ascending: false }),
      supabase.from('categories').select('*').order('name', { ascending: true }),
      supabase
        .from('analytics_events')
        .select('*')
        .gte('created_at', since24h)
        .order('created_at', { ascending: false }),
      getR2StorageUsage().catch(() => ({
        connected: false,
        totalFiles: 0,
        totalBytes: 0,
        basePublicUrl: null,
      })),
    ]);

    if (videosRes.data) {
      setVideos(videosRes.data as VideoWithSubCount[]);
    }
    if (categoriesRes.data) {
      setCategories(categoriesRes.data as Category[]);
    }
    if (eventsRes.data) {
      setEvents(eventsRes.data as AnalyticsEvent[]);
    }
    setR2Usage(usageRes);
  }, []);

  useEffect(() => {
    if (session) {
      void loadDashboardData();
    }
  }, [session, loadDashboardData]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b0c10] text-sm text-zinc-400">
        Checking session...
      </div>
    );
  }

  if (!session) {
    return <AdminLogin />;
  }

  const tabs: { key: AdminTab; label: string; icon: typeof BarChart3 }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { key: 'videos', label: 'Video Manager', icon: Film },
    { key: 'categories', label: 'Categories', icon: FolderKanban },
    { key: 'r2', label: 'R2 Storage', icon: Cloud },
    { key: 'settings', label: 'Ad & Site Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#0b0c10] text-zinc-100">
      {/* Sticky Glass Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0c10]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Left: Dekhbi Naki Admin Logo */}
          <div className="flex items-center gap-2.5">
            {settings.logo_url && !logoError ? (
              <img
                src={settings.logo_url}
                alt={settings.site_name}
                onError={() => setLogoError(true)}
                className="h-8 w-8 rounded-lg object-contain"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-black shadow-lg shadow-amber-500/25">
                <TrendingUp className="h-4 w-4 stroke-[2.5]" />
              </div>
            )}
            <span className="text-base font-extrabold tracking-tight text-white">
              {settings.site_name} <span className="text-amber-400">Admin</span>
            </span>
          </div>

          {/* Center: Horizontal Tabs with Amber Active Underline */}
          <nav className="no-scrollbar order-3 flex w-full items-center gap-1 overflow-x-auto whitespace-nowrap border-t border-white/10 pt-2 lg:order-2 lg:w-auto lg:border-t-0 lg:pt-0">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`relative inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                    active ? 'text-amber-400' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                  {active && (
                    <span className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.8)]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Portal + Sign Out */}
          <div className="order-2 flex items-center gap-2 lg:order-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#12141a] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-amber-500/40 hover:text-amber-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Portal
            </Link>
            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#12141a] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-red-500/40 hover:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-5 sm:px-6 sm:py-6">
        {activeTab === 'dashboard' && (
          <AdminDashboard
            videos={videos}
            events={events}
            r2Usage={r2Usage}
            onNavigateTab={(t) => setActiveTab(t)}
          />
        )}

        {activeTab === 'videos' && (
          <VideoManager
            videos={videos}
            categories={categories}
            onVideosChange={setVideos}
            onRefresh={loadDashboardData}
          />
        )}

        {activeTab === 'categories' && (
          <CategoryManager
            categories={categories}
            videos={videos}
            onRefresh={loadDashboardData}
          />
        )}

        {activeTab === 'r2' && (
          <R2SettingsForm onUsageUpdated={() => void loadDashboardData()} />
        )}

        {activeTab === 'settings' && <SiteSettingsForm />}
      </main>
    </div>
  );
}
