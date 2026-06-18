"use client";

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Play, Film, Info, Heart, Bookmark, Eye, EyeOff } from 'lucide-react';
import { formatDuration } from '@/lib/api';

interface VideoCardProps {
  id: number;
  title: string;
  thumbnail?: string;
  quality?: string;
  year?: number | null;
  language?: string;
  durationSeconds?: number;
  progressSeconds?: number;
  isFinished?: boolean;
  isFavorite?: boolean;
  isWatchLater?: boolean;
  isHidden?: boolean;
  isBrowserReady?: boolean;
  onClick: (id: number) => void;
  onToggleFavorite?: (id: number) => void;
  onToggleWatchLater?: (id: number) => void;
  onToggleHidden?: (id: number) => void;
}

const PLACEHOLDER_GRADIENTS = [
  'from-blue-600/40 via-indigo-900/30 to-slate-950',
  'from-orange-600/40 via-rose-900/30 to-slate-950',
  'from-purple-600/40 via-violet-900/30 to-slate-950',
  'from-teal-500/40 via-cyan-900/30 to-slate-950',
  'from-pink-600/40 via-fuchsia-900/30 to-slate-950',
];

export default function VideoCard({
  id,
  title,
  thumbnail,
  quality,
  year,
  language,
  durationSeconds,
  progressSeconds,
  isFinished,
  isFavorite,
  isWatchLater,
  isHidden,
  isBrowserReady = true,
  onClick,
  onToggleFavorite,
  onToggleWatchLater,
  onToggleHidden,
}: VideoCardProps) {
  const gradient = PLACEHOLDER_GRADIENTS[id % PLACEHOLDER_GRADIENTS.length];

  return (
    <motion.div
      onClick={() => onClick(id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick(id);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`Play ${title}`}
      className="relative aspect-video rounded-2xl overflow-hidden cursor-pointer group bg-slate-900 border border-white/10 shadow-xl hover:shadow-2xl hover:shadow-blue-500/20 hover:border-white/20 transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
      whileHover={{ scale: 1.04, y: -8 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
    >
      {thumbnail ? (
        <div
          className="absolute inset-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-110"
          style={{ backgroundImage: `url(${thumbnail})` }}
        />
      ) : (
        <div className={`absolute inset-0 bg-gradient-to-br ${gradient} flex items-center justify-center`}>
          <Film size={56} className="text-white/10 transition-transform duration-500 group-hover:scale-110" />
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
      <div className="absolute inset-0 ring-1 ring-inset ring-white/5 rounded-2xl pointer-events-none" />

      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
        {!isBrowserReady && (
          <div className="px-2 py-0.5 rounded-md bg-amber-500/80 backdrop-blur-md border border-amber-400/30 text-[11px] font-semibold tracking-wide text-white">
            Converting
          </div>
        )}
        {quality && (
          <div className="px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-md border border-white/10 text-[11px] font-semibold tracking-wide text-white/90">
            {quality}
          </div>
        )}
      </div>

      <div className="absolute top-3 left-3 z-30 flex items-center gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-300">
        <Link
          href={`/video/${id}`}
          onClick={(e) => e.stopPropagation()}
          aria-label={`View details for ${title}`}
          className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/80 hover:text-white hover:bg-black/80 transition-colors cursor-pointer"
        >
          <Info size={16} />
        </Link>

        {onToggleFavorite && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(id);
            }}
            aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/10 flex items-center justify-center hover:bg-black/80 transition-colors cursor-pointer"
          >
            <Heart size={16} className={isFavorite ? 'text-rose-500 fill-rose-500' : 'text-white/80'} />
          </button>
        )}

        {onToggleWatchLater && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatchLater(id);
            }}
            aria-label={isWatchLater ? 'Remove from watch later' : 'Add to watch later'}
            className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/10 flex items-center justify-center hover:bg-black/80 transition-colors cursor-pointer"
          >
            <Bookmark size={16} className={isWatchLater ? 'text-blue-400 fill-blue-400' : 'text-white/80'} />
          </button>
        )}

        {onToggleHidden && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleHidden(id);
            }}
            aria-label={isHidden ? 'Unhide video' : 'Hide video'}
            className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/10 flex items-center justify-center hover:bg-black/80 transition-colors cursor-pointer"
          >
            {isHidden ? <Eye size={16} className="text-emerald-400" /> : <EyeOff size={16} className="text-white/80" />}
          </button>
        )}
      </div>

      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-20 pointer-events-none">
        <div className="w-16 h-16 rounded-full bg-orange-500/90 backdrop-blur-md flex items-center justify-center border border-white/30 text-white shadow-2xl shadow-orange-500/40 scale-90 group-hover:scale-100 transition-transform duration-300">
          <Play fill="currentColor" size={24} className="ml-1" />
        </div>
      </div>

      {progressSeconds && progressSeconds > 0 && durationSeconds && durationSeconds > 0 && (
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/10 z-30">
          <div
            className={`h-full rounded-sm ${isFinished ? 'bg-white/40' : 'bg-orange-400'}`}
            style={{ width: `${Math.min(100, (progressSeconds / durationSeconds) * 100)}%` }}
          />
        </div>
      )}

      <div className="absolute bottom-0 left-0 right-0 p-4 z-20">
        <h3 className="text-white font-semibold text-base sm:text-lg leading-snug drop-shadow-md line-clamp-2">
          {title}
        </h3>
        <div className="mt-1 flex items-center gap-2 text-xs text-white/50">
          {year && <span>{year}</span>}
          {language && <span>{language}</span>}
          {!!durationSeconds && <span>{formatDuration(durationSeconds)}</span>}
        </div>
      </div>
    </motion.div>
  );
}
