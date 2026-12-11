import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { AdUnit } from './AdUnit';

export interface ActiveAdCode {
  key: string;
  code: string;
}

export function useActiveAds() {
  const { settings } = useSiteSettings();
  const { isAdmin, authLoading } = useAuth();
  const { pathname } = useLocation();

  const isBlocked = authLoading || isAdmin || pathname.startsWith('/admin');

  if (isBlocked) {
    return {
      isBlocked: true,
      displayCodes: [] as ActiveAdCode[],
      nativeCodes: [] as ActiveAdCode[],
      smartlink: '',
    };
  }

  const displayCodes: ActiveAdCode[] = [];
  if (settings.ad_sidebar_banner_enabled !== false && settings.ad_sidebar_banner_code?.trim()) {
    displayCodes.push({ key: 'legacy-display', code: settings.ad_sidebar_banner_code.trim() });
  }
  (settings.ad_networks ?? []).forEach((net, idx) => {
    if (net.enabled && net.banner_300x250_code?.trim()) {
      displayCodes.push({ key: `${net.id}-${idx}-display`, code: net.banner_300x250_code.trim() });
    }
  });

  const nativeCodes: ActiveAdCode[] = [];
  if (settings.ad_native_banner_enabled !== false && settings.ad_native_banner_code?.trim()) {
    nativeCodes.push({ key: 'legacy-native', code: settings.ad_native_banner_code.trim() });
  }
  (settings.ad_networks ?? []).forEach((net, idx) => {
    if (net.enabled && net.native_banner_code?.trim()) {
      nativeCodes.push({ key: `${net.id}-${idx}-native`, code: net.native_banner_code.trim() });
    }
  });

  const smartlink =
    settings.ad_smartlink_enabled !== false ? settings.ad_smartlink_url?.trim() || '' : '';

  return { isBlocked: false, displayCodes, nativeCodes, smartlink };
}

interface AdSectionProps {
  compact?: boolean;
  slotIndex?: number;
  fromIndex?: number;
}

function sliceItems<T>(items: T[], slotIndex?: number, fromIndex?: number): T[] {
  if (slotIndex !== undefined) {
    return items[slotIndex] ? [items[slotIndex]] : [];
  }
  if (fromIndex !== undefined) {
    return items.slice(fromIndex);
  }
  return items;
}

/**
 * Renders Native Banner ad units (legacy + enabled ad_networks)
 * with optional slot distribution so multiple networks never collide.
 * Automatically disabled for logged-in admins or on /admin routes.
 */
export function HomepageNativeBanner({
  compact = false,
  slotIndex,
  fromIndex,
}: AdSectionProps) {
  const { isBlocked, nativeCodes, smartlink } = useActiveAds();
  if (isBlocked) return null;

  const selected = sliceItems(nativeCodes, slotIndex, fromIndex);
  const showSmartlink =
    Boolean(smartlink) &&
    (slotIndex === undefined ? fromIndex === undefined || fromIndex === 0 : slotIndex === 0);

  if (selected.length === 0 && !showSmartlink) return null;

  return (
    <section
      aria-label="Sponsored Native Content"
      className={
        compact
          ? 'w-full max-w-full overflow-hidden my-6 space-y-6'
          : 'max-w-7xl mx-auto px-3 sm:px-6 my-6 space-y-6'
      }
    >
      {selected.map((item) => (
        <AdUnit
          key={item.key}
          code={item.code}
          enabled
          variant="native"
        />
      ))}

      {showSmartlink && (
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
 * Renders 300x250 / Display Banner units (legacy + enabled ad_networks)
 * with optional slot distribution for left/right sidebars and mobile slots.
 * Automatically disabled for logged-in admins or on /admin routes.
 */
export function HomepageSideAndDisplayBanners({
  compact = false,
  slotIndex,
  fromIndex,
}: AdSectionProps) {
  const { isBlocked, displayCodes } = useActiveAds();
  if (isBlocked) return null;

  const selected = sliceItems(displayCodes, slotIndex, fromIndex);
  if (selected.length === 0) return null;

  return (
    <section
      aria-label="Sponsored Display Banner"
      className={
        compact
          ? 'w-full max-w-full overflow-hidden flex flex-col items-center gap-4 my-3'
          : 'max-w-7xl mx-auto px-3 sm:px-6 my-6 flex flex-wrap items-center justify-center gap-6'
      }
    >
      {selected.map((item) => (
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
