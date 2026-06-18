"use client";

import { useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowLeft, Bookmark, Check, Eye, EyeOff, Film, Heart, Pencil, Play, RotateCcw, Trash2, Upload, X, Download } from 'lucide-react';
import AmbientBackground from '@/components/AmbientBackground';
import CustomPlayer from '@/components/CustomPlayer';
import {
  fetchVideo,
  getThumbnailUrl,
  formatDuration,
  formatBytes,
  toggleFavorite,
  toggleWatchLater,
  toggleHidden,
  uploadSubtitle,
  deleteSubtitle,
  getDownloadUrl,
  updateVideo,
  resetProgress,
  postProgress,
} from '@/lib/api';
import { formatTime } from '@/lib/format';

export default function VideoDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const videoId = Number(params.id);
  const [isPlaying, setIsPlaying] = useState(false);
  const [subtitleLanguage, setSubtitleLanguage] = useState('');
  const [isUploadingSubtitle, setIsUploadingSubtitle] = useState(false);
  const [subtitleError, setSubtitleError] = useState<string | null>(null);
  const subtitleInputRef = useRef<HTMLInputElement>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editForm, setEditForm] = useState({ title: '', year: '', language: '', media_type: '', description: '' });

  const enterEdit = () => {
    if (!video) return;
    setEditForm({
      title: video.title,
      year: video.year ? String(video.year) : '',
      language: video.language,
      media_type: video.media_type,
      description: video.description ?? '',
    });
    setIsEditing(true);
  };

  const handleSave = async () => {
    if (!video) return;
    setIsSaving(true);
    try {
      await updateVideo(video.id, {
        title: editForm.title,
        year: editForm.year ? Number(editForm.year) : null,
        language: editForm.language,
        media_type: editForm.media_type,
        description: editForm.description || null,
      });
      queryClient.invalidateQueries({ queryKey: ['video', videoId] });
      queryClient.invalidateQueries({ queryKey: ['videos'] });
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetProgress = async () => {
    if (!video) return;
    await resetProgress(video.id);
    queryClient.invalidateQueries({ queryKey: ['video', videoId] });
    queryClient.invalidateQueries({ queryKey: ['videos'] });
  };

  const handleMarkWatched = async () => {
    if (!video) return;
    await postProgress(video.id, {
      last_position_seconds: Math.floor(video.duration_seconds),
      is_finished: true,
    });
    queryClient.invalidateQueries({ queryKey: ['video', videoId] });
    queryClient.invalidateQueries({ queryKey: ['videos'] });
  };

  const { data: video, isLoading, isError } = useQuery({
    queryKey: ['video', videoId],
    queryFn: () => fetchVideo(videoId),
    enabled: Number.isFinite(videoId),
  });

  const handleToggleFavorite = async () => {
    if (!video) return;
    await toggleFavorite(video.id);
    queryClient.invalidateQueries({ queryKey: ['video', videoId] });
    queryClient.invalidateQueries({ queryKey: ['videos'] });
  };

  const handleToggleWatchLater = async () => {
    if (!video) return;
    await toggleWatchLater(video.id);
    queryClient.invalidateQueries({ queryKey: ['video', videoId] });
    queryClient.invalidateQueries({ queryKey: ['videos'] });
  };

  const handleToggleHidden = async () => {
    if (!video) return;
    await toggleHidden(video.id);
    queryClient.invalidateQueries({ queryKey: ['video', videoId] });
    queryClient.invalidateQueries({ queryKey: ['videos'] });
  };

  const handleSubtitleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !video) return;

    setIsUploadingSubtitle(true);
    setSubtitleError(null);
    try {
      await uploadSubtitle(video.id, file, subtitleLanguage.trim() || 'Unknown');
      setSubtitleLanguage('');
      queryClient.invalidateQueries({ queryKey: ['video', videoId] });
    } catch (err) {
      setSubtitleError(err instanceof Error ? err.message : 'Failed to upload subtitle');
    } finally {
      setIsUploadingSubtitle(false);
      if (subtitleInputRef.current) subtitleInputRef.current.value = '';
    }
  };

  const handleDeleteSubtitle = async (subtitleId: number) => {
    await deleteSubtitle(subtitleId);
    queryClient.invalidateQueries({ queryKey: ['video', videoId] });
  };

  if (isLoading) {
    return (
      <main className="min-h-screen relative font-sans text-white flex items-center justify-center">
        <AmbientBackground />
        <p className="text-white/40 relative z-10">Loading...</p>
      </main>
    );
  }

  if (isError || !video) {
    return (
      <main className="min-h-screen relative font-sans text-white flex flex-col items-center justify-center gap-4">
        <AmbientBackground />
        <p className="text-white/40 relative z-10">Could not load this video.</p>
        <button
          type="button"
          onClick={() => router.push('/')}
          className="relative z-10 cursor-pointer px-5 py-2 rounded-full bg-white/10 border border-white/10 text-sm hover:bg-white/20 transition-colors"
        >
          Back to library
        </button>
      </main>
    );
  }

  const hasProgress = video.progress_seconds > 0 && !video.is_finished;
  const thumbnail = getThumbnailUrl(video.thumbnail_url);

  return (
    <main className="min-h-screen relative font-sans text-white selection:bg-blue-500/30">
      <AmbientBackground />

      <div className="relative z-10 max-w-5xl mx-auto px-6 py-10">
        <button
          type="button"
          onClick={() => router.push('/')}
          className="cursor-pointer inline-flex items-center gap-2 text-sm text-white/60 hover:text-white transition-colors mb-6"
        >
          <ArrowLeft size={18} />
          Back to library
        </button>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="rounded-3xl overflow-hidden border border-white/10 bg-white/5 shadow-2xl"
        >
          <div className="relative aspect-video bg-slate-900">
            {thumbnail ? (
              <div
                className="absolute inset-0 bg-cover bg-center"
                style={{ backgroundImage: `url(${thumbnail})` }}
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-blue-600/40 via-indigo-900/30 to-slate-950">
                <Film size={64} className="text-white/10" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />

            <button
              type="button"
              onClick={() => setIsPlaying(true)}
              aria-label={hasProgress ? 'Resume playback' : 'Play video'}
              className="absolute inset-0 flex items-center justify-center cursor-pointer group"
            >
              <div className="w-20 h-20 rounded-full bg-orange-500/90 backdrop-blur-md flex items-center justify-center border border-white/30 text-white shadow-2xl shadow-orange-500/40 scale-90 group-hover:scale-100 transition-transform duration-300">
                <Play fill="currentColor" size={32} className="ml-1" />
              </div>
            </button>
          </div>

          <div className="p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              {isEditing ? (
                <input
                  type="text"
                  value={editForm.title}
                  onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                  className="flex-1 text-2xl sm:text-3xl font-display tracking-wide bg-white/10 border border-white/20 rounded-xl px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
              ) : (
                <h1 className="text-2xl sm:text-4xl font-display tracking-wide">{video.title}</h1>
              )}
              <div className="flex items-center gap-2 flex-shrink-0">
                {isEditing ? (
                  <>
                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={isSaving}
                      aria-label="Save changes"
                      className="cursor-pointer w-11 h-11 rounded-full bg-blue-500 border border-blue-400 flex items-center justify-center hover:bg-blue-600 transition-colors disabled:opacity-50"
                    >
                      <Check size={20} className="text-white" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      aria-label="Cancel editing"
                      className="cursor-pointer w-11 h-11 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors"
                    >
                      <X size={20} className="text-white/60" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={enterEdit}
                      aria-label="Edit metadata"
                      className="cursor-pointer flex-shrink-0 w-11 h-11 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors"
                    >
                      <Pencil size={18} className="text-white/60" />
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleWatchLater}
                      aria-label={video.is_watch_later ? 'Remove from watch later' : 'Add to watch later'}
                      className="cursor-pointer flex-shrink-0 w-11 h-11 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors"
                    >
                      <Bookmark
                        size={20}
                        className={video.is_watch_later ? 'text-blue-400 fill-blue-400' : 'text-white/60'}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleFavorite}
                      aria-label={video.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
                      className="cursor-pointer flex-shrink-0 w-11 h-11 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors"
                    >
                      <Heart
                        size={20}
                        className={video.is_favorite ? 'text-rose-500 fill-rose-500' : 'text-white/60'}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleHidden}
                      aria-label={video.is_hidden ? 'Unhide video' : 'Hide video'}
                      className="cursor-pointer flex-shrink-0 w-11 h-11 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors"
                    >
                      {video.is_hidden ? (
                        <Eye size={20} className="text-emerald-400" />
                      ) : (
                        <EyeOff size={20} className="text-white/60" />
                      )}
                    </button>
                  </>
                )}
              </div>
            </div>

            {isEditing ? (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="number"
                  value={editForm.year}
                  onChange={(e) => setEditForm((f) => ({ ...f, year: e.target.value }))}
                  placeholder="Year"
                  className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
                <input
                  type="text"
                  value={editForm.language}
                  onChange={(e) => setEditForm((f) => ({ ...f, language: e.target.value }))}
                  placeholder="Language (e.g. English)"
                  className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
                <select
                  value={editForm.media_type}
                  onChange={(e) => setEditForm((f) => ({ ...f, media_type: e.target.value }))}
                  className="cursor-pointer px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                >
                  <option value="movie">Movie</option>
                  <option value="series">Series</option>
                  <option value="short">Short</option>
                  <option value="other">Other</option>
                </select>
                <textarea
                  value={editForm.description}
                  onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Description (optional)"
                  rows={2}
                  className="sm:col-span-3 px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-400 resize-none"
                />
              </div>
            ) : (
              <>
                <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-white/60">
                  {video.year && <span>{video.year}</span>}
                  {video.language && <span>{video.language}</span>}
                  {video.quality && (
                    <span className="px-2 py-0.5 rounded-md bg-white/10 border border-white/10 text-xs font-semibold">
                      {video.quality}
                    </span>
                  )}
                  <span className="capitalize">{video.media_type}</span>
                  {!!video.duration_seconds && <span>{formatDuration(video.duration_seconds)}</span>}
                  {video.width && video.height && (
                    <span>
                      {video.width}&times;{video.height}
                    </span>
                  )}
                  <span>{formatBytes(video.file_size_bytes)}</span>
                </div>

                {video.description && (
                  <p className="mt-4 text-white/70 leading-relaxed">{video.description}</p>
                )}
              </>
            )}

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="rounded-xl bg-white/5 border border-white/10 p-4">
                <p className="text-white/40 mb-1">Original filename</p>
                <p className="text-white/80 break-all">{video.original_filename}</p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-4">
                <p className="text-white/40 mb-1">Last watched</p>
                <p className="text-white/80">
                  {video.updated_at ? new Date(video.updated_at).toLocaleString() : 'Never watched'}
                </p>
              </div>
            </div>

            {(video.progress_seconds > 0 || video.is_finished) && (
              <div className="mt-4 flex items-center gap-3 flex-wrap">
                {hasProgress && (
                  <p className="text-sm text-white/50">
                    Resume from {formatTime(video.progress_seconds)}
                  </p>
                )}
                {video.is_finished && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 border border-white/10 text-white/50">
                    Watched
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleResetProgress}
                  className="cursor-pointer flex items-center gap-1.5 text-xs text-white/40 hover:text-white/70 transition-colors"
                >
                  <RotateCcw size={13} />
                  Reset progress
                </button>
              </div>
            )}
            {!video.is_finished && (
              <button
                type="button"
                onClick={handleMarkWatched}
                className="cursor-pointer mt-3 flex items-center gap-1.5 text-xs text-white/40 hover:text-emerald-400 transition-colors"
              >
                <Check size={13} />
                Mark as watched
              </button>
            )}

            <div className="mt-6 rounded-xl bg-white/5 border border-white/10 p-4">
              <p className="text-white/80 font-medium mb-3">Subtitles</p>

              {video.subtitles.length > 0 && (
                <ul className="space-y-2 mb-4">
                  {video.subtitles.map((subtitle) => (
                    <li
                      key={subtitle.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm"
                    >
                      <span className="text-white/70">{subtitle.language}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteSubtitle(subtitle.id)}
                        aria-label={`Remove ${subtitle.language} subtitle`}
                        className="cursor-pointer text-white/40 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={subtitleLanguage}
                  onChange={(e) => setSubtitleLanguage(e.target.value)}
                  placeholder="Language (e.g. English)"
                  aria-label="Subtitle language"
                  className="flex-1 px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent transition-colors"
                />
                <label className="cursor-pointer flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white/10 border border-white/10 text-sm font-medium hover:bg-white/20 transition-colors">
                  <Upload size={16} />
                  {isUploadingSubtitle ? 'Uploading...' : 'Upload .srt / .vtt'}
                  <input
                    ref={subtitleInputRef}
                    type="file"
                    accept=".srt,.vtt"
                    onChange={handleSubtitleFileChange}
                    disabled={isUploadingSubtitle}
                    className="hidden"
                  />
                </label>
              </div>

              {subtitleError && (
                <p className="mt-2 text-sm text-rose-400" role="alert">
                  {subtitleError}
                </p>
              )}
            </div>

            {!video.is_browser_ready && (
              <div className="mt-6 rounded-xl bg-amber-500/10 border border-amber-500/20 p-4 flex items-start gap-3">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-amber-400 flex-shrink-0 mt-0.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                <div>
                  <p className="text-amber-300 text-sm font-medium">Format not supported by browsers</p>
                  <p className="text-amber-300/60 text-xs mt-1">
                    This video uses a codec or container that browsers can&apos;t play natively. Run a library scan to convert it to a browser-compatible format. You can still download and play it locally.
                  </p>
                </div>
              </div>
            )}

            <div className="mt-6 flex items-center gap-4">
              <button
                type="button"
                onClick={() => setIsPlaying(true)}
                className="flex items-center gap-3 px-8 py-4 bg-white text-black rounded-full font-bold text-lg hover:bg-orange-400 hover:text-white hover:scale-105 transition-all shadow-[0_0_30px_rgba(255,255,255,0.25)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                <Play fill="currentColor" size={24} />
                {hasProgress ? 'Resume' : 'Play Now'}
              </button>

              <a
                href={getDownloadUrl(video.id)}
                download={video.original_filename}
                className="flex items-center gap-3 px-8 py-4 bg-white/10 text-white rounded-full font-bold text-lg hover:bg-white/20 transition-all border border-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                <Download size={24} />
                Download
              </a>
            </div>
          </div>
        </motion.div>
      </div>

      {isPlaying && (
        <CustomPlayer
          videoId={video.id}
          title={video.title}
          version={video.updated_at ?? video.id}
          subtitles={video.subtitles}
          onClose={() => setIsPlaying(false)}
        />
      )}
    </main>
  );
}
