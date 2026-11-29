import { useEffect, useState, type FormEvent } from 'react';
import { Check, Cloud, Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { R2Settings } from '../../types/database';

export function R2SettingsForm() {
  const [enabled, setEnabled] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [accessKeyId, setAccessKeyId] = useState('');
  const [secretAccessKey, setSecretAccessKey] = useState('');
  const [bucketName, setBucketName] = useState('');
  const [publicUrl, setPublicUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadR2() {
      const { data, error } = await supabase
        .from('r2_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (!active) return;
      if (error) {
        setErrorMsg(error.message);
      } else if (data) {
        const r2 = data as R2Settings;
        setEnabled(Boolean(r2.enabled));
        setAccountId(r2.account_id ?? '');
        setAccessKeyId(r2.access_key_id ?? '');
        setSecretAccessKey(r2.secret_access_key ?? '');
        setBucketName(r2.bucket_name ?? '');
        setPublicUrl(r2.public_url ?? '');
      }
      setLoading(false);
    }
    void loadR2();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);

    const { error } = await supabase.from('r2_settings').upsert(
      {
        id: 1,
        enabled,
        account_id: accountId.trim() || null,
        access_key_id: accessKeyId.trim() || null,
        secret_access_key: secretAccessKey.trim() || null,
        bucket_name: bucketName.trim() || null,
        public_url: publicUrl.trim().replace(/\/$/, '') || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    if (error) {
      setErrorMsg(error.message);
    } else {
      setSavedMsg('Cloudflare R2 settings saved!');
      setTimeout(() => setSavedMsg(null), 3500);
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#141418] p-6 text-sm text-zinc-400">
        Loading R2 Storage settings...
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSave}
      className="space-y-6 rounded-2xl border border-white/10 bg-[#141418] p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <Cloud className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Cloudflare R2 Storage</h2>
            <p className="text-xs text-zinc-400">
              Admin-only S3-compatible storage for thumbnails and direct video uploads.
            </p>
          </div>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-200">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 rounded accent-amber-500"
          />
          Enable R2 Uploads
        </label>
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
            Account ID
          </label>
          <input
            type="text"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            placeholder="e.g. 9f3a1c2d4e..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Bucket Name
          </label>
          <input
            type="text"
            value={bucketName}
            onChange={(e) => setBucketName(e.target.value)}
            placeholder="e.g. dekhbi-naki-media"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Access Key ID
          </label>
          <input
            type="text"
            value={accessKeyId}
            onChange={(e) => setAccessKeyId(e.target.value)}
            placeholder="R2 Access Key ID"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Secret Access Key
          </label>
          <input
            type="password"
            value={secretAccessKey}
            onChange={(e) => setSecretAccessKey(e.target.value)}
            placeholder="••••••••••••••••"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
          />
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-zinc-300">
          Public URL (R2.dev or Custom Domain)
        </label>
        <input
          type="url"
          value={publicUrl}
          onChange={(e) => setPublicUrl(e.target.value)}
          placeholder="https://pub-xxxx.r2.dev"
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-amber-500"
        />
        <p className="mt-1.5 text-[11px] text-zinc-500">
          When disabled, uploads automatically fall back to Supabase Storage. Note: Ensure CORS on your R2 bucket allows PUT/GET from your domain.
        </p>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-black shadow-lg shadow-amber-500/20 hover:bg-amber-400 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save R2 Settings'}
        </button>
      </div>
    </form>
  );
}
