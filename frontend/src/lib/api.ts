export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? '';

export interface SubtitleTrack {
  id: number;
  language: string;
  url: string;
}

export interface Video {
  id: number;
  title: string;
  original_filename: string;
  description: string | null;
  thumbnail_url: string | null;
  file_size_bytes: number;
  duration_seconds: number;
  width: number | null;
  height: number | null;
  quality: string;
  year: number | null;
  language: string;
  media_type: string;
  folder: string;
  added_at: string;
  is_favorite: boolean;
  is_watch_later: boolean;
  is_hidden: boolean;
  is_browser_ready: boolean;
  subtitles: SubtitleTrack[];
  progress_seconds: number;
  is_finished: boolean;
  updated_at: string | null;
}

export interface VideoFilters {
  search?: string;
  year?: number | string;
  language?: string;
  category?: string;
  sort?: string;
}

export interface WatchProgress {
  last_position_seconds: number;
  is_finished: boolean;
}

export interface StorageStats {
  disk_total_bytes: number;
  disk_used_bytes: number;
  disk_free_bytes: number;
  library_bytes: number;
  video_count: number;
}

export async function fetchVideos(filters: VideoFilters = {}): Promise<Video[]> {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.year) params.set('year', String(filters.year));
  if (filters.language) params.set('language', filters.language);
  if (filters.category) params.set('category', filters.category);
  if (filters.sort) params.set('sort', filters.sort);
  const query = params.toString();
  const res = await fetch(`${API_BASE_URL}/api/videos/${query ? `?${query}` : ''}`);
  if (!res.ok) throw new Error('Failed to load videos');
  return res.json();
}

export async function fetchVideo(videoId: number): Promise<Video> {
  const res = await fetch(`${API_BASE_URL}/api/videos/${videoId}/`);
  if (!res.ok) throw new Error('Failed to load video');
  return res.json();
}

export async function toggleFavorite(videoId: number): Promise<{ is_favorite: boolean }> {
  const res = await fetch(`${API_BASE_URL}/api/favorites/${videoId}/`, { method: 'POST' });
  if (!res.ok) throw new Error('Failed to toggle favorite');
  return res.json();
}

export async function toggleWatchLater(videoId: number): Promise<{ is_watch_later: boolean }> {
  const res = await fetch(`${API_BASE_URL}/api/watchlist/${videoId}/`, { method: 'POST' });
  if (!res.ok) throw new Error('Failed to toggle watch later');
  return res.json();
}

export async function toggleHidden(videoId: number): Promise<{ is_hidden: boolean }> {
  const res = await fetch(`${API_BASE_URL}/api/hidden/${videoId}/`, { method: 'POST' });
  if (!res.ok) throw new Error('Failed to toggle hidden');
  return res.json();
}

export async function uploadSubtitle(videoId: number, file: File, language: string): Promise<SubtitleTrack> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('language', language);
  const res = await fetch(`${API_BASE_URL}/api/videos/${videoId}/subtitles/`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? 'Failed to upload subtitle');
  }
  return res.json();
}

export async function deleteSubtitle(subtitleId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/subtitles/${subtitleId}/`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete subtitle');
}

export interface UploadResult {
  video: Video;
  duplicates: { id: number; title: string; file_path: string }[];
}

const UPLOAD_CHUNK_SIZE = 25 * 1024 * 1024;

export interface UploadProgress {
  percent: number;
  chunksUploaded: number;
  totalChunks: number;
  bytesUploaded: number;
  totalBytes: number;
  status: 'uploading' | 'processing' | 'complete';
}

export async function uploadVideo(file: File, onProgress?: (progress: UploadProgress) => void): Promise<UploadResult> {
  const totalChunks = Math.max(1, Math.ceil(file.size / UPLOAD_CHUNK_SIZE));
  const uploadId = `${Date.now()}-${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;

  if (totalChunks > 1) {
    let finalResult: UploadResult | null = null;

    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex += 1) {
      const start = chunkIndex * UPLOAD_CHUNK_SIZE;
      const end = Math.min(file.size, start + UPLOAD_CHUNK_SIZE);
      const formData = new FormData();
      formData.append('file', file.slice(start, end), file.name);
      formData.append('filename', file.name);
      formData.append('upload_id', uploadId);
      formData.append('chunk_index', String(chunkIndex));
      formData.append('chunk_start', String(start));
      formData.append('total_chunks', String(totalChunks));

      onProgress?.({
        percent: Math.round((start / file.size) * 100),
        chunksUploaded: chunkIndex,
        totalChunks,
        bytesUploaded: start,
        totalBytes: file.size,
        status: 'uploading',
      });

      const res = await fetch(`${API_BASE_URL}/api/upload/chunk/`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error ?? 'Failed to upload video chunk');
      }

      const body = await res.json();
      const chunksUploaded = chunkIndex + 1;
      const bytesUploaded = Math.min(file.size, end);
      onProgress?.({
        percent: Math.round((bytesUploaded / file.size) * 100),
        chunksUploaded,
        totalChunks,
        bytesUploaded,
        totalBytes: file.size,
        status: body.complete ? 'processing' : 'uploading',
      });
      if (body.complete) finalResult = body;
    }

    if (!finalResult) throw new Error('Upload did not complete');
    onProgress?.({
      percent: 100,
      chunksUploaded: totalChunks,
      totalChunks,
      bytesUploaded: file.size,
      totalBytes: file.size,
      status: 'complete',
    });
    return finalResult;
  }

  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${API_BASE_URL}/api/upload/`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? 'Failed to upload video');
  }
  onProgress?.({
    percent: 100,
    chunksUploaded: 1,
    totalChunks: 1,
    bytesUploaded: file.size,
    totalBytes: file.size,
    status: 'complete',
  });
  return res.json();
}

export async function deleteVideo(videoId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/videos/${videoId}/delete/`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete video');
}

export async function triggerScan(): Promise<{ output: string }> {
  const res = await fetch(`${API_BASE_URL}/api/scan/`, { method: 'POST' });
  if (!res.ok) throw new Error('Failed to scan media folder');
  return res.json();
}

export async function fetchStorageStats(): Promise<StorageStats> {
  const res = await fetch(`${API_BASE_URL}/api/storage/`);
  if (!res.ok) throw new Error('Failed to load storage stats');
  return res.json();
}

export function getThumbnailUrl(thumbnailUrl: string | null): string | null {
  if (!thumbnailUrl) return null;
  if (thumbnailUrl.startsWith('http')) return thumbnailUrl;
  return `${API_BASE_URL}${thumbnailUrl}`;
}

export function getMediaUrl(path: string): string {
  if (path.startsWith('http')) return path;
  return `${API_BASE_URL}${path}`;
}

export function formatDuration(seconds: number): string {
  if (!seconds) return '';
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  return `${value.toFixed(value >= 10 || exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}

export function getStreamUrl(videoId: number, version?: string | number): string {
  const query = version ? `?v=${encodeURIComponent(version)}` : '';
  return `${API_BASE_URL}/api/stream/${videoId}/${query}`;
}

export function getDownloadUrl(videoId: number): string {
  return `${API_BASE_URL}/api/stream/${videoId}/?download=true`;
}

export async function fetchProgress(videoId: number): Promise<WatchProgress> {
  const res = await fetch(`${API_BASE_URL}/api/progress/${videoId}/`);
  if (!res.ok) throw new Error('Failed to load progress');
  return res.json();
}

export async function postProgress(
  videoId: number,
  data: { last_position_seconds: number; is_finished?: boolean }
): Promise<WatchProgress> {
  const res = await fetch(`${API_BASE_URL}/api/progress/${videoId}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to sync progress');
  return res.json();
}

export async function resetProgress(videoId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/progress/${videoId}/reset/`, { method: 'POST' });
  if (!res.ok) throw new Error('Failed to reset progress');
}

export interface VideoUpdate {
  title?: string;
  description?: string | null;
  year?: number | null;
  language?: string;
  media_type?: string;
}

export async function updateVideo(videoId: number, data: VideoUpdate): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/videos/${videoId}/update/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to update video');
}
