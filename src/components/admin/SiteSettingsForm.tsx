import { useEffect, useState, type FormEvent } from 'react';
import { Check, Plus, Save, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useSiteSettings } from '../../context/SiteSettingsContext';

export function SiteSettingsForm() {
  const { settings, refreshSettings } = useSiteSettings();
  const [siteName, setSiteName] = useState(settings.site_name);
  const [logoUrl, setLogoUrl] = useState(settings.logo_url ?? '');
  const [adLinks, setAdLinks] = useState<string[]>(settings.ad_direct_links);
  const [newAdLink, setNewAdLink] = useState('');
  const [clicksMain, setClicksMain] = useState(settings.clicks_required_main);
  const [clicksSub, setClicksSub] = useState(settings.clicks_required_sub);
  const [cooldownSeconds, setCooldownSeconds] = useState(settings.ad_cooldown_seconds);
  const [headerAdScript, setHeaderAdScript] = useState(settings.header_ad_script ?? '');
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
    setHeaderAdScript(settings.header_ad_script ?? '');
  }, [settings]);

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
          header_ad_script: headerAdScript.trim() || null,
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
      className="space-y-6 rounded-2xl border border-zinc-800 bg-[#18181b] p-6"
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
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-rose-500"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Logo URL (optional)
          </label>
          <input
            type="url"
            value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
            placeholder="https://..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-rose-500"
          />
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
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-rose-500"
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
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-rose-500"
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
            className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-rose-500"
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

      {/* Optional Header Banner Ad Script */}
      <div>
        <label className="mb-1.5 block text-xs font-medium text-zinc-300">
          Header Banner Ad HTML/JS (optional)
        </label>
        <textarea
          rows={3}
          value={headerAdScript}
          onChange={(e) => setHeaderAdScript(e.target.value)}
          placeholder="<!-- Paste banner ad HTML or script tag here -->"
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 font-mono text-xs text-zinc-200 outline-none focus:border-rose-500"
        />
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-500/20 hover:bg-rose-600 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}
