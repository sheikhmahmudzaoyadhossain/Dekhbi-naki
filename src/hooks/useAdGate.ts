import { useCallback, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useAuth } from '../context/AuthContext';

const STORAGE_KEY = 'dn_ad_gate_v1';
const ROTATION_KEY = 'dn_ad_rotation_idx';
// Keep an unlocked video unlocked for at least 30 minutes during the viewing session
const MIN_SESSION_UNLOCK_MS = 30 * 60 * 1000;

interface GateRecord {
  clicks: number;
  lastClickAt: number;
  unlockedUntil: number;
}

type GateStore = Record<string, GateRecord>;

function readStore(): GateStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

function writeStore(store: GateStore): void {
  try {
    const now = Date.now();
    const cleaned: GateStore = {};
    for (const [k, v] of Object.entries(store)) {
      if (
        v &&
        typeof v.clicks === 'number' &&
        (v.unlockedUntil === 0 || v.unlockedUntil > now)
      ) {
        cleaned[k] = v;
      }
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // Ignore storage quota errors
  }
}

function getNextRotatedAdLink(links: string[]): string | null {
  const valid = links.map((l) => l.trim()).filter(Boolean);
  if (valid.length === 0) return null;
  try {
    const rawIdx = localStorage.getItem(ROTATION_KEY);
    const idx = rawIdx ? parseInt(rawIdx, 10) : 0;
    const safeIdx = Number.isFinite(idx) && idx >= 0 ? idx % valid.length : 0;
    localStorage.setItem(ROTATION_KEY, String((safeIdx + 1) % valid.length));
    return valid[safeIdx];
  } catch {
    return valid[0];
  }
}

export interface GateCheckParams {
  gateType: 'main' | 'sub';
  targetId: string;
  videoId: string;
  customAdLink?: string | null;
}

export interface GateCheckResult {
  unlocked: boolean;
  clicksDone: number;
  clicksRequired: number;
}

export function useAdGate() {
  const { settings } = useSiteSettings();
  const { isAdmin } = useAuth();
  const [, setTick] = useState(0);

  const getGateStatus = useCallback(
    (gateType: 'main' | 'sub', targetId: string, customAdLink?: string | null) => {
      if (isAdmin) {
        return { unlocked: true, clicksDone: 0, clicksRequired: 0 };
      }

      const clicksRequired =
        gateType === 'main' ? settings.clicks_required_main : settings.clicks_required_sub;
      const hasAdLink =
        Boolean(customAdLink?.trim()) || settings.ad_direct_links.length > 0;

      if (clicksRequired <= 0 || !hasAdLink) {
        return { unlocked: true, clicksDone: clicksRequired, clicksRequired };
      }

      const key = `${gateType}:${targetId}`;
      const store = readStore();
      const record = store[key];
      const now = Date.now();

      if (!record) {
        return { unlocked: false, clicksDone: 0, clicksRequired };
      }

      // If unlocked for this viewing session, stay unlocked even after short ad_cooldown_seconds
      if (record.clicks >= clicksRequired && (record.unlockedUntil === 0 || now < record.unlockedUntil)) {
        return { unlocked: true, clicksDone: record.clicks, clicksRequired };
      }

      // Session unlock expired
      if (record.unlockedUntil > 0 && now >= record.unlockedUntil) {
        return { unlocked: false, clicksDone: 0, clicksRequired };
      }

      return {
        unlocked: false,
        clicksDone: Math.min(record.clicks, clicksRequired),
        clicksRequired,
      };
    },
    [
      isAdmin,
      settings.clicks_required_main,
      settings.clicks_required_sub,
      settings.ad_direct_links.length,
    ]
  );

  const triggerGate = useCallback(
    ({ gateType, targetId, videoId, customAdLink }: GateCheckParams): GateCheckResult => {
      if (isAdmin) {
        return { unlocked: true, clicksDone: 0, clicksRequired: 0 };
      }

      const clicksRequired =
        gateType === 'main' ? settings.clicks_required_main : settings.clicks_required_sub;

      const adUrl =
        customAdLink?.trim() || getNextRotatedAdLink(settings.ad_direct_links);

      if (clicksRequired <= 0 || !adUrl) {
        return { unlocked: true, clicksDone: clicksRequired, clicksRequired };
      }

      const key = `${gateType}:${targetId}`;
      const store = readStore();
      const now = Date.now();
      let record: GateRecord | undefined = store[key];

      // Reset only if the full viewing session unlock expired
      if (record && record.unlockedUntil > 0 && now >= record.unlockedUntil) {
        record = undefined;
      }

      const currentClicks = record?.clicks ?? 0;
      const isCurrentlyUnlocked =
        Boolean(record) &&
        currentClicks >= clicksRequired &&
        (record!.unlockedUntil === 0 || record!.unlockedUntil > now);

      if (isCurrentlyUnlocked) {
        return { unlocked: true, clicksDone: currentClicks, clicksRequired };
      }

      // Not unlocked yet -> increment click, open ad in new tab, log analytics
      const nextClicks = currentClicks + 1;
      const cooldownMs = Math.max(1, settings.ad_cooldown_seconds || 30) * 1000;
      const sessionUnlockMs = Math.max(MIN_SESSION_UNLOCK_MS, cooldownMs);

      store[key] = {
        clicks: nextClicks,
        lastClickAt: now,
        unlockedUntil: nextClicks >= clicksRequired ? now + sessionUnlockMs : 0,
      };
      writeStore(store);
      setTick((t) => t + 1);

      // Open Direct Link Ad in a new tab; keep user on current page
      window.open(adUrl, '_blank', 'noopener,noreferrer');

      // Log analytics asynchronously without blocking UI
      const eventType = gateType === 'main' ? 'main_ad_click' : 'sub_ad_click';
      void supabase
        .from('ad_analytics')
        .insert({ event_type: eventType, video_id: videoId })
        .then(({ error }) => {
          if (error) console.error('Analytics log error:', error.message);
        });

      void supabase
        .rpc('increment_video_ad_click', { p_video_id: videoId })
        .then(({ error }) => {
          if (error) console.error('Ad click RPC error:', error.message);
        });

      return { unlocked: false, clicksDone: nextClicks, clicksRequired };
    },
    [
      isAdmin,
      settings.clicks_required_main,
      settings.clicks_required_sub,
      settings.ad_direct_links,
      settings.ad_cooldown_seconds,
    ]
  );

  return { getGateStatus, triggerGate };
}
