import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { AdNetworkConfig, SiteSettings } from '../types/database';

function normalizeAdNetworks(raw: unknown): AdNetworkConfig[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : 'custom',
      name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : 'Custom Network',
      enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
      direct_links: Array.isArray(item.direct_links)
        ? item.direct_links.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
        : [],
      popunder_code: typeof item.popunder_code === 'string' ? item.popunder_code : '',
      social_bar_code: typeof item.social_bar_code === 'string' ? item.social_bar_code : '',
      banner_300x250_code: typeof item.banner_300x250_code === 'string' ? item.banner_300x250_code : '',
      native_banner_code: typeof item.native_banner_code === 'string' ? item.native_banner_code : '',
    }));
}

const DEFAULT_SETTINGS: SiteSettings = {
  id: 1,
  site_name: 'Dekhbi Naki',
  logo_url: null,
  ad_direct_links: [],
  ad_networks: [],
  clicks_required_main: 1,
  clicks_required_sub: 1,
  ad_clicks_short_video: 1,
  ad_clicks_long_video: 2,
  ad_cooldown_minutes: 10,
  ad_cooldown_seconds: 30,
  header_ad_script: null,
  ad_popunder_code: null,
  ad_social_bar_code: null,
  ad_native_banner_code: null,
  ad_sidebar_banner_code: null,
  ad_smartlink_url: null,
  ad_popunder_enabled: true,
  ad_social_bar_enabled: true,
  ad_native_banner_enabled: true,
  ad_sidebar_banner_enabled: true,
  ad_smartlink_enabled: true,
  updated_at: new Date().toISOString(),
};

interface SiteSettingsContextValue {
  settings: SiteSettings;
  loading: boolean;
  refreshSettings: () => Promise<void>;
}

const SiteSettingsContext = createContext<SiteSettingsContextValue>({
  settings: DEFAULT_SETTINGS,
  loading: true,
  refreshSettings: async () => {},
});

export function SiteSettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const refreshSettings = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('site_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (!error && data) {
        setSettings({
          ...DEFAULT_SETTINGS,
          ...data,
          ad_popunder_enabled: data.ad_popunder_enabled ?? true,
          ad_social_bar_enabled: data.ad_social_bar_enabled ?? true,
          ad_native_banner_enabled: data.ad_native_banner_enabled ?? true,
          ad_sidebar_banner_enabled: data.ad_sidebar_banner_enabled ?? true,
          ad_smartlink_enabled: data.ad_smartlink_enabled ?? true,
          ad_direct_links: Array.isArray(data.ad_direct_links)
            ? data.ad_direct_links.filter((u: unknown): u is string => typeof u === 'string' && u.trim().length > 0)
            : [],
          ad_networks: normalizeAdNetworks(data.ad_networks),
          ad_clicks_short_video:
            typeof data.ad_clicks_short_video === 'number'
              ? data.ad_clicks_short_video
              : data.clicks_required_sub ?? 1,
          ad_clicks_long_video:
            typeof data.ad_clicks_long_video === 'number'
              ? data.ad_clicks_long_video
              : 2,
        });
      }
    } catch (err) {
      console.error('Failed to fetch site settings:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  useEffect(() => {
    document.title = settings.site_name?.trim() || 'Dekhbi Naki';

    const logoUrl = settings.logo_url?.trim();
    if (!logoUrl) return;

    const upsertIconLink = (rel: string) => {
      let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (!link) {
        link = document.createElement('link');
        link.rel = rel;
        document.head.appendChild(link);
      }
      link.href = logoUrl;
    };

    upsertIconLink('icon');
    upsertIconLink('apple-touch-icon');
  }, [settings.site_name, settings.logo_url]);

  return (
    <SiteSettingsContext.Provider value={{ settings, loading, refreshSettings }}>
      {children}
    </SiteSettingsContext.Provider>
  );
}

export function useSiteSettings() {
  return useContext(SiteSettingsContext);
}
