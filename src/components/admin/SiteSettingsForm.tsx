import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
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

  // Homepage-Only Ad Units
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

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);

    const { error } = await supabase
      .from('site_settings')
      .upsert(
        {
          id: 1,
          site_name: siteName.trim() || 'Dekhbi Naki',
          logo_url: logoUrl.trim() || null,
          ad_direct_links: adLinks.map((l) => l.trim()).filter(Boolean),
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
        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#12141a]/85 p-6 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <ImageIcon className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Site Branding</h2>
              <p className="text-xs text-zinc-400">Name &amp; live portal logo</p>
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
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Logo URL (optional)
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
              />
              <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-700">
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
        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#12141a]/85 p-6 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Click-Gate Configuration</h2>
              <p className="text-xs text-zinc-400">
                Sub-video click threshold, cooldown &amp; direct ad links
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
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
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
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Direct Link Ad URLs (Rotated per click)
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={newAdLink}
                onChange={(e) => setNewAdLink(e.target.value)}
                placeholder="https://ad-network.com/direct-link..."
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={handleAddLink}
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-700"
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
                No direct ad links configured. Click-Gate will allow immediate access.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Section: Modular Homepage-Only Ad Cards Grid */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-amber-400" />
          <h3 className="text-base font-bold text-white">
            Homepage-Only Ad Units (All Optional)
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
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 outline-none transition-opacity focus:border-amber-500 ${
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
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 outline-none transition-opacity focus:border-amber-500 ${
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
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 outline-none transition-opacity focus:border-amber-500 ${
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
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 outline-none transition-opacity focus:border-amber-500 ${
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
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none transition-opacity focus:border-amber-500 ${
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
