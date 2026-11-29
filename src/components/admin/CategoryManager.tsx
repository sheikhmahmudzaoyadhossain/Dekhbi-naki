import { useState, type FormEvent } from 'react';
import { Check, Edit3, FolderKanban, Plus, Trash2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { Category } from '../../types/database';

interface CategoryManagerProps {
  categories: Category[];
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

export function CategoryManager({ categories, onRefresh }: CategoryManagerProps) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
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
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
          <FolderKanban className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-white">
            Categories ({categories.length})
          </h2>
          <p className="text-xs text-zinc-400">
            Manage video categories used in the Video Manager dropdown.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          type="text"
          required
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New category name (e.g. Bangla Natok, Web Series)"
          className="flex-1 rounded-xl border border-zinc-800 bg-[#141418] px-4 py-2.5 text-sm text-white outline-none focus:border-amber-500"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-black hover:bg-amber-400 disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          Add Category
        </button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#141418]">
        {categories.length === 0 ? (
          <div className="py-10 text-center text-sm text-zinc-500">
            No categories yet.
          </div>
        ) : (
          <ul className="divide-y divide-white/5">
            {categories.map((cat) => (
              <li
                key={cat.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                {editingId === cat.id ? (
                  <div className="flex flex-1 items-center gap-2">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(cat.id)}
                      className="rounded-lg bg-emerald-500/20 p-1.5 text-emerald-400 hover:bg-emerald-500/30"
                      aria-label="Save category"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg bg-zinc-800 p-1.5 text-zinc-400 hover:text-white"
                      aria-label="Cancel edit"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      <span className="text-sm font-semibold text-white">
                        {cat.name}
                      </span>
                      <span className="ml-2.5 text-xs text-zinc-500">
                        /{cat.slug}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(cat.id);
                          setEditName(cat.name);
                        }}
                        className="rounded-lg border border-white/10 bg-zinc-900 p-1.5 text-zinc-300 hover:text-amber-400"
                        aria-label="Edit category"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(cat)}
                        className="rounded-lg border border-red-500/20 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20"
                        aria-label="Delete category"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
