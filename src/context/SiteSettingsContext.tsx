import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { SiteSettings } from '../types/database';

const DEFAULT_SETTINGS: SiteSettings = {
  id: 1,
  site_name: 'Dekhbi Naki',
  logo_url: null,
  ad_direct_links: [],
  clicks_required_main: 1,
  clicks_required_sub: 1,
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
