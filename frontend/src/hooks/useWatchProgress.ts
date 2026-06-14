"use client";

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchProgress, postProgress } from '@/lib/api';

export function useWatchProgress(
  videoId: number,
  videoRef: RefObject<HTMLVideoElement | null>,
  isPlaying: boolean
) {
  const queryClient = useQueryClient();

  const { data: initialProgress } = useQuery({
    queryKey: ['progress', videoId],
    queryFn: () => fetchProgress(videoId),
    staleTime: Infinity,
  });

  const { mutate: syncProgress } = useMutation({
    mutationFn: (vars: { currentTime: number; isFinished?: boolean }) =>
      postProgress(videoId, {
        last_position_seconds: Math.floor(vars.currentTime),
        is_finished: vars.isFinished,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['videos'] });
    },
  });

  // Resume from last saved position once, after metadata loads.
  const appliedRef = useRef(false);
  useEffect(() => {
    const video = videoRef.current;
    if (!video || appliedRef.current || !initialProgress) return;

    const applyResume = () => {
      if (initialProgress.last_position_seconds > 0) {
        video.currentTime = initialProgress.last_position_seconds;
      }
      appliedRef.current = true;
    };

    if (video.readyState >= 1) {
      applyResume();
    } else {
      video.addEventListener('loadedmetadata', applyResume, { once: true });
      return () => video.removeEventListener('loadedmetadata', applyResume);
    }
  }, [initialProgress, videoRef]);

  // Periodically sync progress while playing.
  useEffect(() => {
    const interval = setInterval(() => {
      if (isPlaying && videoRef.current) {
        syncProgress({ currentTime: videoRef.current.currentTime });
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [isPlaying, syncProgress, videoRef]);

  // Sync once more on unmount so closing the player doesn't lose progress.
  useEffect(() => {
    const video = videoRef.current;
    return () => {
      if (video) {
        syncProgress({ currentTime: video.currentTime });
      }
    };
  }, [syncProgress, videoRef]);

  const markFinished = useCallback(
    (currentTime: number) => {
      syncProgress({ currentTime, isFinished: true });
    },
    [syncProgress]
  );

  return { markFinished };
}
