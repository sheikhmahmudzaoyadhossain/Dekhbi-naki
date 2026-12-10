import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useAuth } from '../context/AuthContext';

const STORAGE_KEY = 'dn_ad_gate_v1';
const PENDING_KEY = 'dn_ad_pending_v1';
const ROTATION_KEY = 'dn_ad_rotation_idx';
const MIN_SESSION_UNLOCK_MS = 30 * 60 * 1000;
const MIN_AD_WAIT_MS = 5000;
const CLICK_COOLDOWN_MS = 3000;

interface GateRecord {
  clicks: number;
  lastValidClickAt?: number;
  unlockedUntil: number;
}

interface PendingAdClick {
  gateType: 'main' | 'sub';
  targetId: string;
  videoId: string;
  clicksRequired: number;
  clickStartedAt: number;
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

function readPending(): PendingAdClick | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingAdClick;
    return parsed && typeof parsed.clickStartedAt === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

function writePending(pending: PendingAdClick | null): void {
  try {
    if (!pending) {
      localStorage.removeItem(PENDING_KEY);
    } else {
      localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
    }
  } catch {
    // Ignore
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
  const [gateMessage, setGateMessage] = useState<string | null>(null);
  const pendingRef = useRef<PendingAdClick | null>(null);

  // Auto-clear gateMessage after 5 seconds
  useEffect(() => {
    if (!gateMessage) return;
    const timer = setTimeout(() => setGateMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [gateMessage]);

  const verifyPendingReturn = useCallback(() => {
    const pending = pendingRef.current ?? readPending();
    if (!pending) return;

    // Clear immediately so visibilitychange + window.focus never double-count
    pendingRef.current = null;
    writePending(null);

    const now = Date.now();
    const elapsed = now - pending.clickStartedAt;

    if (elapsed < MIN_AD_WAIT_MS) {
      setGateMessage(
        'অ্যাডটি সম্পূর্ণ লোড হতে অন্তত ৫ সেকেন্ড অপেক্ষা করুন, তারপর ফিরে আসুন।'
      );
      return;
    }

    const key = `${pending.gateType}:${pending.targetId}`;
    const store = readStore();
    let record: GateRecord | undefined = store[key];

    if (record && record.unlockedUntil > 0 && now >= record.unlockedUntil) {
      record = undefined;
    }

    const currentClicks = record?.clicks ?? 0;
    const nextClicks = currentClicks + 1;
    const cooldownMs = Math.max(1, settings.ad_cooldown_seconds || 30) * 1000;
    const sessionUnlockMs = Math.max(MIN_SESSION_UNLOCK_MS, cooldownMs);

    store[key] = {
      clicks: nextClicks,
      lastValidClickAt: now,
      unlockedUntil: nextClicks >= pending.clicksRequired ? now + sessionUnlockMs : 0,
    };
    writeStore(store);
    setTick((t) => t + 1);

    if (nextClicks >= pending.clicksRequired) {
      setGateMessage('ভিডিওটি আনলক হয়েছে! এখন আবার ক্লিক করে দেখুন।');
    } else {
      const remaining = pending.clicksRequired - nextClicks;
      setGateMessage(`সফল! আনলক করতে আরও ${remaining} বার ক্লিক করুন।`);
    }

    // Log valid ad click to Supabase
    const eventType = pending.gateType === 'main' ? 'main_ad_click' : 'sub_ad_click';
    void supabase
      .from('ad_analytics')
      .insert({ event_type: eventType, video_id: pending.videoId })
      .then(({ error }) => {
        if (error) console.error('Analytics log error:', error.message);
      });

    void supabase
      .rpc('increment_video_ad_click', { p_video_id: pending.videoId })
      .then(({ error }) => {
        if (error) console.error('Ad click RPC error:', error.message);
      });
  }, [settings.ad_cooldown_seconds]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        verifyPendingReturn();
      }
    };
    const onFocus = () => {
      verifyPendingReturn();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
    };
  }, [verifyPendingReturn]);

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

      if (
        record.clicks >= clicksRequired &&
        (record.unlockedUntil === 0 || now < record.unlockedUntil)
      ) {
        return { unlocked: true, clicksDone: record.clicks, clicksRequired };
      }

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

      // 3-second cooldown between valid clicks
      if (record?.lastValidClickAt && now - record.lastValidClickAt < CLICK_COOLDOWN_MS) {
        setGateMessage('অনুগ্রহ করে ৩ সেকেন্ড অপেক্ষা করে আবার ক্লিক করুন।');
        return { unlocked: false, clicksDone: currentClicks, clicksRequired };
      }

      // Record pending click and open ad tab; count only after >=5s return
      const pending: PendingAdClick = {
        gateType,
        targetId,
        videoId,
        clicksRequired,
        clickStartedAt: now,
      };
      pendingRef.current = pending;
      writePending(pending);

      window.open(adUrl, '_blank', 'noopener,noreferrer');

      return { unlocked: false, clicksDone: currentClicks, clicksRequired };
    },
    [
      isAdmin,
      settings.clicks_required_main,
      settings.clicks_required_sub,
      settings.ad_direct_links,
    ]
  );

  return { getGateStatus, triggerGate, gateMessage, clearGateMessage: () => setGateMessage(null) };
}
