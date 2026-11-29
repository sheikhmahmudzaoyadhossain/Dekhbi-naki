import { useEffect, useRef } from 'react';
import { ExternalLink } from 'lucide-react';
import { useSiteSettings } from '../context/SiteSettingsContext';

function useInjectHtmlScript(
  containerRef: React.RefObject<HTMLDivElement | null>,
  code: string | null | undefined
) {
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.innerHTML = '';

    const trimmed = code?.trim();
    if (!trimmed) return;

    const range = document.createRange();
    range.selectNode(container);
    const fragment = range.createContextualFragment(trimmed);
    container.appendChild(fragment);

    return () => {
      container.innerHTML = '';
    };
  }, [containerRef, code]);
}

/**
 * Injects Popunder & Social Bar scripts strictly on the Homepage
 * and removes them on unmount when navigating away from /.
 */
export function HomepageFloatingScripts() {
  const { settings } = useSiteSettings();
  const popunderRef = useRef<HTMLDivElement>(null);
  const socialBarRef = useRef<HTMLDivElement>(null);

  useInjectHtmlScript(popunderRef, settings.ad_popunder_code);
  useInjectHtmlScript(socialBarRef, settings.ad_social_bar_code);

  if (!settings.ad_popunder_code?.trim() && !settings.ad_social_bar_code?.trim()) {
    return null;
  }

  return (
    <div data-homepage-ads="floating" className="contents">
      <div ref={popunderRef} />
      <div ref={socialBarRef} />
    </div>
  );
}

/**
 * Dedicated centered Native Banner slot placed between homepage sections.
 */
export function HomepageNativeBanner() {
  const { settings } = useSiteSettings();
  const nativeRef = useRef<HTMLDivElement>(null);

  useInjectHtmlScript(nativeRef, settings.ad_native_banner_code);

  const hasNative = Boolean(settings.ad_native_banner_code?.trim());
  const hasSmartlink = Boolean(settings.ad_smartlink_url?.trim());

  if (!hasNative && !hasSmartlink) return null;

  return (
    <section
      data-homepage-ads="native"
      className="mx-auto flex max-w-4xl flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#141418]/70 p-4 text-center"
    >
      {hasNative && (
        <div
          ref={nativeRef}
          className="flex w-full items-center justify-center overflow-hidden"
        />
      )}

      {hasSmartlink && (
        <a
          href={settings.ad_smartlink_url!}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20"
        >
          <span>Sponsored Link</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      )}
    </section>
  );
}

/**
 * Side / Display Banner:
 * - On wide desktop screens (2xl+), renders in fixed side rails outside the main max-w-7xl container.
 * - On smaller screens/mobile, renders in a clean non-overlapping bottom slot.
 */
export function HomepageSideAndDisplayBanners() {
  const { settings } = useSiteSettings();
  const leftRailRef = useRef<HTMLDivElement>(null);
  const rightRailRef = useRef<HTMLDivElement>(null);
  const mobileSlotRef = useRef<HTMLDivElement>(null);

  useInjectHtmlScript(leftRailRef, settings.ad_sidebar_banner_code);
  useInjectHtmlScript(rightRailRef, settings.ad_sidebar_banner_code);
  useInjectHtmlScript(mobileSlotRef, settings.ad_sidebar_banner_code);

  if (!settings.ad_sidebar_banner_code?.trim()) return null;

  return (
    <>
      {/* Wide Desktop Side Rails (outside max-w-7xl content container, never overlapping cards) */}
      <aside
        data-homepage-ads="sidebar-left"
        className="pointer-events-auto fixed left-3 top-24 z-20 hidden w-36 overflow-hidden rounded-xl border border-white/10 bg-[#141418]/90 p-2 2xl:block"
      >
        <div ref={leftRailRef} className="flex justify-center" />
      </aside>

      <aside
        data-homepage-ads="sidebar-right"
        className="pointer-events-auto fixed right-3 top-24 z-20 hidden w-36 overflow-hidden rounded-xl border border-white/10 bg-[#141418]/90 p-2 2xl:block"
      >
        <div ref={rightRailRef} className="flex justify-center" />
      </aside>

      {/* Non-overlapping Footer Display Slot on < 2xl screens */}
      <section
        data-homepage-ads="display-footer"
        className="mx-auto mt-6 flex max-w-4xl items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#141418]/70 p-4 2xl:hidden"
      >
        <div ref={mobileSlotRef} className="flex w-full justify-center" />
      </section>
    </>
  );
}
