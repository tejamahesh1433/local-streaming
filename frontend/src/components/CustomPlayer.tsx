"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, RotateCw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { getStreamUrl, getMediaUrl, type SubtitleTrack } from '@/lib/api';
import { usePlayerControls } from '@/hooks/usePlayerControls';
import { useWatchProgress } from '@/hooks/useWatchProgress';
import PlayerControls from './PlayerControls';

interface CustomPlayerProps {
  videoId: number;
  title?: string;
  version?: string | number;
  subtitles?: SubtitleTrack[];
  onClose: () => void;
}

export default function CustomPlayer({ videoId, title, version, subtitles, onClose }: CustomPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  // Capture the version once on mount. The `version` prop is derived from
  // `updated_at`, which changes every few seconds as watch progress syncs in
  // the background. Re-evaluating `src` with a new value would reload the
  // <video> element and reset playback to 0.
  const [initialVersion] = useState(version);
  const [feedback, setFeedback] = useState<{ icon: 'play' | 'pause'; key: number } | null>(null);
  const [seekFeedback, setSeekFeedback] = useState<{ side: 'left' | 'right'; key: number } | null>(null);
  const [activeSubtitleIndex, setActiveSubtitleIndex] = useState<number | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const lastTapRef = useRef(0);
  const tapTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    isPlaying,
    progress,
    duration,
    buffered,
    volume,
    isMuted,
    showControls,
    setShowControls,
    playbackRate,
    setPlaybackRate,
    togglePlay,
    handleTimeUpdate,
    handleLoadedMetadata,
    handleProgressEvent,
    handleScrubStart,
    handleScrubChange,
    handleScrubEnd,
    handleVolumeChange,
    adjustVolume,
    toggleMute,
    toggleFullScreen,
    handleMouseMove,
    skip,
  } = usePlayerControls(videoRef);

  const { markFinished } = useWatchProgress(videoId, videoRef, isPlaying);

  // Apply the selected subtitle track mode whenever activeSubtitleIndex changes.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const apply = () => {
      for (let i = 0; i < video.textTracks.length; i++) {
        video.textTracks[i].mode = i === activeSubtitleIndex ? 'showing' : 'hidden';
      }
    };
    apply();
    video.addEventListener('loadedmetadata', apply, { once: true });
    return () => video.removeEventListener('loadedmetadata', apply);
  // videoRef is stable; subtitles triggers re-run when tracks change
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSubtitleIndex, subtitles]);

  const handleSubtitleChange = useCallback((index: number | null) => {
    setActiveSubtitleIndex(index);
  }, []);

  const flashFeedback = (icon: 'play' | 'pause') => {
    setFeedback({ icon, key: Date.now() });
  };

  const flashSeek = (side: 'left' | 'right') => {
    setSeekFeedback({ side, key: Date.now() });
  };

  useEffect(() => {
    return () => {
      if (tapTimeoutRef.current) clearTimeout(tapTimeoutRef.current);
    };
  }, []);

  // Keyboard shortcuts: space/k = play/pause, arrows = seek/volume, m = mute, f = fullscreen.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case ' ':
        case 'k':
          e.preventDefault();
          togglePlay();
          flashFeedback(videoRef.current?.paused ? 'play' : 'pause');
          break;
        case 'ArrowRight':
          e.preventDefault();
          skip(10);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          skip(-10);
          break;
        case 'ArrowUp':
          e.preventDefault();
          adjustVolume(0.1);
          break;
        case 'ArrowDown':
          e.preventDefault();
          adjustVolume(-0.1);
          break;
        case 'm':
          toggleMute();
          break;
        case 'f':
          toggleFullScreen();
          break;
        case 'Escape':
          onClose();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlay, skip, adjustVolume, toggleMute, toggleFullScreen, onClose]);

  // Single tap toggles play/pause. Double tap on the left/right thirds
  // skips backward/forward 10s, matching mobile streaming app conventions.
  const handleVideoClick = (e: React.MouseEvent<HTMLVideoElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    const now = Date.now();
    const video = videoRef.current;

    if (now - lastTapRef.current < 300) {
      if (tapTimeoutRef.current) clearTimeout(tapTimeoutRef.current);
      lastTapRef.current = 0;

      if (ratio < 0.35) {
        skip(-10);
        flashSeek('left');
      } else if (ratio > 0.65) {
        skip(10);
        flashSeek('right');
      } else {
        togglePlay();
        flashFeedback(videoRef.current?.paused ? 'play' : 'pause');
      }
      return;
    }

    lastTapRef.current = now;
    if (video?.paused) {
      togglePlay();
      flashFeedback('play');
      tapTimeoutRef.current = setTimeout(() => {
        lastTapRef.current = 0;
      }, 280);
      return;
    }

    tapTimeoutRef.current = setTimeout(() => {
      togglePlay();
      flashFeedback(videoRef.current?.paused ? 'play' : 'pause');
      lastTapRef.current = 0;
    }, 280);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex items-center justify-center"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => isPlaying && setShowControls(false)}
    >
      <video
        ref={videoRef}
        src={getStreamUrl(videoId, initialVersion)}
        className="w-full h-full object-contain"
        preload="metadata"
        playsInline
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onProgress={handleProgressEvent}
        onClick={handleVideoClick}
        onError={() => {
          setPlaybackError(
            'This video format is not supported by your browser. Try re-scanning your library to convert it.'
          );
        }}
        onEnded={() => {
          markFinished(videoRef.current?.duration ?? 0);
          onClose();
        }}
      >
        {subtitles?.map((subtitle) => (
          <track
            key={subtitle.id}
            kind="subtitles"
            src={getMediaUrl(subtitle.url)}
            srcLang={subtitle.language.slice(0, 2).toLowerCase()}
            label={subtitle.language}
          />
        ))}
      </video>

      {/* Playback error overlay */}
      {playbackError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-10">
          <div className="text-center max-w-md px-6">
            <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mx-auto mb-4 text-red-400"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            <p className="text-white text-lg font-medium mb-2">Cannot Play Video</p>
            <p className="text-white/70 text-sm mb-6">{playbackError}</p>
            <button
              type="button"
              className="px-6 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors"
              onClick={onClose}
            >
              Go Back
            </button>
          </div>
        </div>
      )}

      {/* Center play/pause feedback */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            key={feedback.key}
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onAnimationComplete={() => setFeedback(null)}
          >
            <motion.div
              className="bg-black/50 rounded-full p-6 text-white"
              initial={{ scale: 0.7 }}
              animate={{ scale: 1.1 }}
              exit={{ scale: 1.3 }}
              transition={{ duration: 0.3 }}
            >
              {feedback.icon === 'play' ? <Play size={48} fill="currentColor" /> : <Pause size={48} />}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Double-tap seek feedback */}
      <AnimatePresence>
        {seekFeedback && (
          <motion.div
            key={seekFeedback.key}
            className={`absolute inset-y-0 ${seekFeedback.side === 'left' ? 'left-0' : 'right-0'} w-1/3 flex items-center justify-center pointer-events-none`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onAnimationComplete={() => setSeekFeedback(null)}
          >
            <motion.div
              className="bg-black/50 rounded-full p-5 text-white flex flex-col items-center gap-1"
              initial={{ scale: 0.7 }}
              animate={{ scale: 1.1 }}
              exit={{ scale: 1.3 }}
              transition={{ duration: 0.3 }}
            >
              {seekFeedback.side === 'left' ? <RotateCcw size={36} /> : <RotateCw size={36} />}
              <span className="text-xs font-semibold">10s</span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top bar */}
      <motion.div
        className="absolute top-0 left-0 right-0 p-6 bg-gradient-to-b from-black/80 via-black/40 to-transparent flex items-center justify-between"
        initial={{ opacity: 0 }}
        animate={{ opacity: showControls ? 1 : 0 }}
        transition={{ duration: 0.3 }}
      >
        {title && (
          <h2 className="text-white text-lg font-semibold drop-shadow-md truncate pr-4">{title}</h2>
        )}

        <button
          type="button"
          className="text-white bg-black/50 p-2 rounded-full hover:bg-white/20 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 shrink-0"
          onClick={onClose}
          aria-label="Close player"
        >
          <span className="sr-only">Close</span>
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </motion.div>

      <PlayerControls
        isPlaying={isPlaying}
        progress={progress}
        duration={duration}
        buffered={buffered}
        volume={volume}
        isMuted={isMuted}
        visible={showControls}
        playbackRate={playbackRate}
        subtitles={subtitles}
        activeSubtitleIndex={activeSubtitleIndex}
        onTogglePlay={togglePlay}
        onScrubStart={handleScrubStart}
        onScrubChange={handleScrubChange}
        onScrubEnd={handleScrubEnd}
        onToggleMute={toggleMute}
        onVolumeChange={handleVolumeChange}
        onToggleFullScreen={toggleFullScreen}
        onSkip={skip}
        onPlaybackRateChange={setPlaybackRate}
        onSubtitleChange={handleSubtitleChange}
      />
    </div>
  );
}
