import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Clock,
  Eye,
  FileText,
  Film,
  Flame,
  Home,
  Menu,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { supabase } from '../lib/supabase';

interface HeaderProps {
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  activeFilter?: string;
  onFilterSelect?: (filter: string) => void;
}

type LegalDoc = 'DMCA' | 'Privacy' | 'Terms' | null;

const LEGAL_CONTENT: Record<Exclude<LegalDoc, null>, { title: string; body: string }> = {
  DMCA: {
    title: 'DMCA Notice & Takedown Policy',
    body: 'We respect the intellectual property rights of others. If you believe that any content linked or embedded on this portal infringes your copyright, please contact the site administrator with the exact URL and proof of ownership for prompt removal.',
  },
  Privacy: {
    title: 'Privacy Policy',
    body: 'We do not sell personal data. Local browser storage is used strictly to remember your unlocked video session cooldowns. External sponsor links and embedded players may use their own standard cookies.',
  },
  Terms: {
    title: 'Terms of Service',
    body: 'By accessing this portal, you agree to use the service for lawful personal viewing only. All trademarks and media belong to their respective owners.',
  },
};

export function Header({
  searchQuery = '',
  onSearchChange,
  activeFilter,
  onFilterSelect,
}: HeaderProps) {
  const { settings } = useSiteSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDoc>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [settings.logo_url]);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setIsAdmin(Boolean(data.session));
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAdmin(Boolean(session));
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSearchInput = (value: string) => {
    if (onSearchChange) {
      onSearchChange(value);
    } else if (location.pathname !== '/') {
      navigate(`/?q=${encodeURIComponent(value)}`);
    }
  };

  const handleNavRoute = (path: string) => {
    setDrawerOpen(false);
    navigate(path);
  };

  const navItems = [
    { path: '/', label: 'Home', icon: Home },
    { path: '/videos', label: 'All Videos', icon: Film },
    { path: '/trending', label: 'Trending', icon: Flame },
    { path: '/latest', label: 'Latest', icon: Clock },
    { path: '/most-viewed', label: 'Most Viewed', icon: Eye },
    { path: '/fresh', label: 'Fresh in 24h', icon: Sparkles },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0a0a0c]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:grid sm:grid-cols-3 sm:gap-3 sm:px-6 sm:py-3">
          {/* Left on Desktop: Hamburger | Left on Mobile: Brand Logo */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="hidden h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#141418] text-zinc-200 transition-colors hover:border-amber-500/50 hover:text-amber-400 sm:inline-flex"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link
              to="/"
              onClick={() => onFilterSelect?.('all')}
              className="flex items-center gap-2 text-white transition-opacity hover:opacity-90 sm:hidden"
            >
              {settings.logo_url && !logoError ? (
                <img
                  src={settings.logo_url}
                  alt={settings.site_name}
                  onError={() => setLogoError(true)}
                  className="h-8 w-auto max-w-[120px] rounded-lg object-contain"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-black shadow-lg shadow-amber-500/25">
                  <TrendingUp className="h-4 w-4 stroke-[2.5]" />
                </div>
              )}
              <span className="truncate bg-gradient-to-r from-white via-zinc-100 to-amber-400 bg-clip-text text-base font-extrabold tracking-tight text-transparent">
                {settings.site_name}
              </span>
            </Link>
          </div>

          {/* Center on Desktop: Brand Logo */}
          <div className="hidden justify-center sm:flex">
            <Link
              to="/"
              onClick={() => onFilterSelect?.('all')}
              className="flex items-center gap-2.5 text-white transition-opacity hover:opacity-90"
            >
              {settings.logo_url && !logoError ? (
                <img
                  src={settings.logo_url}
                  alt={settings.site_name}
                  onError={() => setLogoError(true)}
                  className="h-9 w-auto max-w-[140px] rounded-lg object-contain"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-black shadow-lg shadow-amber-500/25">
                  <TrendingUp className="h-4 w-4 stroke-[2.5]" />
                </div>
              )}
              <span className="bg-gradient-to-r from-white via-zinc-100 to-amber-400 bg-clip-text text-xl font-extrabold tracking-tight text-transparent">
                {settings.site_name}
              </span>
            </Link>
          </div>

          {/* Right: Search + Admin + Mobile Hamburger */}
          <div className="flex shrink-0 items-center justify-end gap-2">
            {onSearchChange && (
              <>
                <div className="relative hidden w-56 md:block lg:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => handleSearchInput(e.target.value)}
                    placeholder="Search videos..."
                    className="w-full rounded-full border border-white/10 bg-[#141418] py-1.5 pl-9 pr-8 text-base text-zinc-100 placeholder-zinc-500 outline-none transition-colors focus:border-amber-500/60 focus:ring-2 focus:ring-amber-500/20 sm:text-xs"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => handleSearchInput('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-zinc-400 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setMobileSearchOpen((v) => !v)}
                  aria-label="Toggle search"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#141418] text-zinc-200 hover:border-amber-500/50 hover:text-amber-400 md:hidden"
                >
                  <Search className="h-4 w-4" />
                </button>
              </>
            )}

            {isAdmin && (
              <Link
                to="/admin"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-[#141418] px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-amber-500/50 hover:text-amber-400"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#141418] text-zinc-200 transition-colors hover:border-amber-500/50 hover:text-amber-400 sm:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mobile Expandable Search */}
        {onSearchChange && mobileSearchOpen && (
          <div className="border-t border-white/10 px-4 py-2.5 md:hidden">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => handleSearchInput(e.target.value)}
                placeholder="Search videos..."
                className="w-full rounded-full border border-white/10 bg-[#141418] py-2 pl-9 pr-9 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500/60"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchInput('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Slide-out Navigation Drawer */}
      <div
        className={`fixed inset-0 z-50 transition-opacity duration-300 ${
          drawerOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div
          onClick={() => setDrawerOpen(false)}
          className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        />

        <aside
          className={`relative flex h-full w-[82vw] max-w-xs flex-col justify-between border-r border-white/10 bg-[#0f0f13] p-5 pb-8 shadow-2xl transition-transform duration-300 ${
            drawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div>
            <div className="mb-6 flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-black">
                  <TrendingUp className="h-4 w-4 stroke-[2.5]" />
                </div>
                <span className="text-base font-bold text-white">
                  {settings.site_name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path && !activeFilter;
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => handleNavRoute(item.path)}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30'
                        : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="border-t border-white/10 pt-4">
            <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Legal & Info
            </p>
            <div className="flex flex-wrap gap-1.5 px-1">
              {(['DMCA', 'Privacy', 'Terms'] as const).map((doc) => (
                <button
                  key={doc}
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setLegalDoc(doc);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#141418] px-2.5 py-1 text-xs text-zinc-400 hover:border-amber-500/40 hover:text-amber-300"
                >
                  {doc === 'DMCA' ? (
                    <Shield className="h-3 w-3" />
                  ) : (
                    <FileText className="h-3 w-3" />
                  )}
                  {doc}
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Legal Info Modal */}
      {legalDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#141418] p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {LEGAL_CONTENT[legalDoc].title}
              </h3>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-zinc-300">
              {LEGAL_CONTENT[legalDoc].body}
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="rounded-xl bg-amber-500 px-4 py-1.5 text-xs font-semibold text-black hover:bg-amber-400"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
