import { useMemo, useState, type ChangeEvent, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  Film,
  Image as ImageIcon,
  Layers,
  MousePointerClick,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useConfirm } from '../../context/ConfirmContext';
import {
  deleteFromR2IfManaged,
  mirrorExternalUrlToR2,
  uploadMediaFile,
} from '../../lib/storageUpload';
import { isImageUrl } from '../../pages/VideoDetailPage';
import type {
  Category,
  SubVideo,
  Video,
  VideoType,
  VideoWithSubCount,
} from '../../types/database';

interface VideoManagerProps {
  videos: VideoWithSubCount[];
  categories: Category[];
  onVideosChange: Dispatch<SetStateAction<VideoWithSubCount[]>>;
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

export function VideoManager({ videos, categories, onVideosChange, onRefresh }: VideoManagerProps) {
  const confirm = useConfirm();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [listError, setListError] = useState<string | null>(null);

  const [editingVideo, setEditingVideo] = useState<Video | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Main video form state (No Slug / No Duration fields)
  const [title, setTitle] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [category, setCategory] = useState('General');
  const [description, setDescription] = useState('');
  const [customAdLink, setCustomAdLink] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isFresh, setIsFresh] = useState(true);
  const [isPublished, setIsPublished] = useState(true);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [mirroringVideo, setMirroringVideo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Sub-videos / Media parts state (Auto Part Title)
  const [subVideos, setSubVideos] = useState<SubVideo[]>([]);
  const [subUrl, setSubUrl] = useState('');
  const [subType, setSubType] = useState<VideoType>('embed');
  const [uploadingSubMedia, setUploadingSubMedia] = useState(false);
  const [mirroringSub, setMirroringSub] = useState(false);
  const [addingSub, setAddingSub] = useState(false);

  const defaultCat = categories[0]?.name || 'General';

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return videos.filter((v) => {
      const matchesCat = categoryFilter === 'All' || v.category === categoryFilter;
      const matchesSearch =
        !q ||
        v.title.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [videos, searchQuery, categoryFilter]);

  const openCreateModal = () => {
    setIsCreating(true);
    setEditingVideo(null);
    setTitle('');
    setThumbnailUrl('');
    setCategory(defaultCat);
    setDescription('');
    setCustomAdLink('');
    setIsFeatured(false);
    setIsFresh(true);
    setIsPublished(true);
    setSubVideos([]);
    setFormError(null);
  };

  const openEditModal = async (video: Video) => {
    setIsCreating(false);
    setEditingVideo(video);
    setTitle(video.title);
    setThumbnailUrl(video.thumbnail_url);
    setCategory(video.category || defaultCat);
    setDescription(video.description ?? '');
    setCustomAdLink(video.custom_ad_link ?? '');
    setIsFeatured(Boolean(video.is_featured));
    setIsFresh(video.is_fresh ?? true);
    setIsPublished(video.is_published);
    setFormError(null);

    const { data } = await supabase
      .from('sub_videos')
      .select('*')
      .eq('video_id', video.id)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    setSubVideos((data as SubVideo[]) ?? []);
  };

  const closeModal = () => {
    setIsCreating(false);
    setEditingVideo(null);
    setFormError(null);
  };

  const handleThumbnailUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingThumb(true);
    setFormError(null);

    try {
      const publicUrl = await uploadMediaFile(file, 'thumbnails');
      setThumbnailUrl(publicUrl);
    } catch (err) {
      setFormError(
        `Thumbnail upload failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setUploadingThumb(false);
      e.target.value = '';
    }
  };

  const handleSubMediaFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    folder: 'videos' | 'thumbnails'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSubMedia(true);
    setFormError(null);

    try {
      const publicUrl = await uploadMediaFile(file, folder);
      setSubUrl(publicUrl);
      if (folder === 'videos') {
        setSubType('direct');
      }
    } catch (err) {
      setFormError(
        `Upload failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setUploadingSubMedia(false);
      e.target.value = '';
    }
  };

  const handleSaveVideo = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMirroringVideo(true);
    setFormError(null);

    const mirroredThumbUrl = await mirrorExternalUrlToR2(
      thumbnailUrl.trim(),
      'thumbnails'
    );
    setThumbnailUrl(mirroredThumbUrl);
    setMirroringVideo(false);

    const baseSlug = slugify(title) || 'video';
    const finalSlug = isCreating
      ? `${baseSlug}-${Math.random().toString(36).substring(2, 7)}`
      : editingVideo?.slug || `${baseSlug}-${Math.random().toString(36).substring(2, 7)}`;

    const payload = {
      title: title.trim(),
      slug: finalSlug,
      thumbnail_url: mirroredThumbUrl,
      category: category.trim() || 'General',
      description: description.trim() || null,
      main_video_url: null,
      video_type: 'embed' as VideoType,
      custom_ad_link: customAdLink.trim() || null,
      duration: editingVideo?.duration || '00:00',
      is_featured: isFeatured,
      is_fresh: isFresh,
      is_published: isPublished,
    };

    if (isCreating) {
      const { data, error } = await supabase
        .from('videos')
        .insert(payload)
        .select('*')
        .single();
      if (error) {
        setFormError(error.message);
      } else {
        await onRefresh();
        await openEditModal(data as Video);
      }
    } else if (editingVideo) {
      const { error } = await supabase
        .from('videos')
        .update(payload)
        .eq('id', editingVideo.id);
      if (error) {
        setFormError(error.message);
      } else {
        await onRefresh();
        closeModal();
      }
    }
    setSaving(false);
  };

  const handleDeleteVideo = async (video: Video) => {
    const confirmed = await confirm({
      title: 'Delete Video Post',
      message: `Are you sure you want to permanently delete "${video.title}" and all its media parts?`,
      confirmText: 'Delete Video',
      variant: 'danger',
    });
    if (!confirmed) return;

    setListError(null);
    const previousVideos = videos;

    // 1. Instant Optimistic UI Removal (0ms)
    onVideosChange((prev) => prev.filter((v) => v.id !== video.id));

    // 2. Collect sub_videos URLs for background R2 cleanup, then delete from Supabase
    const { data: subsData } = await supabase
      .from('sub_videos')
      .select('video_url, thumbnail_url')
      .eq('video_id', video.id);

    const r2Urls: (string | null | undefined)[] = [video.thumbnail_url];
    if (subsData) {
      for (const s of subsData) {
        r2Urls.push(s.video_url, s.thumbnail_url);
      }
    }

    const { error } = await supabase.from('videos').delete().eq('id', video.id);
    if (error) {
      // Rollback optimistic removal on Supabase error
      onVideosChange(previousVideos);
      setListError(`Failed to delete "${video.title}": ${error.message}`);
      return;
    }

    // 3. Non-blocking background R2 cleanup
    void Promise.allSettled(r2Urls.map((u) => deleteFromR2IfManaged(u)));
  };

  const handleAddSubVideo = async () => {
    if (!editingVideo || !subUrl.trim()) return;
    setAddingSub(true);
    setMirroringSub(true);

    const targetFolder = isImageUrl(subUrl.trim()) ? 'thumbnails' : 'videos';
    const mirroredSubUrl = await mirrorExternalUrlToR2(subUrl.trim(), targetFolder);

    setMirroringSub(false);

    const nextOrder =
      subVideos.length > 0
        ? Math.max(...subVideos.map((s) => s.sort_order)) + 1
        : 0;
    const autoPartTitle = `Part ${subVideos.length + 1}`;

    const { data, error } = await supabase
      .from('sub_videos')
      .insert({
        video_id: editingVideo.id,
        title: autoPartTitle,
        video_url: mirroredSubUrl,
        video_type: subType,
        thumbnail_url: null,
        sort_order: nextOrder,
      })
      .select('*')
      .single();

    if (!error && data) {
      setSubVideos((prev) => [...prev, data as SubVideo]);
      setSubUrl('');
      await onRefresh();
    } else if (error) {
      setFormError(error.message);
    }
    setAddingSub(false);
  };

  const handleDeleteSubVideo = async (sub: SubVideo) => {
    const confirmed = await confirm({
      title: 'Delete Media Part',
      message: `Are you sure you want to permanently delete "${sub.title}"?`,
      confirmText: 'Delete Part',
      variant: 'danger',
    });
    if (!confirmed) return;

    setFormError(null);
    const previousSubs = subVideos;
    const previousVideos = videos;

    // 1. Instant Optimistic UI Removal + decrement parent part count
    setSubVideos((prev) => prev.filter((s) => s.id !== sub.id));
    onVideosChange((prev) =>
      prev.map((v) =>
        v.id === sub.video_id
          ? {
              ...v,
              sub_videos: [
                { count: Math.max(0, (v.sub_videos?.[0]?.count ?? 1) - 1) },
              ],
            }
          : v
      )
    );

    // 2. Fast Supabase Delete (rollback on error)
    const { error } = await supabase.from('sub_videos').delete().eq('id', sub.id);
    if (error) {
      setSubVideos(previousSubs);
      onVideosChange(previousVideos);
      setFormError(`Failed to delete part: ${error.message}`);
      return;
    }

    // 3. Non-blocking background R2 cleanup
    void Promise.allSettled([
      deleteFromR2IfManaged(sub.video_url),
      deleteFromR2IfManaged(sub.thumbnail_url),
    ]);
  };

  const handleMoveSubVideo = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= subVideos.length) return;

    const updated = [...subVideos];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);

    const reordered = updated.map((item, idx) => ({ ...item, sort_order: idx }));
    setSubVideos(reordered);

    await Promise.all(
      reordered.map((item) =>
        supabase
          .from('sub_videos')
          .update({ sort_order: item.sort_order })
          .eq('id', item.id)
      )
    );
  };

  const showModal = isCreating || editingVideo !== null;

  const categoryOptions = categories.some((c) => c.name === category)
    ? categories
    : [{ id: 'current', name: category, slug: slugify(category), created_at: '' }, ...categories];

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search videos..."
              className="w-full rounded-xl border border-white/10 bg-[#12141a]/85 py-2.5 pl-10 pr-4 text-sm text-white placeholder-zinc-500 outline-none backdrop-blur-md focus:border-amber-500"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#12141a]/85 px-3.5 py-2.5 text-xs font-semibold text-zinc-200 outline-none backdrop-blur-md focus:border-amber-500"
          >
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-extrabold text-black shadow-[0_0_25px_rgba(245,158,11,0.35)] transition-all hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" />
          Add New Video
        </button>
      </div>

      {listError && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {listError}
        </div>
      )}

      {/* 4-Column Visual Media Card Grid */}
      {filteredVideos.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#12141a]/85 py-16 text-center text-sm text-zinc-500 backdrop-blur-md">
          No videos found. Click &quot;+ Add New Video&quot; to create one.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredVideos.map((video) => {
            const subCount = video.sub_videos?.[0]?.count ?? 0;
            return (
              <div
                key={video.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#12141a]/85 backdrop-blur-md transition-all hover:border-amber-500/40"
              >
                {/* 16:9 Thumbnail */}
                <div className="relative aspect-video w-full overflow-hidden bg-black">
                  <img
                    src={video.thumbnail_url}
                    alt={video.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#12141a] via-transparent to-black/30" />

                  {/* Top-left Status Pills */}
                  <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase backdrop-blur-md ${
                        video.is_published
                          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                          : 'bg-zinc-900/80 text-zinc-400 ring-1 ring-white/10'
                      }`}
                    >
                      {video.is_published ? 'Published' : 'Draft'}
                    </span>
                    {video.is_featured && (
                      <span className="rounded-md bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-black uppercase">
                        Featured
                      </span>
                    )}
                  </div>

                  {/* Top-right Parts Badge */}
                  <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-zinc-100 backdrop-blur-md">
                    <Layers className="h-3 w-3 text-amber-400" />
                    {subCount} Parts
                  </span>
                </div>

                {/* Body */}
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h3 className="line-clamp-2 text-sm font-bold text-white">
                      {video.title}
                    </h3>
                    <div className="mt-2.5 flex items-center justify-between text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1 text-violet-300">
                        <Eye className="h-3.5 w-3.5" />
                        {video.views_count.toLocaleString()}
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <MousePointerClick className="h-3.5 w-3.5" />
                        {(video.ad_clicks || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Footer Actions */}
                  <div className="mt-4 flex items-center gap-2 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => openEditModal(video)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/10 bg-zinc-900 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-amber-500/40 hover:text-amber-400"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(video)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/10 bg-zinc-900 py-1.5 text-[11px] font-semibold text-amber-400 hover:border-amber-500/40"
                    >
                      <Layers className="h-3 w-3" />
                      Parts
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteVideo(video)}
                      aria-label="Delete video"
                      className="inline-flex items-center justify-center rounded-lg border border-red-500/20 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20"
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

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm sm:p-4">
          <div className="max-h-[90vh] w-[95vw] max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#12141a] p-4 shadow-2xl sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                {isCreating ? 'Create New Video Post' : `Edit: ${editingVideo?.title}`}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveVideo} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
                />
              </div>

              {/* Cover Thumbnail URL + Upload */}
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Cover Thumbnail URL * (or upload image)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    required
                    value={thumbnailUrl}
                    onChange={(e) => setThumbnailUrl(e.target.value.trim())}
                    placeholder="https://..."
                    className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-700">
                    <Upload className="h-3.5 w-3.5 text-amber-400" />
                    {uploadingThumb ? 'Uploading...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleThumbnailUpload}
                      disabled={uploadingThumb}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Custom Ad Link Override
                  </label>
                  <input
                    type="url"
                    value={customAdLink}
                    onChange={(e) => setCustomAdLink(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-300">
                  <input
                    type="checkbox"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-500"
                  />
                  Published
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-300">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-500"
                  />
                  Featured (Hero)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-300">
                  <input
                    type="checkbox"
                    checked={isFresh}
                    onChange={(e) => setIsFresh(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-500"
                  />
                  Fresh in 24h
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl border border-zinc-700 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-black hover:bg-amber-400 disabled:opacity-60"
                >
                  {mirroringVideo
                    ? 'Mirroring to R2...'
                    : saving
                    ? 'Saving...'
                    : isCreating
                    ? 'Create & Add Parts'
                    : 'Save Changes'}
                </button>
              </div>
            </form>

            {/* Video / Image Parts Section */}
            {editingVideo && (
              <div className="mt-6 border-t border-white/10 pt-5">
                <h4 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
                  <Layers className="h-4 w-4 text-amber-400" />
                  Media Parts ({subVideos.length}) — Images auto-render on top, Videos below
                </h4>

                <div className="space-y-2.5 rounded-xl border border-white/10 bg-zinc-950/70 p-3">
                  <select
                    value={subType}
                    onChange={(e) => setSubType(e.target.value as VideoType)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white outline-none focus:border-amber-500"
                  >
                    <option value="embed">Iframe / Google Drive / Website Embed</option>
                    <option value="direct">Direct MP4/WebM/M3U8</option>
                  </select>

                  <div className="flex flex-wrap gap-2">
                    <input
                      type="url"
                      value={subUrl}
                      onChange={(e) => setSubUrl(e.target.value)}
                      placeholder="Paste Video URL, Google Drive link, or Image URL *"
                      className="min-w-[200px] flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white outline-none focus:border-amber-500"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-700">
                      <ImageIcon className="h-3.5 w-3.5 text-violet-400" />
                      {uploadingSubMedia ? '...' : 'Image'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleSubMediaFileUpload(e, 'thumbnails')}
                        disabled={uploadingSubMedia}
                        className="hidden"
                      />
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-700">
                      <Film className="h-3.5 w-3.5 text-amber-400" />
                      {uploadingSubMedia ? '...' : 'Video'}
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/*"
                        onChange={(e) => handleSubMediaFileUpload(e, 'videos')}
                        disabled={uploadingSubMedia}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={addingSub || !subUrl.trim()}
                      onClick={handleAddSubVideo}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-black hover:bg-amber-400 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {mirroringSub
                        ? 'Mirroring to R2...'
                        : addingSub
                        ? 'Adding...'
                        : 'Add Part'}
                    </button>
                  </div>
                </div>

                {subVideos.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {subVideos.map((sub, idx) => {
                      const isImg = isImageUrl(sub.video_url);
                      return (
                        <li
                          key={sub.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-semibold text-white">
                              {idx + 1}. {sub.title}
                            </span>
                            <span
                              className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                isImg
                                  ? 'bg-violet-500/20 text-violet-300'
                                  : 'bg-zinc-800 text-amber-400'
                              }`}
                            >
                              {isImg ? 'image' : sub.video_type}
                            </span>
                            <p className="truncate text-[11px] text-zinc-500">
                              {sub.video_url}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveSubVideo(idx, -1)}
                              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-30"
                              title="Move up"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === subVideos.length - 1}
                              onClick={() => handleMoveSubVideo(idx, 1)}
                              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-30"
                              title="Move down"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSubVideo(sub)}
                              className="rounded p-1 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                              title="Delete part"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
