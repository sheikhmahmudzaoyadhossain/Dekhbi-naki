export type VideoType = 'embed' | 'direct' | 'external';

export interface AdNetworkConfig {
  id: string; // 'adsterra' | 'hilltopads' | 'exoclick' | 'trafficstars' | 'monetag' | 'juicyads' | 'clickadu' | 'custom'
  name: string;
  enabled: boolean;
  direct_links: string[];
  popunder_code: string;
  social_bar_code: string; // Social Bar / In-Page Push / MultiTag
  banner_300x250_code: string;
  native_banner_code: string;
}

export interface SiteSettings {
  id: number;
  site_name: string;
  logo_url: string | null;
  ad_direct_links: string[];
  ad_networks: AdNetworkConfig[];
  clicks_required_main: number;
  clicks_required_sub: number;
  ad_clicks_short_video: number;
  ad_clicks_long_video: number;
  ad_cooldown_minutes: number;
  ad_cooldown_seconds: number;
  header_ad_script: string | null;
  ad_popunder_code: string | null;
  ad_social_bar_code: string | null;
  ad_native_banner_code: string | null;
  ad_sidebar_banner_code: string | null;
  ad_smartlink_url: string | null;
  ad_popunder_enabled: boolean;
  ad_social_bar_enabled: boolean;
  ad_native_banner_enabled: boolean;
  ad_sidebar_banner_enabled: boolean;
  ad_smartlink_enabled: boolean;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  created_at: string;
}

export interface R2Settings {
  id: number;
  enabled: boolean;
  account_id: string | null;
  access_key_id: string | null;
  secret_access_key: string | null;
  bucket_name: string | null;
  public_url: string | null;
  updated_at: string;
}

export interface Video {
  id: string;
  title: string;
  slug: string;
  thumbnail_url: string;
  category: string;
  description: string | null;
  main_video_url: string | null;
  video_type: VideoType;
  custom_ad_link: string | null;
  duration: string;
  is_featured: boolean;
  is_fresh: boolean;
  views_count: number;
  ad_clicks: number;
  is_published: boolean;
  created_at: string;
}

export interface VideoWithSubCount extends Video {
  sub_videos?: Array<{
    count?: number;
    video_url?: string;
    video_type?: VideoType;
  }>;
}

export interface SubVideo {
  id: string;
  video_id: string;
  title: string;
  thumbnail_url: string | null;
  video_url: string;
  video_type: VideoType;
  duration?: string | null;
  sort_order: number;
  created_at: string;
}

export type AdEventType = 'main_ad_click' | 'sub_ad_click' | 'video_view';

export interface AdAnalyticsEvent {
  id: string;
  event_type: AdEventType;
  video_id: string | null;
  created_at: string;
}

export interface AnalyticsEvent {
  id: string;
  video_id: string;
  event_type: 'view' | 'ad_click';
  created_at: string;
}

export type R2SyncJobStatus = 'idle' | 'running' | 'stopped' | 'completed' | 'failed';

export interface R2SyncJob {
  id: string;
  status: R2SyncJobStatus;
  total_items: number;
  synced_count: number;
  skipped_count: number;
  failed_count: number;
  last_error: string | null;
  started_at: string;
  updated_at: string;
}
