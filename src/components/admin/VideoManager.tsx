import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  Film,
  Layers,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  deleteFileFromR2,
  mirrorExternalUrlToR2,
  uploadMediaFile,
} from '../../lib/storageUpload';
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

export function VideoManager({ videos, categories, onRefresh }: VideoManagerProps) {
  const [editingVideo, setEditingVideo] = useState<Video | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Main video form state (Cover Thumbnail Only — no main video URL/type)
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [category, setCategory] = useState('General');
  const [description, setDescription] = useState('');
  const [customAdLink, setCustomAdLink] = useState('');
  const [duration, setDuration] = useState('05:00');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isFresh, setIsFresh] = useState(true);
  const [isPublished, setIsPublished] = useState(true);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [mirroringVideo, setMirroringVideo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Sub-videos state
  const [subVideos, setSubVideos] = useState<SubVideo[]>([]);
  const [subTitle, setSubTitle] = useState('');
  const [subUrl, setSubUrl] = useState('');
  const [subType, setSubType] = useState<VideoType>('embed');
  const [subThumb, setSubThumb] = useState('');
  const [uploadingSubVideo, setUploadingSubVideo] = useState(false);
  const [mirroringSub, setMirroringSub] = useState(false);
  const [addingSub, setAddingSub] = useState(false);

  const defaultCat = categories[0]?.name || 'General';

  const openCreateModal = () => {
    setIsCreating(true);
    setEditingVideo(null);
    setTitle('');
    setSlug('');
    setThumbnailUrl('');
    setCategory(defaultCat);
    setDescription('');
    setCustomAdLink('');
    setDuration('05:00');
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
    setSlug(video.slug);
    setThumbnailUrl(video.thumbnail_url);
    setCategory(video.category || defaultCat);
    setDescription(video.description ?? '');
    setCustomAdLink(video.custom_ad_link ?? '');
    setDuration(video.duration || '05:00');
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

  const handleSubVideoFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSubVideo(true);
    setFormError(null);

    try {
      const publicUrl = await uploadMediaFile(file, 'videos');
      setSubUrl(publicUrl);
      setSubType('direct');
    } catch (err) {
      setFormError(
        `Video upload failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setUploadingSubVideo(false);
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

    const finalSlug = slug.trim() || slugify(title) || `video-${Date.now()}`;
    const payload = {
      title: title.trim(),
      slug: finalSlug,
      thumbnail_url: mirroredThumbUrl,
      category: category.trim() || 'General',
      description: description.trim() || null,
      main_video_url: null,
      video_type: 'embed' as VideoType,
      custom_ad_link: customAdLink.trim() || null,
      duration: duration.trim() || '05:00',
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
    if (!window.confirm(`Delete "${video.title}" and all its sub-videos?`)) return;

    // Fetch all associated sub_videos to clean up R2 objects permanently
    const { data: subsData } = await supabase
      .from('sub_videos')
      .select('video_url, thumbnail_url')
      .eq('video_id', video.id);

    const urlsToDelete: (string | null | undefined)[] = [video.thumbnail_url];
    if (subsData) {
      for (const s of subsData) {
        urlsToDelete.push(s.video_url, s.thumbnail_url);
      }
    }
    await Promise.all(urlsToDelete.map((u) => deleteFileFromR2(u)));

    const { error } = await supabase.from('videos').delete().eq('id', video.id);
    if (!error) {
      await onRefresh();
    }
  };

  const handleAddSubVideo = async () => {
    if (!editingVideo || !subTitle.trim() || !subUrl.trim()) return;
    setAddingSub(true);
    setMirroringSub(true);

    const mirroredSubUrl = await mirrorExternalUrlToR2(subUrl.trim(), 'videos');
    const mirroredSubThumb = subThumb.trim()
      ? await mirrorExternalUrlToR2(subThumb.trim(), 'thumbnails')
      : null;

    setMirroringSub(false);

    const nextOrder =
      subVideos.length > 0
        ? Math.max(...subVideos.map((s) => s.sort_order)) + 1
        : 0;

    const { data, error } = await supabase
      .from('sub_videos')
      .insert({
        video_id: editingVideo.id,
        title: subTitle.trim(),
        video_url: mirroredSubUrl,
        video_type: subType,
        thumbnail_url: mirroredSubThumb,
        sort_order: nextOrder,
      })
      .select('*')
      .single();

    if (!error && data) {
      setSubVideos((prev) => [...prev, data as SubVideo]);
      setSubTitle('');
      setSubUrl('');
      setSubThumb('');
      await onRefresh();
    } else if (error) {
      setFormError(error.message);
    }
    setAddingSub(false);
  };

  const handleDeleteSubVideo = async (sub: SubVideo) => {
    await Promise.all([
      deleteFileFromR2(sub.video_url),
      deleteFileFromR2(sub.thumbnail_url),
    ]);

    const { error } = await supabase.from('sub_videos').delete().eq('id', sub.id);
    if (!error) {
      setSubVideos((prev) => prev.filter((s) => s.id !== sub.id));
      await onRefresh();
    }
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

  // Ensure current category is always selectable even if deleted from categories table
  const categoryOptions = categories.some((c) => c.name === category)
    ? categories
    : [{ id: 'current', name: category, slug: slugify(category), created_at: '' }, ...categories];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white">Videos ({videos.length})</h2>
          <p className="text-xs text-zinc-400">
            Create cover posts, upload thumbnails, and add stacked video parts.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-black shadow-lg shadow-amber-500/20 hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" />
          New Video
        </button>
      </div>

      {/* Videos List */}
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#141418]">
        {videos.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-500">
            No videos yet. Click "New Video" to add one.
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {videos.map((video) => {
              const subCount = video.sub_videos?.[0]?.count ?? 0;
              return (
                <div
                  key={video.id}
                  className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <img
                      src={video.thumbnail_url}
                      alt={video.title}
                      className="h-14 w-24 shrink-0 rounded-lg bg-zinc-900 object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-white">
                          {video.title}
                        </span>
                        {video.is_featured && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-400">
                            #1 Featured
                          </span>
                        )}
                        {!video.is_published && (
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                            Draft
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                        <span className="text-amber-400/90">{video.category}</span>
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3 w-3" />
                          {video.views_count}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Layers className="h-3 w-3 text-amber-400" />
                          {subCount} parts
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(video)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-amber-500/40 hover:text-amber-400"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit & Parts
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteVideo(video)}
                      className="inline-flex items-center justify-center rounded-lg border border-red-500/20 bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20"
                      aria-label="Delete video"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-4 pt-10 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#141418] p-6 shadow-2xl">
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
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (isCreating) setSlug(slugify(e.target.value));
                    }}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Slug *
                  </label>
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => setSlug(slugify(e.target.value))}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
                  />
                </div>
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
                    onChange={(e) => setThumbnailUrl(e.target.value)}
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

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
                    Duration
                  </label>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="05:00"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
                  />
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
                  Featured (Hero #1)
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

            {/* Sub-Videos Section */}
            {editingVideo && (
              <div className="mt-6 border-t border-white/10 pt-5">
                <h4 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
                  <Layers className="h-4 w-4 text-amber-400" />
                  Stacked Video Parts ({subVideos.length})
                </h4>

                <div className="space-y-2.5 rounded-xl border border-white/10 bg-zinc-950/70 p-3">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      value={subTitle}
                      onChange={(e) => setSubTitle(e.target.value)}
                      placeholder="Part title (e.g. Part 1)"
                      className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white outline-none focus:border-amber-500"
                    />
                    <select
                      value={subType}
                      onChange={(e) => setSubType(e.target.value as VideoType)}
                      className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white outline-none focus:border-amber-500"
                    >
                      <option value="embed">Iframe / Google Drive Embed</option>
                      <option value="direct">Direct MP4/WebM/M3U8</option>
                      <option value="external">External Link</option>
                    </select>
                  </div>

                  {/* Video URL + Direct Video Upload */}
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={subUrl}
                      onChange={(e) => setSubUrl(e.target.value)}
                      placeholder="Video URL or Google Drive link *"
                      className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white outline-none focus:border-amber-500"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-700">
                      <Film className="h-3.5 w-3.5 text-amber-400" />
                      {uploadingSubVideo ? 'Uploading...' : 'Upload Video'}
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/*"
                        onChange={handleSubVideoFileUpload}
                        disabled={uploadingSubVideo}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={subThumb}
                      onChange={(e) => setSubThumb(e.target.value)}
                      placeholder="Part Thumbnail URL (optional)"
                      className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      disabled={addingSub || !subTitle.trim() || !subUrl.trim()}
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
                    {subVideos.map((sub, idx) => (
                      <li
                        key={sub.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-white">
                            {idx + 1}. {sub.title}
                          </span>
                          <span className="ml-2 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-amber-400">
                            {sub.video_type}
                          </span>
                          <p className="truncate text-[11px] text-zinc-500">{sub.video_url}</p>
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
                    ))}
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
