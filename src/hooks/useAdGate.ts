import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useAuth } from '../context/AuthContext';

const STORAGE_KEY = 'dn_ad_gate_v1';
const PENDING_KEY = 'dn_ad_pending_v1';
const ROTATION_KEY = 'dn_ad_rotation_idx';
const MIN_SESSION_UNLOCK_MS = 30 * 60 * 1000;

const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBanglaDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BANGLA_DIGITS[Number(d)] ?? d);
}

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

export interface GateStatusResult {
  unlocked: boolean;
  clicksDone: number;
  clicksRequired: number;
  remainingClicks: number;
}

export function useAdGate() {
  const { settings } = useSiteSettings();
  const { isAdmin } = useAuth();
  const [, setTick] = useState(0);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const pendingRef = useRef<PendingAdClick | null>(null);

  // Dynamic values from site_settings with safe defaults (3s cooldown, 2 sub clicks)
  const cooldownSeconds =
    typeof settings.ad_cooldown_seconds === 'number' && settings.ad_cooldown_seconds > 0
      ? settings.ad_cooldown_seconds
      : 3;
  const subClicksRequired =
    typeof settings.clicks_required_sub === 'number' && settings.clicks_required_sub >= 0
      ? settings.clicks_required_sub
      : 2;
  const mainClicksRequired =
    typeof settings.clicks_required_main === 'number' && settings.clicks_required_main >= 0
      ? settings.clicks_required_main
      : 1;

  const waitMs = cooldownSeconds * 1000;

  // Combine legacy direct links and all direct links from enabled ad networks
  const allDirectLinks = Array.from(
    new Set([
      ...(settings.ad_direct_links ?? []).map((u) => u.trim()).filter(Boolean),
      ...(settings.ad_networks ?? [])
        .filter((net) => net.enabled)
        .flatMap((net) => net.direct_links ?? [])
        .map((u) => u.trim())
        .filter(Boolean),
    ])
  );

  useEffect(() => {
    if (!warningMessage) return;
    const timer = setTimeout(() => setWarningMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [warningMessage]);

  const verifyPendingReturn = useCallback(() => {
    const pending = pendingRef.current ?? readPending();
    if (!pending) return;

    // Clear immediately so visibilitychange + window.focus never double-count
    pendingRef.current = null;
    writePending(null);

    const now = Date.now();
    const elapsed = now - pending.clickStartedAt;

    if (elapsed < waitMs) {
      setWarningMessage(
        `অ্যাডটি রান করে ${toBanglaDigits(cooldownSeconds)} সেকেন্ড অপেক্ষা করুন, তারপর ফিরে আসুন।`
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
    const sessionUnlockMs = Math.max(MIN_SESSION_UNLOCK_MS, waitMs);

    store[key] = {
      clicks: nextClicks,
      lastValidClickAt: now,
      unlockedUntil: nextClicks >= pending.clicksRequired ? now + sessionUnlockMs : 0,
    };
    writeStore(store);
    setTick((t) => t + 1);

    if (nextClicks >= pending.clicksRequired) {
      setWarningMessage('ভিডিওটি আনলক হয়েছে! এখন আবার ক্লিক করে দেখুন।');
    } else {
      const remaining = pending.clicksRequired - nextClicks;
      setWarningMessage(
        `সফল! আনলক করতে আরও ${toBanglaDigits(remaining)}টি অ্যাড ক্লিক করুন।`
      );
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
  }, [cooldownSeconds, waitMs]);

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
    (
      gateType: 'main' | 'sub',
      targetId: string,
      customAdLink?: string | null
    ): GateStatusResult => {
      if (isAdmin) {
        return { unlocked: true, clicksDone: 0, clicksRequired: 0, remainingClicks: 0 };
      }

      const clicksRequired = gateType === 'main' ? mainClicksRequired : subClicksRequired;
      const hasAdLink =
        Boolean(customAdLink?.trim()) || allDirectLinks.length > 0;

      if (clicksRequired <= 0 || !hasAdLink) {
        return {
          unlocked: true,
          clicksDone: clicksRequired,
          clicksRequired,
          remainingClicks: 0,
        };
      }

      const key = `${gateType}:${targetId}`;
      const store = readStore();
      const record = store[key];
      const now = Date.now();

      if (!record) {
        return {
          unlocked: false,
          clicksDone: 0,
          clicksRequired,
          remainingClicks: clicksRequired,
        };
      }

      if (
        record.clicks >= clicksRequired &&
        (record.unlockedUntil === 0 || now < record.unlockedUntil)
      ) {
        return {
          unlocked: true,
          clicksDone: record.clicks,
          clicksRequired,
          remainingClicks: 0,
        };
      }

      if (record.unlockedUntil > 0 && now >= record.unlockedUntil) {
        return {
          unlocked: false,
          clicksDone: 0,
          clicksRequired,
          remainingClicks: clicksRequired,
        };
      }

      const clicksDone = Math.min(record.clicks, clicksRequired);
      return {
        unlocked: false,
        clicksDone,
        clicksRequired,
        remainingClicks: Math.max(0, clicksRequired - clicksDone),
      };
    },
    [isAdmin, mainClicksRequired, subClicksRequired, allDirectLinks.length]
  );

  const triggerGate = useCallback(
    ({ gateType, targetId, videoId, customAdLink }: GateCheckParams): GateStatusResult => {
      if (isAdmin) {
        return { unlocked: true, clicksDone: 0, clicksRequired: 0, remainingClicks: 0 };
      }

      const clicksRequired = gateType === 'main' ? mainClicksRequired : subClicksRequired;

      const adUrl =
        customAdLink?.trim() || getNextRotatedAdLink(allDirectLinks);

      if (clicksRequired <= 0 || !adUrl) {
        return {
          unlocked: true,
          clicksDone: clicksRequired,
          clicksRequired,
          remainingClicks: 0,
        };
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
        return {
          unlocked: true,
          clicksDone: currentClicks,
          clicksRequired,
          remainingClicks: 0,
        };
      }

      // Dynamic cooldown between valid clicks
      if (record?.lastValidClickAt && now - record.lastValidClickAt < waitMs) {
        setWarningMessage(
          `অনুগ্রহ করে ${toBanglaDigits(cooldownSeconds)} সেকেন্ড অপেক্ষা করে আবার ক্লিক করুন।`
        );
        return {
          unlocked: false,
          clicksDone: currentClicks,
          clicksRequired,
          remainingClicks: Math.max(0, clicksRequired - currentClicks),
        };
      }

      // Record pending click and open ad tab; count only after >= cooldownSeconds return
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

      return {
        unlocked: false,
        clicksDone: currentClicks,
        clicksRequired,
        remainingClicks: Math.max(0, clicksRequired - currentClicks),
      };
    },
    [
      isAdmin,
      mainClicksRequired,
      subClicksRequired,
      allDirectLinks,
      waitMs,
      cooldownSeconds,
    ]
  );

  return {
    getGateStatus,
    triggerGate,
    cooldownSeconds,
    warningMessage,
    gateMessage: warningMessage,
    clearGateMessage: () => setWarningMessage(null),
  };
}
