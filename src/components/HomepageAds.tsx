import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { AdUnit } from './AdUnit';

interface AdSectionProps {
  compact?: boolean;
}

/**
 * Renders all active Native Banner ad units (legacy + enabled ad_networks)
 * and optional Smartlink pill on public pages.
 * Automatically disabled for logged-in admins or on /admin routes.
 */
export function HomepageNativeBanner({ compact = false }: AdSectionProps) {
  const { settings } = useSiteSettings();
  const { isAdmin, authLoading } = useAuth();
  const { pathname } = useLocation();

  if (authLoading || isAdmin || pathname.startsWith('/admin')) {
    return null;
  }

  const nativeCodes: { key: string; code: string }[] = [];

  const legacyEnabled = settings.ad_native_banner_enabled !== false;
  if (legacyEnabled && settings.ad_native_banner_code?.trim()) {
    nativeCodes.push({ key: 'legacy-native', code: settings.ad_native_banner_code.trim() });
  }

  (settings.ad_networks ?? []).forEach((net, idx) => {
    if (net.enabled && net.native_banner_code?.trim()) {
      nativeCodes.push({ key: `${net.id}-${idx}-native`, code: net.native_banner_code.trim() });
    }
  });

  const smartlinkEnabled = settings.ad_smartlink_enabled !== false;
  const smartlink = smartlinkEnabled ? settings.ad_smartlink_url?.trim() : '';

  if (nativeCodes.length === 0 && !smartlink) return null;

  return (
    <section
      aria-label="Sponsored Native Content"
      className={
        compact
          ? 'w-full max-w-full overflow-hidden my-3 space-y-3'
          : 'max-w-7xl mx-auto px-3 sm:px-6 my-4 space-y-3'
      }
    >
      {nativeCodes.map((item) => (
        <AdUnit
          key={item.key}
          code={item.code}
          enabled
          variant="native"
        />
      ))}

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
 * Renders all active 300x250 / Display Banner units (legacy + enabled ad_networks)
 * in a clean centered container.
 * Automatically disabled for logged-in admins or on /admin routes.
 */
export function HomepageSideAndDisplayBanners({ compact = false }: AdSectionProps) {
  const { settings } = useSiteSettings();
  const { isAdmin, authLoading } = useAuth();
  const { pathname } = useLocation();

  if (authLoading || isAdmin || pathname.startsWith('/admin')) {
    return null;
  }

  const displayCodes: { key: string; code: string }[] = [];

  const legacyEnabled = settings.ad_sidebar_banner_enabled !== false;
  if (legacyEnabled && settings.ad_sidebar_banner_code?.trim()) {
    displayCodes.push({ key: 'legacy-display', code: settings.ad_sidebar_banner_code.trim() });
  }

  (settings.ad_networks ?? []).forEach((net, idx) => {
    if (net.enabled && net.banner_300x250_code?.trim()) {
      displayCodes.push({ key: `${net.id}-${idx}-display`, code: net.banner_300x250_code.trim() });
    }
  });

  if (displayCodes.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Sponsored Display Banner"
      className={
        compact
          ? 'w-full max-w-full overflow-hidden flex flex-col items-center gap-3 my-3'
          : 'max-w-7xl mx-auto px-3 sm:px-6 my-4 flex flex-wrap items-center justify-center gap-4'
      }
    >
      {displayCodes.map((item) => (
        <AdUnit
          key={item.key}
          code={item.code}
          enabled
          variant="display"
        />
      ))}
    </section>
  );
}
