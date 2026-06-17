"use client";

import { useState } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize, RotateCcw, RotateCw, Gauge } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { formatTime } from '@/lib/format';
import type { SubtitleTrack } from '@/lib/api';

interface PlayerControlsProps {
  isPlaying: boolean;
  progress: number;
  duration: number;
  buffered: number;
  volume: number;
  isMuted: boolean;
  visible: boolean;
  playbackRate: number;
  subtitles?: SubtitleTrack[];
  activeSubtitleIndex: number | null;
  onTogglePlay: () => void;
  onScrubStart: () => void;
  onScrubChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onScrubEnd: (e: React.SyntheticEvent<HTMLInputElement>) => void;
  onToggleMute: () => void;
  onVolumeChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onToggleFullScreen: () => void;
  onSkip: (seconds: number) => void;
  onPlaybackRateChange: (rate: number) => void;
  onSubtitleChange: (index: number | null) => void;
}

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

const accentButtonClass =
  'text-white hover:text-blue-400 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded';

export default function PlayerControls({
  isPlaying,
  progress,
  duration,
  buffered,
  volume,
  isMuted,
  visible,
  playbackRate,
  subtitles,
  activeSubtitleIndex,
  onTogglePlay,
  onScrubStart,
  onScrubChange,
  onScrubEnd,
  onToggleMute,
  onVolumeChange,
  onToggleFullScreen,
  onSkip,
  onPlaybackRateChange,
  onSubtitleChange,
}: PlayerControlsProps) {
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [subtitleMenuOpen, setSubtitleMenuOpen] = useState(false);

  return (
    <motion.div
      className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-black/90 via-black/60 to-transparent"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : 20 }}
      transition={{ duration: 0.3 }}
    >
      {/* Scrubber */}
      <div className="flex items-center gap-4 mb-4">
        <span className="text-white text-sm w-12 text-right tabular-nums">{formatTime(progress)}</span>
        <div className="relative flex-1 h-1 group">
          {/* Buffered track */}
          <div className="absolute inset-y-0 left-0 rounded-lg bg-white/30 pointer-events-none" style={{ width: `${duration ? (buffered / duration) * 100 : 0}%` }} />
          <input
            type="range"
            min="0"
            max={duration || 100}
            value={progress}
            onMouseDown={onScrubStart}
            onTouchStart={onScrubStart}
            onChange={onScrubChange}
            onMouseUp={onScrubEnd}
            onTouchEnd={onScrubEnd}
            aria-label="Seek video"
            className="absolute inset-0 w-full h-1 bg-transparent rounded-lg appearance-none cursor-pointer accent-blue-500 group-hover:h-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          />
        </div>
        <span className="text-white text-sm w-12 tabular-nums">{formatTime(duration)}</span>
      </div>

      {/* Buttons */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-6">
          <button type="button" onClick={() => onSkip(-10)} aria-label="Rewind 10 seconds" className={accentButtonClass}>
            <RotateCcw size={22} />
          </button>

          <button type="button" onClick={onTogglePlay} aria-label={isPlaying ? 'Pause' : 'Play'} className={accentButtonClass}>
            {isPlaying ? <Pause size={28} /> : <Play size={28} fill="currentColor" />}
          </button>

          <button type="button" onClick={() => onSkip(10)} aria-label="Forward 10 seconds" className={accentButtonClass}>
            <RotateCw size={22} />
          </button>

          <div className="flex items-center gap-2 group">
            <button type="button" onClick={onToggleMute} aria-label={isMuted ? 'Unmute' : 'Mute'} className={accentButtonClass}>
              {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={volume}
              onChange={onVolumeChange}
              aria-label="Volume"
              className="w-0 group-hover:w-24 focus:w-24 h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer accent-blue-500 transition-all opacity-0 group-hover:opacity-100 focus:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            />
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative">
            <button
              type="button"
              onClick={() => setSpeedMenuOpen((open) => !open)}
              aria-label="Playback speed"
              className={`${accentButtonClass} flex items-center gap-1 text-sm px-1`}
            >
              <Gauge size={20} />
              <span className="tabular-nums">{playbackRate}x</span>
            </button>
            <AnimatePresence>
              {speedMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.15 }}
                  className="absolute bottom-full right-0 mb-2 bg-black/90 border border-white/10 rounded-lg overflow-hidden shadow-xl min-w-[5rem]"
                >
                  {PLAYBACK_RATES.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => {
                        onPlaybackRateChange(rate);
                        setSpeedMenuOpen(false);
                      }}
                      className={`block w-full text-left px-4 py-2 text-sm transition-colors cursor-pointer ${
                        rate === playbackRate ? 'text-blue-400 bg-white/5' : 'text-white hover:bg-white/10'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {subtitles && subtitles.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setSubtitleMenuOpen((o) => !o)}
                aria-label="Subtitles"
                className={`${accentButtonClass} flex items-center gap-1 text-xs font-bold px-1.5 py-0.5 rounded border ${
                  activeSubtitleIndex !== null
                    ? 'border-blue-400 text-blue-400'
                    : 'border-white/30 text-white/70'
                }`}
              >
                CC
              </button>
              <AnimatePresence>
                {subtitleMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ duration: 0.15 }}
                    className="absolute bottom-full right-0 mb-2 bg-black/90 border border-white/10 rounded-lg overflow-hidden shadow-xl min-w-[7rem]"
                  >
                    <button
                      type="button"
                      onClick={() => { onSubtitleChange(null); setSubtitleMenuOpen(false); }}
                      className={`block w-full text-left px-4 py-2 text-sm transition-colors cursor-pointer ${
                        activeSubtitleIndex === null ? 'text-blue-400 bg-white/5' : 'text-white hover:bg-white/10'
                      }`}
                    >
                      Off
                    </button>
                    {subtitles.map((track, i) => (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => { onSubtitleChange(i); setSubtitleMenuOpen(false); }}
                        className={`block w-full text-left px-4 py-2 text-sm transition-colors cursor-pointer ${
                          activeSubtitleIndex === i ? 'text-blue-400 bg-white/5' : 'text-white hover:bg-white/10'
                        }`}
                      >
                        {track.language}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <button type="button" onClick={onToggleFullScreen} aria-label="Toggle fullscreen" className={accentButtonClass}>
            <Maximize size={24} />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
