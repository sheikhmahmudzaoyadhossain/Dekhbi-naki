import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Globe,
  Image as ImageIcon,
  Megaphone,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { uploadMediaFile } from '../../lib/storageUpload';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import type { AdNetworkConfig } from '../../types/database';

const NETWORK_PRESETS: { id: string; name: string }[] = [
  { id: 'adsterra', name: 'Adsterra' },
  { id: 'hilltopads', name: 'HilltopAds' },
  { id: 'exoclick', name: 'ExoClick' },
  { id: 'trafficstars', name: 'TrafficStars' },
  { id: 'monetag', name: 'Monetag' },
  { id: 'juicyads', name: 'JuicyAds' },
  { id: 'clickadu', name: 'Clickadu' },
];

function createEmptyNetwork(id: string, name: string): AdNetworkConfig {
  return {
    id,
    name,
    enabled: true,
    direct_links: [],
    popunder_code: '',
    social_bar_code: '',
    banner_300x250_code: '',
    native_banner_code: '',
  };
}

function countActiveNetworkUnits(net: AdNetworkConfig): number {
  let count = 0;
  if (net.direct_links.length > 0) count += 1;
  if (net.popunder_code.trim()) count += 1;
  if (net.social_bar_code.trim()) count += 1;
  if (net.banner_300x250_code.trim()) count += 1;
  if (net.native_banner_code.trim()) count += 1;
  return count;
}

function AdTogglePill({
  enabled,
  onToggle,
  label,
}: {
  enabled: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={`Toggle ${label}`}
      onClick={onToggle}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
        enabled
          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
          : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30'
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full transition-colors ${
          enabled ? 'bg-emerald-400' : 'bg-amber-400'
        }`}
      />
      {enabled ? 'Enabled' : 'Disabled'}
    </button>
  );
}

export function SiteSettingsForm() {
  const { settings, refreshSettings } = useSiteSettings();
  const [siteName, setSiteName] = useState(settings.site_name);
  const [logoUrl, setLogoUrl] = useState(settings.logo_url ?? '');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [adLinks, setAdLinks] = useState<string[]>(settings.ad_direct_links);
  const [newAdLink, setNewAdLink] = useState('');
  const [clicksSub, setClicksSub] = useState(settings.clicks_required_sub);
  const [cooldownSeconds, setCooldownSeconds] = useState(settings.ad_cooldown_seconds);

  // Multi-Network Ad Manager
  const [adNetworks, setAdNetworks] = useState<AdNetworkConfig[]>(settings.ad_networks ?? []);
  const [expandedNetworks, setExpandedNetworks] = useState<Record<number, boolean>>({});
  const [newNetworkLinks, setNewNetworkLinks] = useState<Record<number, string>>({});

  // Legacy / Global Ad Units
  const [popunderCode, setPopunderCode] = useState(settings.ad_popunder_code ?? '');
  const [socialBarCode, setSocialBarCode] = useState(settings.ad_social_bar_code ?? '');
  const [nativeBannerCode, setNativeBannerCode] = useState(settings.ad_native_banner_code ?? '');
  const [sidebarBannerCode, setSidebarBannerCode] = useState(settings.ad_sidebar_banner_code ?? '');
  const [smartlinkUrl, setSmartlinkUrl] = useState(settings.ad_smartlink_url ?? '');

  const [popunderEnabled, setPopunderEnabled] = useState(settings.ad_popunder_enabled ?? true);
  const [socialBarEnabled, setSocialBarEnabled] = useState(settings.ad_social_bar_enabled ?? true);
  const [nativeBannerEnabled, setNativeBannerEnabled] = useState(settings.ad_native_banner_enabled ?? true);
  const [sidebarBannerEnabled, setSidebarBannerEnabled] = useState(settings.ad_sidebar_banner_enabled ?? true);
  const [smartlinkEnabled, setSmartlinkEnabled] = useState(settings.ad_smartlink_enabled ?? true);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSiteName(settings.site_name);
    setLogoUrl(settings.logo_url ?? '');
    setAdLinks(settings.ad_direct_links);
    setAdNetworks(settings.ad_networks ?? []);
    setClicksSub(settings.clicks_required_sub);
    setCooldownSeconds(settings.ad_cooldown_seconds);
    setPopunderCode(settings.ad_popunder_code ?? '');
    setSocialBarCode(settings.ad_social_bar_code ?? '');
    setNativeBannerCode(settings.ad_native_banner_code ?? '');
    setSidebarBannerCode(settings.ad_sidebar_banner_code ?? '');
    setSmartlinkUrl(settings.ad_smartlink_url ?? '');
    setPopunderEnabled(settings.ad_popunder_enabled ?? true);
    setSocialBarEnabled(settings.ad_social_bar_enabled ?? true);
    setNativeBannerEnabled(settings.ad_native_banner_enabled ?? true);
    setSidebarBannerEnabled(settings.ad_sidebar_banner_enabled ?? true);
    setSmartlinkEnabled(settings.ad_smartlink_enabled ?? true);
  }, [settings]);

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setErrorMsg(null);

    try {
      const publicUrl = await uploadMediaFile(file, 'logos');
      setLogoUrl(publicUrl);
    } catch (err) {
      setErrorMsg(
        `Logo upload failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleAddLink = () => {
    const trimmed = newAdLink.trim();
    if (!trimmed) return;
    setAdLinks((prev) => [...prev, trimmed]);
    setNewAdLink('');
  };

  const handleRemoveLink = (index: number) => {
    setAdLinks((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAddPresetNetwork = (presetId: string, presetName: string) => {
    if (presetId !== 'custom') {
      const existingIdx = adNetworks.findIndex((n) => n.id === presetId);
      if (existingIdx !== -1) {
        setExpandedNetworks((prev) => ({ ...prev, [existingIdx]: true }));
        return;
      }
    }
    const nextIdx = adNetworks.length;
    setAdNetworks((prev) => [...prev, createEmptyNetwork(presetId, presetName)]);
    setExpandedNetworks((prev) => ({ ...prev, [nextIdx]: true }));
  };

  const updateNetwork = (index: number, patch: Partial<AdNetworkConfig>) => {
    setAdNetworks((prev) =>
      prev.map((net, idx) => (idx === index ? { ...net, ...patch } : net))
    );
  };

  const removeNetwork = (index: number) => {
    setAdNetworks((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAddNetworkDirectLink = (netIndex: number) => {
    const raw = (newNetworkLinks[netIndex] ?? '').trim();
    if (!raw) return;
    const net = adNetworks[netIndex];
    if (!net) return;
    updateNetwork(netIndex, { direct_links: [...net.direct_links, raw] });
    setNewNetworkLinks((prev) => ({ ...prev, [netIndex]: '' }));
  };

  const handleRemoveNetworkDirectLink = (netIndex: number, linkIdx: number) => {
    const net = adNetworks[netIndex];
    if (!net) return;
    updateNetwork(netIndex, {
      direct_links: net.direct_links.filter((_, idx) => idx !== linkIdx),
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);

    const cleanedNetworks = adNetworks.map((net) => ({
      ...net,
      name: net.name.trim() || 'Custom Network',
      direct_links: net.direct_links.map((l) => l.trim()).filter(Boolean),
      popunder_code: net.popunder_code.trim(),
      social_bar_code: net.social_bar_code.trim(),
      banner_300x250_code: net.banner_300x250_code.trim(),
      native_banner_code: net.native_banner_code.trim(),
    }));

    const { error } = await supabase
      .from('site_settings')
      .upsert(
        {
          id: 1,
          site_name: siteName.trim() || 'Dekhbi Naki',
          logo_url: logoUrl.trim() || null,
          ad_direct_links: adLinks.map((l) => l.trim()).filter(Boolean),
          ad_networks: cleanedNetworks,
          clicks_required_main: settings.clicks_required_main,
          clicks_required_sub: Math.max(0, Number(clicksSub) || 0),
          ad_cooldown_seconds: Math.max(1, Math.floor(Number(cooldownSeconds) || 30)),
          ad_popunder_code: popunderCode.trim() || null,
          ad_social_bar_code: socialBarCode.trim() || null,
          ad_native_banner_code: nativeBannerCode.trim() || null,
          ad_sidebar_banner_code: sidebarBannerCode.trim() || null,
          ad_smartlink_url: smartlinkUrl.trim() || null,
          ad_popunder_enabled: popunderEnabled,
          ad_social_bar_enabled: socialBarEnabled,
          ad_native_banner_enabled: nativeBannerEnabled,
          ad_sidebar_banner_enabled: sidebarBannerEnabled,
          ad_smartlink_enabled: smartlinkEnabled,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

    if (error) {
      setErrorMsg(error.message);
    } else {
      await refreshSettings();
      setSavedMsg('Settings saved and applied live!');
      setTimeout(() => setSavedMsg(null), 3500);
    }
    setSaving(false);
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {errorMsg && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {errorMsg}
        </div>
      )}

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          <Check className="h-4 w-4" />
          {savedMsg}
        </div>
      )}

      {/* Top Row: 2 Glass Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Site Branding */}
        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#12141a]/85 p-5 backdrop-blur-md sm:p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <ImageIcon className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Site Branding</h2>
              <p className="text-xs text-zinc-400">Name &amp; live portal logo / favicon</p>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Site Name
            </label>
            <input
              type="text"
              required
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-base text-white outline-none focus:border-amber-500 sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Logo URL (optional)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-base text-white outline-none focus:border-amber-500 sm:text-sm"
              />
              <label className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-700">
                <Upload className="h-3.5 w-3.5 text-amber-400" />
                {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  disabled={uploadingLogo}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {logoUrl.trim() && (
            <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-zinc-950/70 p-3">
              <img
                src={logoUrl}
                alt="Logo Preview"
                className="h-9 w-auto max-w-[140px] rounded object-contain"
              />
              <span className="text-xs text-zinc-400">Live Logo Preview</span>
            </div>
          )}
        </div>

        {/* Right: Click-Gate Configuration */}
        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#12141a]/85 p-5 backdrop-blur-md sm:p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Click-Gate Configuration</h2>
              <p className="text-xs text-zinc-400">
                Sub-video click threshold, cooldown &amp; global direct links
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Sub-Video Ad Clicks Required
              </label>
              <input
                type="number"
                min={0}
                value={clicksSub}
                onChange={(e) => setClicksSub(Number(e.target.value))}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-base text-white outline-none focus:border-amber-500 sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Unlock Cooldown (Seconds)
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={cooldownSeconds}
                onChange={(e) => setCooldownSeconds(Number(e.target.value))}
                placeholder="30"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-base text-white outline-none focus:border-amber-500 sm:text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Global / Legacy Direct Link Ad URLs (Rotated with active networks)
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={newAdLink}
                onChange={(e) => setNewAdLink(e.target.value)}
                placeholder="https://ad-network.com/direct-link..."
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-base text-white outline-none focus:border-amber-500 sm:text-sm"
              />
              <button
                type="button"
                onClick={handleAddLink}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-zinc-800 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-700"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>

            {adLinks.length > 0 ? (
              <ul className="mt-2.5 max-h-28 space-y-1.5 overflow-y-auto pr-1">
                {adLinks.map((link, idx) => (
                  <li
                    key={`${link}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs"
                  >
                    <span className="truncate text-zinc-300">{link}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveLink(idx)}
                      className="shrink-0 text-zinc-500 hover:text-red-400"
                      aria-label="Remove ad link"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-zinc-500">
                Add direct links here or inside individual Ad Networks below.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Network Ad Manager */}
      <div className="space-y-4 rounded-2xl border border-amber-500/25 bg-[#12141a]/90 p-5 backdrop-blur-md sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Globe className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Multi-Network Ad Manager</h3>
              <p className="text-xs text-zinc-400">
                Run ads from multiple ad networks simultaneously. All enabled networks run together.
              </p>
            </div>
          </div>
        </div>

        {/* Preset Quick-Add Buttons */}
        <div className="flex flex-wrap gap-2">
          {NETWORK_PRESETS.map((preset) => {
            const exists = adNetworks.some((n) => n.id === preset.id);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleAddPresetNetwork(preset.id, preset.name)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  exists
                    ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border border-white/10 bg-zinc-900 text-zinc-200 hover:border-amber-500/40 hover:bg-zinc-800'
                }`}
              >
                {exists ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5 text-amber-400" />}
                {preset.name}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleAddPresetNetwork('custom', `Custom Network ${adNetworks.filter((n) => n.id === 'custom').length + 1}`)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
          >
            <Plus className="h-3.5 w-3.5" />
            Custom Network
          </button>
        </div>

        {/* Configured Network Cards */}
        {adNetworks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 bg-zinc-950/60 px-4 py-6 text-center text-xs text-zinc-400">
            No extra ad networks added yet. Click any network preset above to configure and run multiple networks simultaneously.
          </div>
        ) : (
          <div className="space-y-3">
            {adNetworks.map((net, netIdx) => {
              const isExpanded = expandedNetworks[netIdx] ?? true;
              const activeUnits = countActiveNetworkUnits(net);

              return (
                <div
                  key={`${net.id}-${netIdx}`}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/80"
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 bg-white/[0.02] px-4 py-3">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedNetworks((prev) => ({ ...prev, [netIdx]: !isExpanded }))
                        }
                        className="rounded-lg p-1 text-zinc-400 hover:bg-white/5 hover:text-white"
                        aria-label={isExpanded ? 'Collapse network' : 'Expand network'}
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>

                      {net.id === 'custom' ? (
                        <input
                          type="text"
                          value={net.name}
                          onChange={(e) => updateNetwork(netIdx, { name: e.target.value })}
                          placeholder="Network Name"
                          className="w-44 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-bold text-white outline-none focus:border-amber-500"
                        />
                      ) : (
                        <span className="truncate text-sm font-bold text-white">
                          {net.name}
                        </span>
                      )}

                      <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-medium text-zinc-400">
                        {activeUnits} active {activeUnits === 1 ? 'unit' : 'units'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <AdTogglePill
                        enabled={net.enabled}
                        onToggle={() => updateNetwork(netIdx, { enabled: !net.enabled })}
                        label={net.name}
                      />
                      <button
                        type="button"
                        onClick={() => removeNetwork(netIdx)}
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                        aria-label={`Remove ${net.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Card Body */}
                  {isExpanded && (
                    <div
                      className={`space-y-4 p-4 transition-opacity ${
                        net.enabled ? '' : 'opacity-50'
                      }`}
                    >
                      {/* Direct Links */}
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                          Direct Links (Click-Gate Rotation)
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="url"
                            value={newNetworkLinks[netIdx] ?? ''}
                            onChange={(e) =>
                              setNewNetworkLinks((prev) => ({ ...prev, [netIdx]: e.target.value }))
                            }
                            placeholder={`https://${net.id}.com/direct-link...`}
                            className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-base text-white outline-none focus:border-amber-500 sm:text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddNetworkDirectLink(netIdx)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-zinc-800 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-700"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add
                          </button>
                        </div>

                        {net.direct_links.length > 0 && (
                          <ul className="mt-2 max-h-24 space-y-1 overflow-y-auto pr-1">
                            {net.direct_links.map((link, linkIdx) => (
                              <li
                                key={`${link}-${linkIdx}`}
                                className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-900/70 px-2.5 py-1 text-xs"
                              >
                                <span className="truncate text-zinc-300">{link}</span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveNetworkDirectLink(netIdx, linkIdx)}
                                  className="shrink-0 text-zinc-500 hover:text-red-400"
                                  aria-label="Remove direct link"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {/* 4 Script Slots */}
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                            Popunder Script (HTML/JS)
                          </label>
                          <textarea
                            rows={3}
                            value={net.popunder_code}
                            onChange={(e) =>
                              updateNetwork(netIdx, { popunder_code: e.target.value })
                            }
                            placeholder="<script>...</script>"
                            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-base text-zinc-200 outline-none focus:border-amber-500 sm:text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                            Social Bar / In-Page Push / MultiTag (HTML/JS)
                          </label>
                          <textarea
                            rows={3}
                            value={net.social_bar_code}
                            onChange={(e) =>
                              updateNetwork(netIdx, { social_bar_code: e.target.value })
                            }
                            placeholder="<script>...</script>"
                            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-base text-zinc-200 outline-none focus:border-amber-500 sm:text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                            300x250 Display Banner (HTML/JS)
                          </label>
                          <textarea
                            rows={3}
                            value={net.banner_300x250_code}
                            onChange={(e) =>
                              updateNetwork(netIdx, { banner_300x250_code: e.target.value })
                            }
                            placeholder="<script>...</script>"
                            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-base text-zinc-200 outline-none focus:border-amber-500 sm:text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                            Native Banner (HTML/JS)
                          </label>
                          <textarea
                            rows={3}
                            value={net.native_banner_code}
                            onChange={(e) =>
                              updateNetwork(netIdx, { native_banner_code: e.target.value })
                            }
                            placeholder="<!-- Native container & script -->"
                            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-base text-zinc-200 outline-none focus:border-amber-500 sm:text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Section: Legacy / Global Ad Units */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-amber-400" />
          <h3 className="text-base font-bold text-white">
            Global / Legacy Ad Units (Optional)
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* Popunder */}
          <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 p-4 backdrop-blur-md">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">Popunder Script</span>
              <AdTogglePill
                enabled={popunderEnabled}
                onToggle={() => setPopunderEnabled((v) => !v)}
                label="Popunder Script"
              />
            </div>
            <textarea
              rows={4}
              value={popunderCode}
              onChange={(e) => setPopunderCode(e.target.value)}
              placeholder="<script>...</script>"
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-base text-zinc-200 outline-none transition-opacity focus:border-amber-500 sm:text-xs ${
                popunderEnabled ? '' : 'opacity-50'
              }`}
            />
          </div>

          {/* Social Bar */}
          <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 p-4 backdrop-blur-md">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">Social Bar / Floating</span>
              <AdTogglePill
                enabled={socialBarEnabled}
                onToggle={() => setSocialBarEnabled((v) => !v)}
                label="Social Bar Script"
              />
            </div>
            <textarea
              rows={4}
              value={socialBarCode}
              onChange={(e) => setSocialBarCode(e.target.value)}
              placeholder="<script>...</script>"
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-base text-zinc-200 outline-none transition-opacity focus:border-amber-500 sm:text-xs ${
                socialBarEnabled ? '' : 'opacity-50'
              }`}
            />
          </div>

          {/* Native Banner */}
          <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 p-4 backdrop-blur-md">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">Native Banner</span>
              <AdTogglePill
                enabled={nativeBannerEnabled}
                onToggle={() => setNativeBannerEnabled((v) => !v)}
                label="Native Banner Script"
              />
            </div>
            <textarea
              rows={4}
              value={nativeBannerCode}
              onChange={(e) => setNativeBannerCode(e.target.value)}
              placeholder="<!-- Native banner container & script -->"
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-base text-zinc-200 outline-none transition-opacity focus:border-amber-500 sm:text-xs ${
                nativeBannerEnabled ? '' : 'opacity-50'
              }`}
            />
          </div>

          {/* Side / Display Banner */}
          <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 p-4 backdrop-blur-md">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">Side / Display Banner</span>
              <AdTogglePill
                enabled={sidebarBannerEnabled}
                onToggle={() => setSidebarBannerEnabled((v) => !v)}
                label="Side Display Banner Script"
              />
            </div>
            <textarea
              rows={4}
              value={sidebarBannerCode}
              onChange={(e) => setSidebarBannerCode(e.target.value)}
              placeholder="<!-- Sidebar / display banner script -->"
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-base text-zinc-200 outline-none transition-opacity focus:border-amber-500 sm:text-xs ${
                sidebarBannerEnabled ? '' : 'opacity-50'
              }`}
            />
          </div>

          {/* Smartlink URL */}
          <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 p-4 backdrop-blur-md md:col-span-2 lg:col-span-2">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">Smartlink URL</span>
              <AdTogglePill
                enabled={smartlinkEnabled}
                onToggle={() => setSmartlinkEnabled((v) => !v)}
                label="Smartlink URL"
              />
            </div>
            <input
              type="url"
              value={smartlinkUrl}
              onChange={(e) => setSmartlinkUrl(e.target.value)}
              placeholder="https://..."
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-base text-white outline-none transition-opacity focus:border-amber-500 sm:text-sm ${
                smartlinkEnabled ? '' : 'opacity-50'
              }`}
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-extrabold text-black shadow-[0_0_25px_rgba(245,158,11,0.35)] hover:bg-amber-400 disabled:opacity-60 sm:w-auto"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}
