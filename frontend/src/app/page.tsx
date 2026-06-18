"use client";

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import AmbientBackground from '@/components/AmbientBackground';
import VideoCard from '@/components/VideoCard';
import CustomPlayer from '@/components/CustomPlayer';
import {
  fetchVideos,
  fetchStorageStats,
  getThumbnailUrl,
  formatDuration,
  formatBytes,
  formatRelativeTime,
  toggleFavorite,
  toggleWatchLater,
  toggleHidden,
} from '@/lib/api';
import { formatTime } from '@/lib/format';
import { Film, Play, Search, HardDrive, Shuffle, Settings } from 'lucide-react';

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'continue', label: 'Continue Watching' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'watchlist', label: 'Watch Later' },
  { id: 'movies', label: 'Movies' },
  { id: 'series', label: 'Series' },
  { id: 'telugu', label: 'Telugu' },
  { id: 'english', label: 'English' },
  { id: 'hidden', label: 'Hidden' },
];

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.08 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0 },
};

export default function Home() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [activeVideoId, setActiveVideoId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('recent');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const { data: videos = [], isLoading, isError } = useQuery({
    queryKey: ['videos', search, category, sort],
    queryFn: () =>
      fetchVideos({
        search: search || undefined,
        category: category === 'all' ? undefined : category,
        sort,
      }),
  });

  const { data: storageStats } = useQuery({
    queryKey: ['storage'],
    queryFn: fetchStorageStats,
  });

  const isFiltering = search.trim() !== '' || category !== 'all';

  const inProgress = videos
    .filter((video) => video.progress_seconds > 0 && !video.is_finished)
    .sort((a, b) => new Date(b.updated_at ?? 0).getTime() - new Date(a.updated_at ?? 0).getTime());

  const featuredVideo = !isFiltering ? (inProgress[0] ?? videos[0] ?? null) : null;
  const isContinueWatching = inProgress.length > 0 && featuredVideo === inProgress[0];
  const recentlyAdded = [...videos]
    .sort((a, b) => new Date(b.added_at).getTime() - new Date(a.added_at).getTime())
    .slice(0, 8);

  const libraryVideos = isFiltering
    ? videos
    : videos.filter((v) => !recentlyAdded.some((r) => r.id === v.id));

  const suggestions = search.trim() ? videos.slice(0, 5) : [];

  const handleToggleFavorite = async (id: number) => {
    await toggleFavorite(id);
    queryClient.invalidateQueries({ queryKey: ['videos'] });
  };

  const handleToggleWatchLater = async (id: number) => {
    await toggleWatchLater(id);
    queryClient.invalidateQueries({ queryKey: ['videos'] });
  };

  const handleToggleHidden = async (id: number) => {
    await toggleHidden(id);
    queryClient.invalidateQueries({ queryKey: ['videos'] });
  };

  const handleSurpriseMe = () => {
    if (videos.length === 0) return;
    const randomVideo = videos[Math.floor(Math.random() * videos.length)];
    setActiveVideoId(randomVideo.id);
  };

  return (
    <main className="min-h-screen relative font-sans text-white selection:bg-blue-500/30">
      <AmbientBackground />

      {/* Sticky glass header */}
      <header className="fixed top-0 inset-x-0 z-40 bg-black/40 backdrop-blur-xl border-b border-white/5">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="bg-gradient-to-br from-blue-500 to-blue-700 p-2 rounded-xl shadow-lg shadow-blue-500/30">
              <Film size={28} color="white" />
            </div>
            <h1 className="font-display text-2xl tracking-wide bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-orange-400 drop-shadow-sm">
              StreamHub
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {storageStats && (
              <div className="hidden sm:flex items-center gap-4 text-xs text-white/50 px-4 py-2 rounded-full bg-white/5 border border-white/10">
                <span className="flex items-center gap-1.5">
                  <HardDrive size={14} />
                  {storageStats.video_count} videos
                </span>
                <span className="text-white/20">|</span>
                <span>{formatBytes(storageStats.library_bytes)} used</span>
                <span className="text-white/20">|</span>
                <span>{formatBytes(storageStats.disk_free_bytes)} free</span>
              </div>
            )}
            <Link
              href="/manage"
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 text-xs text-white/60 hover:text-white hover:bg-white/10 transition-colors"
            >
              <Settings size={14} />
              <span className="hidden sm:inline">Manage</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="relative z-10 pt-20">
        {/* Hero / Featured */}
        {featuredVideo && !isLoading && !isError && (
          <motion.section
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
            className="relative w-full h-[60vh] max-h-[600px] min-h-[420px] flex items-end pb-16 overflow-hidden"
          >
            <div className="absolute inset-0 z-0">
              {getThumbnailUrl(featuredVideo.thumbnail_url) ? (
                <>
                  <div
                    className="w-full h-full bg-cover bg-center"
                    style={{ backgroundImage: `url(${getThumbnailUrl(featuredVideo.thumbnail_url)})` }}
                  />
                </>
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-blue-900/40 via-slate-900/30 to-black" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/10 to-transparent" />
            </div>

            <div className="max-w-7xl mx-auto w-full px-6 relative z-10">
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25, duration: 0.6 }}
                className="max-w-2xl"
              >
                <span className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur-md rounded-full text-xs font-semibold tracking-widest uppercase text-blue-300 mb-4 border border-white/10 shadow-xl">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse" />
                  {isContinueWatching ? 'Continue Watching' : 'Featured'}
                </span>
                <h2 className="text-4xl sm:text-6xl font-display tracking-wide text-white mb-4 drop-shadow-2xl leading-tight">
                  {featuredVideo.title}
                </h2>
                <div className="flex items-center gap-3 text-sm text-white/60 mb-6">
                  {featuredVideo.year && <span>{featuredVideo.year}</span>}
                  {featuredVideo.language && <span>{featuredVideo.language}</span>}
                  {featuredVideo.quality && (
                    <span className="px-2 py-0.5 rounded-md bg-white/10 border border-white/10 text-xs font-semibold">
                      {featuredVideo.quality}
                    </span>
                  )}
                  {!!featuredVideo.duration_seconds && <span>{formatDuration(featuredVideo.duration_seconds)}</span>}
                </div>
                <div className="flex items-center gap-3 text-xs text-white/40 mb-6">
                  <span>Added {formatRelativeTime(featuredVideo.added_at)}</span>
                  <span className="text-white/20">|</span>
                  <span>{formatBytes(featuredVideo.file_size_bytes)}</span>
                  <span className="text-white/20">|</span>
                  <span>{featuredVideo.folder || 'Library'}</span>
                </div>
                {isContinueWatching && featuredVideo.progress_seconds > 0 && (
                  <div className="mb-6">
                    <p className="text-sm text-white/50 mb-2">
                      Resume from {formatTime(featuredVideo.progress_seconds)}
                    </p>
                    <div className="w-full max-w-xs h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-orange-400"
                        style={{
                          width: `${Math.min(100, (featuredVideo.progress_seconds / featuredVideo.duration_seconds) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setActiveVideoId(featuredVideo.id)}
                  className="flex items-center gap-3 px-8 py-4 bg-white text-black rounded-full font-bold text-lg hover:bg-orange-400 hover:text-white hover:scale-105 transition-all shadow-[0_0_30px_rgba(255,255,255,0.25)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 group"
                >
                  <Play fill="currentColor" size={24} />
                  {isContinueWatching ? 'Resume' : 'Play Now'}
                </button>
              </motion.div>
            </div>
          </motion.section>
        )}

        <div className="max-w-7xl mx-auto px-6 py-12">
          <section>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
              <h2 className="text-2xl sm:text-3xl font-display tracking-wide text-white/90 border-l-4 border-blue-500 pl-4">
                {isFiltering ? 'Results' : featuredVideo ? 'Your Library' : 'Continue Watching'}
              </h2>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  aria-label="Sort videos"
                  className="cursor-pointer h-10 px-3 rounded-full bg-white/5 border border-white/10 text-sm text-white/60 focus:outline-none focus:ring-2 focus:ring-blue-400 appearance-none"
                >
                  <option value="recent">Recent</option>
                  <option value="name">Name</option>
                  <option value="duration">Duration</option>
                  <option value="size">Size</option>
                </select>

                <div ref={searchContainerRef} className="relative w-full sm:w-72">
                  <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 100)}
                    placeholder="Search by title..."
                    aria-label="Search videos"
                    className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white/5 border border-white/10 text-sm text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent transition-colors"
                  />

                  {showSuggestions && suggestions.length > 0 && (
                    <div className="absolute top-full mt-2 w-full rounded-xl bg-black/90 backdrop-blur-xl border border-white/10 shadow-2xl overflow-hidden z-30">
                      {suggestions.map((video) => (
                        <button
                          key={video.id}
                          type="button"
                          onClick={() => {
                            setShowSuggestions(false);
                            router.push(`/video/${video.id}`);
                          }}
                          className="cursor-pointer w-full text-left px-4 py-2.5 text-sm text-white/80 hover:bg-white/10 hover:text-white transition-colors flex items-center justify-between gap-2"
                        >
                          <span className="truncate">{video.title}</span>
                          {video.year && <span className="text-white/30 text-xs flex-shrink-0">{video.year}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleSurpriseMe}
                  aria-label="Play a random video"
                  title="Surprise Me"
                  className="cursor-pointer flex-shrink-0 w-11 h-11 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <Shuffle size={18} />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 mb-8">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`cursor-pointer px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                    category === cat.id
                      ? 'bg-blue-500 text-white border-blue-500'
                      : 'bg-white/5 text-white/60 border-white/10 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {!isFiltering && !isLoading && !isError && recentlyAdded.length > 1 && (
              <div className="mb-10">
                <h3 className="text-lg font-display tracking-wide text-white/70 mb-4">Recently Added</h3>
                <div className="flex gap-4 overflow-x-auto pb-2 -mx-6 px-6 scrollbar-thin">
                  {recentlyAdded.map((video) => (
                    <div key={video.id} className="flex-shrink-0 w-64">
                      <VideoCard
                        id={video.id}
                        title={video.title}
                        thumbnail={getThumbnailUrl(video.thumbnail_url) ?? ''}
                        quality={video.quality}
                        year={video.year}
                        language={video.language}
                        durationSeconds={video.duration_seconds}
                        progressSeconds={video.progress_seconds}
                        isFinished={video.is_finished}
                        isFavorite={video.is_favorite}
                        isWatchLater={video.is_watch_later}
                        isHidden={video.is_hidden}
                        isBrowserReady={video.is_browser_ready}
                        onClick={(id) => setActiveVideoId(id)}
                        onToggleFavorite={handleToggleFavorite}
                        onToggleWatchLater={handleToggleWatchLater}
                        onToggleHidden={handleToggleHidden}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {isError && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-6 backdrop-blur-md">
                <p className="text-red-400 font-medium" role="alert">
                  Could not load videos. Is the backend running?
                </p>
              </div>
            )}

            {!isError && !isLoading && videos.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 bg-white/5 border border-white/10 border-dashed rounded-2xl">
                <Film size={48} className="text-white/20 mb-4" />
                <p className="text-white/40 text-lg">
                  {isFiltering ? 'No videos match your search or filter.' : 'No videos found in your library yet.'}
                </p>
              </div>
            )}

            <motion.div
              variants={containerVariants}
              initial="hidden"
              animate="show"
              className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6"
            >
              {isLoading && !isError
                ? Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="aspect-video rounded-2xl bg-white/5 border border-white/10 animate-pulse motion-reduce:animate-none"
                    />
                  ))
                : libraryVideos.map((video) => (
                    <motion.div key={video.id} variants={itemVariants}>
                      <VideoCard
                        id={video.id}
                        title={video.title}
                        thumbnail={getThumbnailUrl(video.thumbnail_url) ?? ''}
                        quality={video.quality}
                        year={video.year}
                        language={video.language}
                        durationSeconds={video.duration_seconds}
                        progressSeconds={video.progress_seconds}
                        isFinished={video.is_finished}
                        isFavorite={video.is_favorite}
                        isWatchLater={video.is_watch_later}
                        isHidden={video.is_hidden}
                        isBrowserReady={video.is_browser_ready}
                        onClick={(id) => setActiveVideoId(id)}
                        onToggleFavorite={handleToggleFavorite}
                        onToggleWatchLater={handleToggleWatchLater}
                        onToggleHidden={handleToggleHidden}
                      />
                    </motion.div>
                  ))}
            </motion.div>
          </section>
        </div>

        <footer className="border-t border-white/5 py-8 text-center text-white/30 text-sm">
          StreamHub &mdash; your local media library
        </footer>
      </div>

      {activeVideoId !== null && (
        <CustomPlayer
          videoId={activeVideoId}
          title={videos.find((video) => video.id === activeVideoId)?.title}
          version={videos.find((video) => video.id === activeVideoId)?.updated_at ?? activeVideoId}
          subtitles={videos.find((video) => video.id === activeVideoId)?.subtitles}
          onClose={() => setActiveVideoId(null)}
        />
      )}
    </main>
  );
}
