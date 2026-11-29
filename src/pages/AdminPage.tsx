import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import {
  ArrowLeft,
  BarChart3,
  Eye,
  Film,
  Layers,
  LogOut,
  MousePointerClick,
  Settings,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { VideoWithSubCount } from '../types/database';
import { AdminLogin } from '../components/admin/AdminLogin';
import { VideoManager } from '../components/admin/VideoManager';
import { SiteSettingsForm } from '../components/admin/SiteSettingsForm';

type AdminTab = 'dashboard' | 'videos' | 'settings';

export function AdminPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');

  const [videos, setVideos] = useState<VideoWithSubCount[]>([]);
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
    const [videosRes, subCountRes, clicksRes] = await Promise.all([
      supabase
        .from('videos')
        .select('*, sub_videos(count)')
        .order('created_at', { ascending: false }),
      supabase.from('sub_videos').select('*', { count: 'exact', head: true }),
      supabase
        .from('ad_analytics')
        .select('*', { count: 'exact', head: true })
        .in('event_type', ['main_ad_click', 'sub_ad_click']),
    ]);

    if (videosRes.data) {
      setVideos(videosRes.data as VideoWithSubCount[]);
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
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] text-sm text-zinc-400">
        Checking session...
      </div>
    );
  }

  if (!session) {
    return <AdminLogin />;
  }

  const totalViews = videos.reduce((acc, v) => acc + (v.views_count || 0), 0);

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      {/* Admin Topbar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-[#09090b]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181b] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-white"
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181b] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-red-500/40 hover:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Tabs */}
        <div className="mb-6 flex flex-wrap gap-2 border-b border-zinc-800 pb-4">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'dashboard'
                ? 'bg-rose-500 text-white'
                : 'bg-[#18181b] text-zinc-400 hover:text-white'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('videos')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'videos'
                ? 'bg-rose-500 text-white'
                : 'bg-[#18181b] text-zinc-400 hover:text-white'
            }`}
          >
            <Film className="h-4 w-4" />
            Video Manager
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'settings'
                ? 'bg-rose-500 text-white'
                : 'bg-[#18181b] text-zinc-400 hover:text-white'
            }`}
          >
            <Settings className="h-4 w-4" />
            Ad & Site Settings
          </button>
        </div>

        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-zinc-800 bg-[#18181b] p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Videos</span>
                <Film className="h-4 w-4 text-rose-400" />
              </div>
              <p className="mt-2 text-3xl font-bold text-white">{videos.length}</p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-[#18181b] p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Sub-Videos</span>
                <Layers className="h-4 w-4 text-amber-400" />
              </div>
              <p className="mt-2 text-3xl font-bold text-white">{totalSubVideos}</p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-[#18181b] p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Views</span>
                <Eye className="h-4 w-4 text-sky-400" />
              </div>
              <p className="mt-2 text-3xl font-bold text-white">
                {totalViews.toLocaleString()}
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-[#18181b] p-5">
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
          <VideoManager videos={videos} onRefresh={loadDashboardData} />
        )}

        {activeTab === 'settings' && <SiteSettingsForm />}
      </main>
    </div>
  );
}
