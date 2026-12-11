import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { AdUnit } from './AdUnit';

interface AdSectionProps {
  compact?: boolean;
}

/**
 * Renders the Native Banner ad unit (and optional Smartlink pill) on public pages.
 * Automatically disabled for logged-in admins or on /admin routes.
 */
export function HomepageNativeBanner({ compact = false }: AdSectionProps) {
  const { settings } = useSiteSettings();
  const { isAdmin, authLoading } = useAuth();
  const { pathname } = useLocation();

  if (authLoading || isAdmin || pathname.startsWith('/admin')) {
    return null;
  }

  const nativeEnabled = settings.ad_native_banner_enabled !== false;
  const hasNative = Boolean(nativeEnabled && settings.ad_native_banner_code?.trim());
  const smartlinkEnabled = settings.ad_smartlink_enabled !== false;
  const smartlink = smartlinkEnabled ? settings.ad_smartlink_url?.trim() : '';

  if (!hasNative && !smartlink) return null;

  return (
    <section
      aria-label="Sponsored Native Content"
      className={
        compact
          ? 'w-full max-w-full overflow-hidden my-3'
          : 'max-w-7xl mx-auto px-3 sm:px-6 my-4'
      }
    >
      {hasNative && (
        <AdUnit
          code={settings.ad_native_banner_code}
          enabled={nativeEnabled}
          variant="native"
        />
      )}

      {smartlink && (
        <div className="flex justify-center mt-2">
          <a
            href={smartlink}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-semibold transition-colors"
          >
            Sponsored Link
          </a>
        </div>
      )}
    </section>
  );
}

/**
 * Renders the Display Banner (e.g., 300x250 / 320x50) in a clean centered container.
 * Automatically disabled for logged-in admins or on /admin routes.
 */
export function HomepageSideAndDisplayBanners({ compact = false }: AdSectionProps) {
  const { settings } = useSiteSettings();
  const { isAdmin, authLoading } = useAuth();
  const { pathname } = useLocation();

  if (authLoading || isAdmin || pathname.startsWith('/admin')) {
    return null;
  }

  const displayEnabled = settings.ad_sidebar_banner_enabled !== false;
  if (!displayEnabled || !settings.ad_sidebar_banner_code?.trim()) {
    return null;
  }

  return (
    <section
      aria-label="Sponsored Display Banner"
      className={
        compact
          ? 'w-full max-w-full overflow-hidden flex justify-center my-3'
          : 'max-w-7xl mx-auto px-3 sm:px-6 my-4'
      }
    >
      <AdUnit
        code={settings.ad_sidebar_banner_code}
        enabled={displayEnabled}
        variant="display"
      />
    </section>
  );
}
