import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  HubSettings,
  RepeatMode,
  SourceInstanceConfig,
  SourceSchema,
  ThemeMode,
  Track,
  UserPlaylist,
} from '../types/music';
import { api } from '../services/api';
import { LyricLine, parseSyncedLyrics } from '../utils/lrcParser';
import { extractPaletteFromCover } from '../utils/colorExtract';

interface PlayerContextValue {
  // 播放状态
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  isLoadingStream: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  lyrics: LyricLine[];
  activeQuality: string;
  palette: [string, string, string];
  // 界面状态
  lyricsOpen: boolean;
  setLyricsOpen: (v: boolean) => void;
  queueOpen: boolean;
  setQueueOpen: (v: boolean) => void;
  theme: ThemeMode;
  resolvedDark: boolean;
  setTheme: (m: ThemeMode) => void;
  toast: string | null;
  showToast: (msg: string) => void;
  // 播放控制
  playTrack: (track: Track, newQueue?: Track[]) => Promise<void>;
  togglePlay: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seekTo: (time: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (trackId: string) => void;
  clearQueue: () => void;
  // 曲库与音源
  favorites: Track[];
  recent: Track[];
  playlists: UserPlaylist[];
  localTracks: Track[];
  sources: SourceInstanceConfig[];
  schemas: SourceSchema[];
  hubSettings: HubSettings;
  updateHubSettings: (patch: Partial<HubSettings>) => Promise<void>;
  isLiked: (trackId: string) => boolean;
  toggleLike: (track: Track) => Promise<void>;
  createPlaylist: (name: string, desc?: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  importLocalFiles: (files: FileList | File[]) => Promise<void>;
  refreshSources: () => Promise<void>;
  setSources: React.Dispatch<React.SetStateAction<SourceInstanceConfig[]>>;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  if (!audioRef.current) {
    audioRef.current = new Audio();
    audioRef.current.preload = 'auto';
  }

  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingStream, setIsLoadingStream] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(() => {
    const saved = localStorage.getItem('aura-volume');
    return saved ? Number(saved) : 0.8;
  });
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('all');
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [activeQuality, setActiveQuality] = useState('');
  const [palette, setPalette] = useState<[string, string, string]>([
    '#FA243C',
    '#5E5CE6',
    '#BF5AF2',
  ]);

  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    return (localStorage.getItem('aura-theme') as ThemeMode) || 'system';
  });
  const [resolvedDark, setResolvedDark] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [favorites, setFavorites] = useState<Track[]>([]);
  const [recent, setRecent] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<UserPlaylist[]>([]);
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [sources, setSources] = useState<SourceInstanceConfig[]>([]);
  const [schemas, setSchemas] = useState<SourceSchema[]>([]);
  const [hubSettings, setHubSettings] = useState<HubSettings>({
    deduplicateSearch: true,
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // 主题跟随系统与切换
  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    localStorage.setItem('aura-theme', mode);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      setResolvedDark(dark);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  // 初始化加载曲库与音源
  const refreshSources = useCallback(async () => {
    try {
      const data = await api.getSources();
      setSources(data.sources);
      setSchemas(data.schemas);
      if (data.hubSettings) setHubSettings(data.hubSettings);
    } catch {
      // 忽略启动竞态
    }
  }, []);

  const updateHubSettings = useCallback(
    async (patch: Partial<HubSettings>) => {
      try {
        const res = await api.updateHubSettings(patch);
        setHubSettings(res.hubSettings);
        showToast('已更新智能聚合网关策略');
      } catch (err) {
        showToast((err as Error).message);
      }
    },
    [showToast]
  );

  useEffect(() => {
    refreshSources();
    api
      .getLibrary()
      .then((lib) => {
        setFavorites(lib.favorites);
        setRecent(lib.recent);
        setPlaylists(lib.playlists);
      })
      .catch(() => {});
  }, [refreshSources]);

  // 音量同步
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = muted ? 0 : volume;
  }, [volume, muted]);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setVolumeState(clamped);
    setMuted(clamped === 0);
    localStorage.setItem('aura-volume', String(clamped));
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => !prev);
  }, []);

  // 核心播放逻辑
  const playTrack = useCallback(
    async (track: Track, newQueue?: Track[]) => {
      const audio = audioRef.current;
      if (!audio) return;

      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.duration || 0);
      setLyrics([]);
      setIsLoadingStream(true);

      if (newQueue && newQueue.length > 0) {
        setQueue(newQueue);
      } else {
        setQueue((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
      }

      // 并行提取封面主色（用于沉浸式光晕）
      extractPaletteFromCover(track.cover).then(setPalette);

      // 并行拉取歌词
      if (track.sourceId === 'local') {
        if (track.localLrc) {
          setLyrics(parseSyncedLyrics(track.localLrc));
        }
      } else {
        api
          .getLyric(track)
          .then((res) => {
            setLyrics(parseSyncedLyrics(res.lrc, res.tlyric));
          })
          .catch(() => {});
      }

      try {
        let streamUrl = '';
        let quality = track.quality || '';

        if (track.sourceId === 'local' && track.playUrl) {
          streamUrl = track.playUrl;
          quality = track.quality || 'Local Lossless';
        } else {
          const stream = await api.getStream(track);
          streamUrl = stream.url;
          quality = stream.quality;
          if (stream.resolvedBy) {
            showToast(`已通过「${stream.resolvedBy}」自动补全完整版音频`);
          }
        }

        setActiveQuality(quality);
        audio.src = streamUrl;
        audio.load();
        await audio.play();
        setIsPlaying(true);

        // 记录最近播放
        if (track.sourceId !== 'local') {
          api
            .recordRecent(track)
            .then((r) => setRecent(r.recent))
            .catch(() => {});
        }

        // 更新系统媒体控制中心
        if ('mediaSession' in navigator) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: track.title,
            artist: track.artist,
            album: track.album,
            artwork: track.cover ? [{ src: track.cover, sizes: '600x600', type: 'image/jpeg' }] : [],
          });
        }
      } catch (err) {
        setIsPlaying(false);
        showToast(`无法播放「${track.title}」：${(err as Error).message}`);
      } finally {
        setIsLoadingStream(false);
      }
    },
    [showToast]
  );

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [currentTrack]);

  const nextTrack = useCallback(() => {
    if (queue.length === 0) return;
    if (repeat === 'one' && currentTrack) {
      const audio = audioRef.current;
      if (audio) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      }
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack?.id);
    let nextIdx = 0;
    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length);
      } while (nextIdx === idx);
    } else {
      nextIdx = idx + 1;
      if (nextIdx >= queue.length) {
        if (repeat === 'all') nextIdx = 0;
        else return;
      }
    }
    playTrack(queue[nextIdx]);
  }, [queue, currentTrack, shuffle, repeat, playTrack]);

  const prevTrack = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 4) {
      audio.currentTime = 0;
      return;
    }
    if (queue.length === 0) return;
    const idx = queue.findIndex((t) => t.id === currentTrack?.id);
    const prevIdx = idx <= 0 ? queue.length - 1 : idx - 1;
    playTrack(queue[prevIdx]);
  }, [queue, currentTrack, playTrack]);

  const seekTo = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(time, audio.duration || time));
    setCurrentTime(audio.currentTime);
  }, []);

  // Audio 事件监听
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onDurationChange = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => nextTrack();
    const onError = () => {
      setIsPlaying(false);
      setIsLoadingStream(false);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [nextTrack]);

  // 系统媒体键 & 全局键盘快捷键
  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.setActionHandler('play', togglePlay);
      navigator.mediaSession.setActionHandler('pause', togglePlay);
      navigator.mediaSession.setActionHandler('previoustrack', prevTrack);
      navigator.mediaSession.setActionHandler('nexttrack', nextTrack);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight') {
        seekTo((audioRef.current?.currentTime || 0) + 5);
      } else if (e.code === 'ArrowLeft') {
        seekTo((audioRef.current?.currentTime || 0) - 5);
      } else if (e.code === 'KeyL') {
        setLyricsOpen((v) => !v);
      } else if (e.code === 'Escape') {
        setLyricsOpen(false);
        setQueueOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, prevTrack, nextTrack, seekTo]);

  const toggleShuffle = useCallback(() => setShuffle((v) => !v), []);
  const cycleRepeat = useCallback(() => {
    setRepeat((prev) => (prev === 'all' ? 'one' : prev === 'one' ? 'off' : 'all'));
  }, []);

  const addToQueue = useCallback(
    (track: Track) => {
      setQueue((prev) => {
        if (prev.some((t) => t.id === track.id)) return prev;
        return [...prev, track];
      });
      showToast(`已添加到待播列表：${track.title}`);
    },
    [showToast]
  );

  const removeFromQueue = useCallback((trackId: string) => {
    setQueue((prev) => prev.filter((t) => t.id !== trackId));
  }, []);

  const clearQueue = useCallback(() => {
    setQueue(currentTrack ? [currentTrack] : []);
  }, [currentTrack]);

  // 曲库操作
  const favoriteSet = useMemo(() => new Set(favorites.map((t) => t.id)), [favorites]);
  const isLiked = useCallback((trackId: string) => favoriteSet.has(trackId), [favoriteSet]);

  const toggleLike = useCallback(
    async (track: Track) => {
      try {
        const res = await api.toggleFavorite(track);
        setFavorites(res.favorites);
        showToast(res.liked ? `已收藏「${track.title}」` : `已取消收藏「${track.title}」`);
      } catch (err) {
        showToast((err as Error).message);
      }
    },
    [showToast]
  );

  const createPlaylist = useCallback(
    async (name: string, desc = '') => {
      const res = await api.createPlaylist(name, desc);
      setPlaylists(res.playlists);
      showToast(`已创建歌单「${res.playlist.name}」`);
    },
    [showToast]
  );

  const deletePlaylist = useCallback(
    async (id: string) => {
      const res = await api.deletePlaylist(id);
      setPlaylists(res.playlists);
      showToast('已删除歌单');
    },
    [showToast]
  );

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, track: Track) => {
      const res = await api.addTrackToPlaylist(playlistId, track);
      setPlaylists(res.playlists);
      showToast(`已加入歌单「${res.playlist.name}」`);
    },
    [showToast]
  );

  const removeTrackFromPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      const res = await api.removeTrackFromPlaylist(playlistId, trackId);
      setPlaylists(res.playlists);
      showToast('已从歌单移除');
    },
    [showToast]
  );

  // 本地音频 + 同名 .lrc 文件导入
  const importLocalFiles = useCallback(
    async (files: FileList | File[]) => {
      const arr = Array.from(files);
      const lrcMap = new Map<string, string>();

      for (const f of arr) {
        if (f.name.toLowerCase().endsWith('.lrc')) {
          const base = f.name.replace(/\.lrc$/i, '');
          lrcMap.set(base, await f.text());
        }
      }

      const audioFiles = arr.filter((f) =>
        /\.(mp3|flac|wav|m4a|ogg|aac|webm)$/i.test(f.name)
      );
      if (audioFiles.length === 0) {
        showToast('请选择 MP3 / FLAC / M4A / WAV 等音频文件');
        return;
      }

      const created: Track[] = audioFiles.map((file) => {
        const baseName = file.name.replace(/\.[^.]+$/, '');
        const parts = baseName.split(/\s*-\s*/);
        const artist = parts.length > 1 ? parts[0].trim() : '本地音乐';
        const title = parts.length > 1 ? parts.slice(1).join(' - ').trim() : baseName;
        const ext = file.name.split('.').pop()?.toUpperCase() || 'AUDIO';
        return {
          id: `local:${file.name}:${file.size}`,
          rawId: file.name,
          sourceId: 'local',
          sourceName: '本地',
          title,
          artist,
          album: '本地曲库',
          cover: '',
          duration: 0,
          playUrl: URL.createObjectURL(file),
          quality: ext === 'FLAC' || ext === 'WAV' ? `Lossless ${ext}` : `Local ${ext}`,
          localLrc: lrcMap.get(baseName),
        };
      });

      setLocalTracks((prev) => {
        const map = new Map(prev.map((t) => [t.id, t]));
        for (const t of created) map.set(t.id, t);
        return Array.from(map.values());
      });
      showToast(`已导入 ${created.length} 首本地曲目`);
    },
    [showToast]
  );

  const value: PlayerContextValue = {
    currentTrack,
    queue,
    isPlaying,
    isLoadingStream,
    currentTime,
    duration,
    volume,
    muted,
    shuffle,
    repeat,
    lyrics,
    activeQuality,
    palette,
    lyricsOpen,
    setLyricsOpen,
    queueOpen,
    setQueueOpen,
    theme,
    resolvedDark,
    setTheme,
    toast,
    showToast,
    playTrack,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    addToQueue,
    removeFromQueue,
    clearQueue,
    favorites,
    recent,
    playlists,
    localTracks,
    sources,
    schemas,
    hubSettings,
    updateHubSettings,
    isLiked,
    toggleLike,
    createPlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    importLocalFiles,
    refreshSources,
    setSources,
  };

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
};

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer 必须在 PlayerProvider 内使用');
  return ctx;
}
