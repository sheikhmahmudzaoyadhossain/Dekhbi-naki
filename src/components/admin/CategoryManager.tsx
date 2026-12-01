import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Edit3,
  Eye,
  Film,
  FolderKanban,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useConfirm } from '../../context/ConfirmContext';
import type { Category, VideoWithSubCount } from '../../types/database';

interface CategoryManagerProps {
  categories: Category[];
  videos: VideoWithSubCount[];
  onRefresh: () => Promise<void>;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function CategoryManager({
  categories,
  videos,
  onRefresh,
}: CategoryManagerProps) {
  const confirm = useConfirm();
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const statsByCategory = useMemo(() => {
    const map = new Map<string, { count: number; views: number }>();
    for (const v of videos) {
      const key = v.category || 'General';
      const cur = map.get(key) ?? { count: 0, views: 0 };
      cur.count += 1;
      cur.views += v.views_count || 0;
      map.set(key, cur);
    }
    return map;
  }, [videos]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, searchQuery]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setSaving(true);
    setErrorMsg(null);

    const { error } = await supabase.from('categories').insert({
      name: trimmed,
      slug: slugify(trimmed) || `cat-${Date.now()}`,
    });

    if (error) {
      setErrorMsg(error.message);
    } else {
      setNewName('');
      setShowAddForm(false);
      await onRefresh();
    }
    setSaving(false);
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    setErrorMsg(null);

    const { error } = await supabase
      .from('categories')
      .update({ name: trimmed, slug: slugify(trimmed) || `cat-${Date.now()}` })
      .eq('id', id);

    if (error) {
      setErrorMsg(error.message);
    } else {
      setEditingId(null);
      await onRefresh();
    }
  };

  const handleDelete = async (cat: Category) => {
    const confirmed = await confirm({
      title: 'Delete Category',
      message: `Are you sure you want to delete "${cat.name}"? Videos in this category will remain intact.`,
      confirmText: 'Delete Category',
      variant: 'danger',
    });
    if (!confirmed) return;
    setErrorMsg(null);
    const { error } = await supabase.from('categories').delete().eq('id', cat.id);
    if (error) {
      setErrorMsg(error.message);
    } else {
      await onRefresh();
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search categories..."
            className="w-full rounded-xl border border-white/10 bg-[#12141a]/85 py-2.5 pl-10 pr-4 text-sm text-white placeholder-zinc-500 outline-none backdrop-blur-md focus:border-amber-500"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-extrabold text-black shadow-[0_0_20px_rgba(245,158,11,0.3)] hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" />
          New Category
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {errorMsg}
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="flex flex-col gap-2 rounded-2xl border border-amber-500/30 bg-[#12141a]/90 p-4 backdrop-blur-md sm:flex-row"
        >
          <input
            type="text"
            required
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Category name (e.g. Bangla Natok, Web Series)"
            className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-sm text-white outline-none focus:border-amber-500"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-black hover:bg-amber-400 disabled:opacity-60"
            >
              {saving ? 'Adding...' : 'Create'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/5"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* 3-Column Neon Bento Card Grid */}
      {filteredCategories.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 py-16 text-center text-sm text-zinc-500 backdrop-blur-md">
          No categories found.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCategories.map((cat) => {
            const stats = statsByCategory.get(cat.name) ?? { count: 0, views: 0 };
            return (
              <div
                key={cat.id}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#12141a]/85 p-5 backdrop-blur-md transition-all hover:border-amber-500/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.18)] ring-1 ring-amber-500/30">
                      <FolderKanban className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      {editingId === cat.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-sm text-white outline-none focus:border-amber-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(cat.id)}
                            className="rounded-lg bg-emerald-500/20 p-1.5 text-emerald-400"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg bg-zinc-800 p-1.5 text-zinc-400"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <h3 className="truncate text-base font-bold text-white">
                            {cat.name}
                          </h3>
                          <p className="truncate text-[11px] text-zinc-500">
                            /{cat.slug}
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-bold text-violet-300 ring-1 ring-violet-500/30">
                    <Film className="h-3 w-3" />
                    {stats.count}
                  </span>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400">
                    <Eye className="h-3.5 w-3.5 text-amber-400" />
                    {stats.views.toLocaleString()} total views
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(cat.id);
                        setEditName(cat.name);
                      }}
                      className="rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:border-amber-500/40 hover:text-amber-400"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(cat)}
                      className="rounded-lg border border-red-500/20 bg-red-500/10 px-2.5 py-1 text-xs text-red-400 hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
