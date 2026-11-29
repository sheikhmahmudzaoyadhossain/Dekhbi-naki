import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import {
  ArrowLeft,
  BarChart3,
  Cloud,
  Eye,
  Film,
  FolderKanban,
  Layers,
  LogOut,
  MousePointerClick,
  Settings,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Category, VideoWithSubCount } from '../types/database';
import { AdminLogin } from '../components/admin/AdminLogin';
import { VideoManager } from '../components/admin/VideoManager';
import { CategoryManager } from '../components/admin/CategoryManager';
import { R2SettingsForm } from '../components/admin/R2SettingsForm';
import { SiteSettingsForm } from '../components/admin/SiteSettingsForm';

type AdminTab = 'dashboard' | 'videos' | 'categories' | 'r2' | 'settings';

export function AdminPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');

  const [videos, setVideos] = useState<VideoWithSubCount[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [totalSubVideos, setTotalSubVideos] = useState(0);
  const [totalAdClicks, setTotalAdClicks] = useState(0);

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
    const [videosRes, categoriesRes, subCountRes, clicksRes] = await Promise.all([
      supabase
        .from('videos')
        .select('*, sub_videos(count)')
        .order('created_at', { ascending: false }),
      supabase.from('categories').select('*').order('name', { ascending: true }),
      supabase.from('sub_videos').select('*', { count: 'exact', head: true }),
      supabase
        .from('ad_analytics')
        .select('*', { count: 'exact', head: true })
        .in('event_type', ['main_ad_click', 'sub_ad_click']),
    ]);

    if (videosRes.data) {
      setVideos(videosRes.data as VideoWithSubCount[]);
    }
    if (categoriesRes.data) {
      setCategories(categoriesRes.data as Category[]);
    }
    setTotalSubVideos(subCountRes.count ?? 0);
    setTotalAdClicks(clicksRes.count ?? 0);
  }, []);

  useEffect(() => {
    if (session) {
      void loadDashboardData();
    }
  }, [session, loadDashboardData]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0c] text-sm text-zinc-400">
        Checking session...
      </div>
    );
  }

  if (!session) {
    return <AdminLogin />;
  }

  const totalViews = videos.reduce((acc, v) => acc + (v.views_count || 0), 0);

  const tabs: { key: AdminTab; label: string; icon: typeof BarChart3 }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { key: 'videos', label: 'Video Manager', icon: Film },
    { key: 'categories', label: 'Categories', icon: FolderKanban },
    { key: 'r2', label: 'R2 Storage', icon: Cloud },
    { key: 'settings', label: 'Ad & Site Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-zinc-100">
      {/* Admin Topbar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0a0a0c]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#141418] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-amber-500/40 hover:text-amber-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Portal
            </Link>
            <h1 className="text-base font-bold text-white sm:text-lg">
              Admin Panel
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-zinc-400 sm:inline">
              {session.user.email}
            </span>
            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#141418] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-red-500/40 hover:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Tabs: Dashboard | Video Manager | Categories | R2 Storage | Ad & Site Settings */}
        <div className="mb-6 flex flex-wrap gap-2 border-b border-white/10 pb-4">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-amber-500 text-black shadow-md shadow-amber-500/20'
                    : 'bg-[#141418] text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-[#141418] p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Videos</span>
                <Film className="h-4 w-4 text-amber-400" />
              </div>
              <p className="mt-2 text-3xl font-bold text-white">{videos.length}</p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#141418] p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Sub-Videos</span>
                <Layers className="h-4 w-4 text-purple-400" />
              </div>
              <p className="mt-2 text-3xl font-bold text-white">{totalSubVideos}</p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#141418] p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Views</span>
                <Eye className="h-4 w-4 text-sky-400" />
              </div>
              <p className="mt-2 text-3xl font-bold text-white">
                {totalViews.toLocaleString()}
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#141418] p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Ad Clicks</span>
                <MousePointerClick className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="mt-2 text-3xl font-bold text-white">
                {totalAdClicks.toLocaleString()}
              </p>
            </div>
          </div>
        )}

        {activeTab === 'videos' && (
          <VideoManager
            videos={videos}
            categories={categories}
            onRefresh={loadDashboardData}
          />
        )}

        {activeTab === 'categories' && (
          <CategoryManager
            categories={categories}
            onRefresh={loadDashboardData}
          />
        )}

        {activeTab === 'r2' && <R2SettingsForm />}

        {activeTab === 'settings' && <SiteSettingsForm />}
      </main>
    </div>
  );
}
