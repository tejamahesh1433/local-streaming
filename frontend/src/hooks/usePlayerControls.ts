"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

const VOLUME_STORAGE_KEY = 'player-volume';
const MUTED_STORAGE_KEY = 'player-muted';

export function usePlayerControls(videoRef: RefObject<HTMLVideoElement | null>) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(() => {
    if (typeof window === 'undefined') return 1;
    const stored = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    return stored !== null ? Number(stored) : 1;
  });
  const [isMuted, setIsMuted] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(MUTED_STORAGE_KEY) === 'true';
  });
  const [showControls, setShowControls] = useState(true);
  const [playbackRate, setPlaybackRateState] = useState(1);

  const controlsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const isScrubbingRef = useRef(false);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play();
      setIsPlaying(true);
    } else {
      video.pause();
      setIsPlaying(false);
    }
  }, [videoRef]);

  const handleTimeUpdate = useCallback(() => {
    if (videoRef.current && !isScrubbingRef.current) {
      setProgress(videoRef.current.currentTime);
    }
  }, [videoRef]);

  const handleLoadedMetadata = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setDuration(video.duration);
    video.volume = volume;
    video.muted = isMuted;
  }, [videoRef, volume, isMuted]);

  const handleProgressEvent = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const buffered = video.buffered;
    if (buffered.length === 0) return;
    setBuffered(buffered.end(buffered.length - 1));
  }, [videoRef]);

  const skip = useCallback(
    (seconds: number) => {
      const video = videoRef.current;
      if (!video) return;
      const next = Math.min(Math.max(0, video.currentTime + seconds), video.duration || Infinity);
      video.currentTime = next;
      setProgress(next);
    },
    [videoRef]
  );

  const setPlaybackRate = useCallback(
    (rate: number) => {
      const video = videoRef.current;
      if (!video) return;
      video.playbackRate = rate;
      setPlaybackRateState(rate);
    },
    [videoRef]
  );

  const handleScrubStart = useCallback(() => {
    isScrubbingRef.current = true;
  }, []);

  const handleScrubChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setProgress(Number(e.target.value));
    },
    []
  );

  const handleScrubEnd = useCallback(
    (e: React.SyntheticEvent<HTMLInputElement>) => {
      isScrubbingRef.current = false;
      if (videoRef.current) {
        videoRef.current.currentTime = Number((e.currentTarget as HTMLInputElement).value);
      }
    },
    [videoRef]
  );

  const persistVolume = useCallback((vol: number, muted: boolean) => {
    window.localStorage.setItem(VOLUME_STORAGE_KEY, String(vol));
    window.localStorage.setItem(MUTED_STORAGE_KEY, String(muted));
  }, []);

  const handleVolumeChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const vol = Number(e.target.value);
      setVolume(vol);
      const muted = vol === 0;
      setIsMuted(muted);
      if (videoRef.current) {
        videoRef.current.volume = vol;
        videoRef.current.muted = muted;
      }
      persistVolume(vol, muted);
    },
    [videoRef, persistVolume]
  );

  const adjustVolume = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video) return;
      const vol = Math.min(1, Math.max(0, video.volume + delta));
      video.volume = vol;
      video.muted = false;
      setVolume(vol);
      setIsMuted(vol === 0);
      persistVolume(vol, false);
    },
    [videoRef, persistVolume]
  );

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const newMuted = !isMuted;
    video.muted = newMuted;
    setIsMuted(newMuted);
    const newVolume = newMuted ? 0 : video.volume || 1;
    setVolume(newVolume);
    persistVolume(newVolume, newMuted);
  }, [videoRef, isMuted, persistVolume]);

  const toggleFullScreen = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!document.fullscreenElement) {
      video.requestFullscreen().catch((err) => console.error(err));
    } else {
      document.exitFullscreen();
    }
  }, [videoRef]);

  const handleMouseMove = useCallback(() => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      if (isPlayingRef.current) setShowControls(false);
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, []);

  return {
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
  };
}
