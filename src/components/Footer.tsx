import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp } from 'lucide-react';
import { useSiteSettings } from '../context/SiteSettingsContext';

export function Footer() {
  const { settings } = useSiteSettings();
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [settings.logo_url]);

  const currentYear = new Date().getFullYear();

  return (
    <footer className="mt-14 bg-[#0a0a0c]">
      {/* Glowing horizontal amber-to-gold gradient divider */}
      <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-amber-500/80 to-transparent shadow-[0_0_16px_rgba(245,158,11,0.6)]" />

      <div className="mx-auto max-w-5xl px-4 py-10 text-center sm:px-6">
        {/* Centered Brand */}
        <Link
          to="/"
          className="inline-flex items-center justify-center gap-2.5 text-white transition-opacity hover:opacity-90"
        >
          {settings.logo_url && !logoError ? (
            <img
              src={settings.logo_url}
              alt={settings.site_name}
              onError={() => setLogoError(true)}
              className="h-8 w-auto max-w-[140px] rounded-lg object-contain"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-black shadow-lg shadow-amber-500/25">
              <TrendingUp className="h-4 w-4 stroke-[2.5]" />
            </div>
          )}
          <span className="bg-gradient-to-r from-white via-zinc-100 to-amber-400 bg-clip-text text-lg font-extrabold tracking-tight text-transparent">
            {settings.site_name}
          </span>
        </Link>

        {/* Inner Divider */}
        <div className="mx-auto my-5 max-w-md border-t border-white/10" />

        {/* Copyright */}
        <p className="text-xs font-medium text-zinc-400">
          © {currentYear} {settings.site_name}. All rights reserved.
        </p>

        {/* Disclaimer */}
        <div className="mt-2.5 space-y-0.5 text-[11px] leading-relaxed text-zinc-500">
          <p>
            All videos belong to their respective copyright holders and are shared for
            promotional purposes only.
          </p>
          <p>We do not host any videos on our servers.</p>
        </div>
      </div>
    </footer>
  );
}
