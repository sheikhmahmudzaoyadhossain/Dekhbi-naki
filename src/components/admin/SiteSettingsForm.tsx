import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Check, Megaphone, Plus, Save, Trash2, Upload } from 'lucide-react';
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
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors ${
        enabled
          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
          : 'bg-zinc-800 text-zinc-400 ring-1 ring-white/10'
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full transition-colors ${
          enabled ? 'bg-emerald-400' : 'bg-zinc-500'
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
  const [clicksMain, setClicksMain] = useState(settings.clicks_required_main);
  const [clicksSub, setClicksSub] = useState(settings.clicks_required_sub);
  const [cooldownSeconds, setCooldownSeconds] = useState(settings.ad_cooldown_seconds);

  // Homepage-Only Ad Units (All Optional)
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
    setClicksMain(settings.clicks_required_main);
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
          clicks_required_main: Math.max(0, Number(clicksMain) || 0),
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
    <form
      onSubmit={handleSave}
      className="space-y-6 rounded-2xl border border-white/10 bg-[#141418] p-6"
    >
      <div>
        <h2 className="text-lg font-bold text-white">Site & Click-Gate Ad Settings</h2>
        <p className="text-xs text-zinc-400">
          Changes take effect immediately without redeploying.
        </p>
      </div>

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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
      </div>

      {/* Click-Gate Controls */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Main Video Ad Clicks Required
          </label>
          <input
            type="number"
            min={0}
            value={clicksMain}
            onChange={(e) => setClicksMain(Number(e.target.value))}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
          />
        </div>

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

      {/* Rotating Direct Link Ad URLs */}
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
          <ul className="mt-3 space-y-2">
            {adLinks.map((link, idx) => (
              <li
                key={`${link}-${idx}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs"
              >
                <span className="truncate text-zinc-300">{link}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveLink(idx)}
                  className="shrink-0 text-zinc-500 hover:text-red-400"
                  aria-label="Remove ad link"
                >
                  <Trash2 className="h-4 w-4" />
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

      {/* Homepage-Only Ad Units (All Optional) */}
      <div className="space-y-4 rounded-2xl border border-white/10 bg-zinc-950/60 p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-amber-400" />
          <div>
            <h3 className="text-sm font-bold text-white">
              Homepage-Only Ad Units (All Optional)
            </h3>
            <p className="text-[11px] text-zinc-400">
              Rendered strictly on the Homepage (/) and automatically cleaned up on /video/:slug.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-zinc-300">
                Popunder Script (HTML/JS)
              </label>
              <AdTogglePill
                enabled={popunderEnabled}
                onToggle={() => setPopunderEnabled((v) => !v)}
                label="Popunder Script"
              />
            </div>
            <textarea
              rows={3}
              value={popunderCode}
              onChange={(e) => setPopunderCode(e.target.value)}
              placeholder="<script>...</script>"
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 outline-none transition-opacity focus:border-amber-500 ${
                popunderEnabled ? '' : 'opacity-60'
              }`}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-zinc-300">
                Social Bar / Mobile Floating Popup Script (HTML/JS)
              </label>
              <AdTogglePill
                enabled={socialBarEnabled}
                onToggle={() => setSocialBarEnabled((v) => !v)}
                label="Social Bar Script"
              />
            </div>
            <textarea
              rows={3}
              value={socialBarCode}
              onChange={(e) => setSocialBarCode(e.target.value)}
              placeholder="<script>...</script>"
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 outline-none transition-opacity focus:border-amber-500 ${
                socialBarEnabled ? '' : 'opacity-60'
              }`}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-zinc-300">
                Native Banner Script (HTML/JS)
              </label>
              <AdTogglePill
                enabled={nativeBannerEnabled}
                onToggle={() => setNativeBannerEnabled((v) => !v)}
                label="Native Banner Script"
              />
            </div>
            <textarea
              rows={3}
              value={nativeBannerCode}
              onChange={(e) => setNativeBannerCode(e.target.value)}
              placeholder="<!-- Native banner container & script -->"
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 outline-none transition-opacity focus:border-amber-500 ${
                nativeBannerEnabled ? '' : 'opacity-60'
              }`}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-zinc-300">
                Side / Display Banner Script (HTML/JS)
              </label>
              <AdTogglePill
                enabled={sidebarBannerEnabled}
                onToggle={() => setSidebarBannerEnabled((v) => !v)}
                label="Side Display Banner Script"
              />
            </div>
            <textarea
              rows={3}
              value={sidebarBannerCode}
              onChange={(e) => setSidebarBannerCode(e.target.value)}
              placeholder="<!-- Sidebar / display banner script -->"
              className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 outline-none transition-opacity focus:border-amber-500 ${
                sidebarBannerEnabled ? '' : 'opacity-60'
              }`}
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-zinc-300">
              Smartlink URL (optional)
            </label>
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
            className={`w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none transition-opacity focus:border-amber-500 ${
              smartlinkEnabled ? '' : 'opacity-60'
            }`}
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-black shadow-lg shadow-amber-500/20 hover:bg-amber-400 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}
