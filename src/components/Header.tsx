import { useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Film, Search, ShieldCheck, X } from 'lucide-react';
import { useSiteSettings } from '../context/SiteSettingsContext';

interface HeaderProps {
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
}

export function Header({ searchQuery = '', onSearchChange }: HeaderProps) {
  const { settings } = useSiteSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const adContainerRef = useRef<HTMLDivElement>(null);

  // Inject optional header_ad_script HTML/JS safely when updated
  useEffect(() => {
    const container = adContainerRef.current;
    if (!container) return;
    container.innerHTML = '';

    if (!settings.header_ad_script?.trim()) return;

    const range = document.createRange();
    range.selectNode(container);
    const fragment = range.createContextualFragment(settings.header_ad_script);
    container.appendChild(fragment);
  }, [settings.header_ad_script]);

  const handleSearchInput = (value: string) => {
    if (onSearchChange) {
      onSearchChange(value);
    } else if (location.pathname !== '/') {
      navigate(`/?q=${encodeURIComponent(value)}`);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2.5 text-white transition-opacity hover:opacity-90"
          >
            {settings.logo_url ? (
              <img
                src={settings.logo_url}
                alt={settings.site_name}
                className="h-8 w-8 rounded-lg object-cover ring-1 ring-zinc-700"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-rose-500 to-orange-500 shadow-lg shadow-rose-500/20">
                <Film className="h-4 w-4 text-white" />
              </div>
            )}
            <span className="text-lg font-bold tracking-tight sm:text-xl">
              {settings.site_name}
            </span>
          </Link>

          {/* Search bar */}
          {onSearchChange && (
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchInput(e.target.value)}
                placeholder="Search videos..."
                className="w-full rounded-full border border-zinc-800 bg-[#18181b] py-2 pl-9 pr-9 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition-colors focus:border-rose-500/60 focus:ring-2 focus:ring-rose-500/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchInput('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Admin link */}
          <Link
            to="/admin"
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181b] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:bg-zinc-800 hover:text-white"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-rose-400" />
            <span className="hidden sm:inline">Admin</span>
          </Link>
        </div>
      </header>

      {/* Optional Header Banner Ad Slot */}
      {settings.header_ad_script?.trim() && (
        <div className="border-b border-zinc-800/60 bg-zinc-950/80 py-2">
          <div
            ref={adContainerRef}
            className="mx-auto flex max-w-7xl items-center justify-center px-4 text-center"
          />
        </div>
      )}
    </>
  );
}
