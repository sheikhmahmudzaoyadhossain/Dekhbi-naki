import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  Layers,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { SubVideo, Video, VideoType, VideoWithSubCount } from '../../types/database';

interface VideoManagerProps {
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

export function VideoManager({ videos, onRefresh }: VideoManagerProps) {
  const [editingVideo, setEditingVideo] = useState<Video | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Main video form state
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [category, setCategory] = useState('General');
  const [description, setDescription] = useState('');
  const [mainVideoUrl, setMainVideoUrl] = useState('');
  const [videoType, setVideoType] = useState<VideoType>('embed');
  const [customAdLink, setCustomAdLink] = useState('');
  const [duration, setDuration] = useState('05:00');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isFresh, setIsFresh] = useState(true);
  const [isPublished, setIsPublished] = useState(true);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Sub-videos state (when editing an existing video)
  const [subVideos, setSubVideos] = useState<SubVideo[]>([]);
  const [subTitle, setSubTitle] = useState('');
  const [subUrl, setSubUrl] = useState('');
  const [subType, setSubType] = useState<VideoType>('embed');
  const [subThumb, setSubThumb] = useState('');
  const [addingSub, setAddingSub] = useState(false);

  const openCreateModal = () => {
    setIsCreating(true);
    setEditingVideo(null);
    setTitle('');
    setSlug('');
    setThumbnailUrl('');
    setCategory('General');
    setDescription('');
    setMainVideoUrl('');
    setVideoType('embed');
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
    setCategory(video.category);
    setDescription(video.description ?? '');
    setMainVideoUrl(video.main_video_url ?? '');
    setVideoType(video.video_type);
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

    const ext = file.name.split('.').pop() || 'jpg';
    const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage
      .from('thumbnails')
      .upload(fileName, file, { cacheControl: '3600', upsert: false });

    if (error) {
      setFormError(`Thumbnail upload failed: ${error.message}`);
    } else {
      const { data } = supabase.storage.from('thumbnails').getPublicUrl(fileName);
      setThumbnailUrl(data.publicUrl);
    }
    setUploadingThumb(false);
  };

  const handleSaveVideo = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);

    const finalSlug = (slug.trim() || slugify(title)) + (isCreating ? '' : '');
    const payload = {
      title: title.trim(),
      slug: finalSlug,
      thumbnail_url: thumbnailUrl.trim(),
      category: category.trim() || 'General',
      description: description.trim() || null,
      main_video_url: mainVideoUrl.trim() || null,
      video_type: videoType,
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
        // Switch straight to edit mode so admin can add sub-videos immediately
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
    const { error } = await supabase.from('videos').delete().eq('id', video.id);
    if (!error) {
      await onRefresh();
    }
  };

  const handleAddSubVideo = async () => {
    if (!editingVideo || !subTitle.trim() || !subUrl.trim()) return;
    setAddingSub(true);
    const nextOrder =
      subVideos.length > 0
        ? Math.max(...subVideos.map((s) => s.sort_order)) + 1
        : 0;

    const { data, error } = await supabase
      .from('sub_videos')
      .insert({
        video_id: editingVideo.id,
        title: subTitle.trim(),
        video_url: subUrl.trim(),
        video_type: subType,
        thumbnail_url: subThumb.trim() || null,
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

  const handleDeleteSubVideo = async (subId: string) => {
    const { error } = await supabase.from('sub_videos').delete().eq('id', subId);
    if (!error) {
      setSubVideos((prev) => prev.filter((s) => s.id !== subId));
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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white">Videos ({videos.length})</h2>
          <p className="text-xs text-zinc-400">
            Create posts, upload thumbnails, and manage multi-part sub-videos.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-rose-500/20 hover:bg-rose-600"
        >
          <Plus className="h-4 w-4" />
          New Video
        </button>
      </div>

      {/* Videos List */}
      <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#18181b]">
        {videos.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-500">
            No videos yet. Click "New Video" to add one.
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/80">
            {videos.map((video) => {
              const subCount = video.sub_videos?.[0]?.count ?? 0;
              return (
                <div
                  key={video.id}
                  className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={video.thumbnail_url}
                      alt={video.title}
                      className="h-14 w-24 shrink-0 rounded-lg object-cover bg-zinc-900"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-white">
                          {video.title}
                        </span>
                        {!video.is_published && (
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                            Draft
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                        <span>{video.category}</span>
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3 w-3" />
                          {video.views_count}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Layers className="h-3 w-3 text-rose-400" />
                          {subCount} parts
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(video)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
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
          <div className="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-[#18181b] p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                {isCreating ? 'Create New Video' : `Edit: ${editingVideo?.title}`}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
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
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-rose-500"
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
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              {/* Thumbnail URL + Upload */}
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Thumbnail URL * (or upload image)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    required
                    value={thumbnailUrl}
                    onChange={(e) => setThumbnailUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-rose-500"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-700">
                    <Upload className="h-3.5 w-3.5" />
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
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Video Type
                  </label>
                  <select
                    value={videoType}
                    onChange={(e) => setVideoType(e.target.value as VideoType)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-rose-500"
                  >
                    <option value="embed">Iframe Embed</option>
                    <option value="direct">Direct MP4/M3U8</option>
                    <option value="external">External Link</option>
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

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Main Video URL
                  </label>
                  <input
                    type="url"
                    value={mainVideoUrl}
                    onChange={(e) => setMainVideoUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Custom Ad Link Override (optional)
                  </label>
                  <input
                    type="url"
                    value={customAdLink}
                    onChange={(e) => setCustomAdLink(e.target.value)}
                    placeholder="Overrides global rotating ads"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-rose-500"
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
                  className="rounded-xl bg-rose-500 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-600 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : isCreating ? 'Create & Add Parts' : 'Save Changes'}
                </button>
              </div>
            </form>

            {/* Sub-Videos Section (only when editing an existing video) */}
            {editingVideo && (
              <div className="mt-6 border-t border-zinc-800 pt-5">
                <h4 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
                  <Layers className="h-4 w-4 text-rose-400" />
                  Sub-Videos / Parts ({subVideos.length})
                </h4>

                {/* Add Sub-Video Form */}
                <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={subTitle}
                    onChange={(e) => setSubTitle(e.target.value)}
                    placeholder="Part title (e.g. Part 1)"
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white outline-none focus:border-rose-500"
                  />
                  <input
                    type="url"
                    value={subUrl}
                    onChange={(e) => setSubUrl(e.target.value)}
                    placeholder="Video URL *"
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white outline-none focus:border-rose-500"
                  />
                  <select
                    value={subType}
                    onChange={(e) => setSubType(e.target.value as VideoType)}
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white outline-none focus:border-rose-500"
                  >
                    <option value="embed">Iframe Embed</option>
                    <option value="direct">Direct MP4/M3U8</option>
                    <option value="external">External Link</option>
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={subThumb}
                      onChange={(e) => setSubThumb(e.target.value)}
                      placeholder="Thumbnail URL (optional)"
                      className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white outline-none focus:border-rose-500"
                    />
                    <button
                      type="button"
                      disabled={addingSub || !subTitle.trim() || !subUrl.trim()}
                      onClick={handleAddSubVideo}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </div>
                </div>

                {/* Sub-Videos List */}
                {subVideos.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {subVideos.map((sub, idx) => (
                      <li
                        key={sub.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-white">
                            {idx + 1}. {sub.title}
                          </span>
                          <span className="ml-2 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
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
                            onClick={() => handleDeleteSubVideo(sub.id)}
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
