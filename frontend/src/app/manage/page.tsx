"use client";

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowLeft, UploadCloud, Trash2, RefreshCw, Film, AlertTriangle } from 'lucide-react';
import AmbientBackground from '@/components/AmbientBackground';
import {
  fetchVideos,
  fetchStorageStats,
  uploadVideo,
  type UploadProgress,
  deleteVideo,
  triggerScan,
  getThumbnailUrl,
  formatBytes,
  formatDuration,
} from '@/lib/api';

export default function ManagePage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState<string[]>([]);
  const [uploadProgress, setUploadProgress] = useState<Record<string, UploadProgress>>({});
  const [warnings, setWarnings] = useState<string[]>([]);
  const [scanOutput, setScanOutput] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  const { data: videos = [], isLoading } = useQuery({
    queryKey: ['videos', 'manage'],
    queryFn: () => fetchVideos({ sort: 'recent' }),
  });

  const { data: storage } = useQuery({
    queryKey: ['storage'],
    queryFn: fetchStorageStats,
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['videos'] });
    queryClient.invalidateQueries({ queryKey: ['storage'] });
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const names = Array.from(files).map((f) => f.name);
    setUploading((prev) => [...prev, ...names]);

    for (const file of Array.from(files)) {
      try {
        setUploadProgress((prev) => ({
          ...prev,
          [file.name]: {
            percent: 0,
            chunksUploaded: 0,
            totalChunks: Math.max(1, Math.ceil(file.size / (25 * 1024 * 1024))),
            bytesUploaded: 0,
            totalBytes: file.size,
            status: 'uploading',
          },
        }));
        const result = await uploadVideo(file, (progress) => {
          setUploadProgress((prev) => ({ ...prev, [file.name]: progress }));
        });
        if (result.duplicates.length > 0) {
          setWarnings((prev) => [
            ...prev,
            `"${file.name}" may be a duplicate of: ${result.duplicates.map((d) => d.title).join(', ')}`,
          ]);
        }
      } catch (err) {
        setWarnings((prev) => [...prev, `Failed to upload "${file.name}": ${(err as Error).message}`]);
      } finally {
        setUploading((prev) => prev.filter((n) => n !== file.name));
        setUploadProgress((prev) => {
          const next = { ...prev };
          delete next[file.name];
          return next;
        });
      }
    }
    refreshAll();
  };

  const handleDelete = async (id: number, title: string) => {
    if (!window.confirm(`Delete "${title}"? This removes the file from disk.`)) return;
    await deleteVideo(id);
    refreshAll();
  };

  const handleScan = async () => {
    setIsScanning(true);
    setScanOutput(null);
    try {
      const result = await triggerScan();
      setScanOutput(result.output);
      refreshAll();
    } catch (err) {
      setScanOutput((err as Error).message);
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <main className="min-h-screen relative font-sans text-white selection:bg-blue-500/30">
      <AmbientBackground />

      <div className="relative z-10 max-w-5xl mx-auto px-6 py-10">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-white/60 hover:text-white transition-colors mb-6"
        >
          <ArrowLeft size={18} />
          Back to library
        </Link>

        <h1 className="text-3xl font-display tracking-wide mb-2">Library Management</h1>
        <p className="text-white/40 text-sm mb-8">Upload videos, scan the media folder, and manage your library.</p>

        {storage && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <p className="text-white/40 text-xs mb-1">Videos</p>
              <p className="text-xl font-semibold">{storage.video_count}</p>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <p className="text-white/40 text-xs mb-1">Library size</p>
              <p className="text-xl font-semibold">{formatBytes(storage.library_bytes)}</p>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <p className="text-white/40 text-xs mb-1">Disk free</p>
              <p className="text-xl font-semibold">{formatBytes(storage.disk_free_bytes)}</p>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <p className="text-white/40 text-xs mb-1">Disk total</p>
              <p className="text-xl font-semibold">{formatBytes(storage.disk_total_bytes)}</p>
            </div>
          </div>
        )}

        {/* Drag and drop upload */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
          }}
          className={`cursor-pointer flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-12 text-center transition-colors ${
            isDragging ? 'border-blue-400 bg-blue-400/10' : 'border-white/15 bg-white/5 hover:bg-white/10'
          }`}
        >
          <UploadCloud size={36} className="text-white/40" />
          <p className="text-white/70 font-medium">Drag and drop video files here, or click to browse</p>
          <p className="text-white/30 text-xs">MP4, MKV, MOV, AVI, WEBM, M4V</p>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="video/*,.mkv,.m4v"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>

        {uploading.length > 0 && (
          <div className="mt-4 space-y-2">
            {uploading.map((name) => (
              <UploadProgressRow key={name} name={name} progress={uploadProgress[name]} />
            ))}
          </div>
        )}

        {warnings.length > 0 && (
          <div className="mt-4 space-y-2">
            {warnings.map((warning, i) => (
              <div
                key={i}
                className="flex items-start gap-2 text-sm text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3"
              >
                <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
                <span>{warning}</span>
              </div>
            ))}
          </div>
        )}

        {/* Folder scan */}
        <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl bg-white/5 border border-white/10 p-6">
          <div className="flex-1">
            <h2 className="font-semibold mb-1">Scan media folder</h2>
            <p className="text-white/40 text-sm">
              Detect new files added directly to the server&apos;s media folder, refresh metadata, and generate thumbnails.
            </p>
          </div>
          <button
            type="button"
            onClick={handleScan}
            disabled={isScanning}
            className="cursor-pointer flex items-center gap-2 px-5 py-2.5 rounded-full bg-blue-500 hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-medium"
          >
            <RefreshCw size={16} className={isScanning ? 'animate-spin' : ''} />
            {isScanning ? 'Scanning...' : 'Scan Folder'}
          </button>
        </div>

        {scanOutput && (
          <pre className="mt-4 text-xs text-white/50 bg-black/40 border border-white/10 rounded-xl p-4 overflow-auto whitespace-pre-wrap">
            {scanOutput}
          </pre>
        )}

        {/* Library table */}
        <h2 className="text-xl font-display tracking-wide mt-10 mb-4 border-l-4 border-blue-500 pl-4">
          Library ({videos.length})
        </h2>

        {isLoading ? (
          <p className="text-white/40 text-sm">Loading...</p>
        ) : (
          <div className="space-y-2">
            {videos.map((video) => (
              <motion.div
                key={video.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex items-center gap-4 rounded-xl bg-white/5 border border-white/10 p-3"
              >
                <div className="w-20 h-12 rounded-lg overflow-hidden bg-slate-900 flex-shrink-0 flex items-center justify-center">
                  {getThumbnailUrl(video.thumbnail_url) ? (
                    <div
                      className="w-full h-full bg-cover bg-center"
                      style={{ backgroundImage: `url(${getThumbnailUrl(video.thumbnail_url)})` }}
                    />
                  ) : (
                    <Film size={20} className="text-white/20" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{video.title}</p>
                  <p className="text-white/40 text-xs truncate">
                    {video.year ?? '—'} · {video.language || '—'} · {video.quality || '—'} ·{' '}
                    {formatDuration(video.duration_seconds)} · {formatBytes(video.file_size_bytes)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(video.id, video.title)}
                  aria-label={`Delete ${video.title}`}
                  className="cursor-pointer flex-shrink-0 w-9 h-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-white/50 hover:text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/30 transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

function UploadProgressRow({ name, progress }: { name: string; progress?: UploadProgress }) {
  const percent = progress?.percent ?? 0;
  const chunksUploaded = progress?.chunksUploaded ?? 0;
  const totalChunks = progress?.totalChunks ?? 1;
  const bytesUploaded = progress?.bytesUploaded ?? 0;
  const totalBytes = progress?.totalBytes ?? 0;
  const status = progress?.status ?? 'uploading';
  const statusLabel =
    status === 'processing'
      ? 'Assembling video on server'
      : status === 'complete'
        ? 'Upload complete'
        : `Pushing chunk ${Math.min(chunksUploaded + 1, totalChunks)} of ${totalChunks}`;

  return (
    <div className="space-y-3 rounded-xl bg-white/5 border border-white/10 p-4">
      <div className="flex items-center gap-2 text-sm text-white/70">
        <RefreshCw size={14} className={status === 'complete' ? '' : 'animate-spin'} />
        <span className="truncate font-medium text-white/80">{name}</span>
        <span className="ml-auto tabular-nums text-white">{percent}%</span>
      </div>

      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
        <div className="h-full rounded-full bg-blue-500 transition-all duration-300" style={{ width: `${percent}%` }} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-white/45">
        <span>{statusLabel}</span>
        <span className="sm:text-center">
          {chunksUploaded}/{totalChunks} chunks received
        </span>
        <span className="sm:text-right">
          {formatBytes(bytesUploaded)} / {formatBytes(totalBytes)}
        </span>
      </div>
    </div>
  );
}
