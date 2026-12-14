import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Search, AlertCircle, Users, ListMusic, Play } from 'lucide-react';
import { Track } from '../types/music';
import { api } from '../services/api';
import { usePlayer } from '../store/PlayerContext';
import { TrackRow } from './TrackRow';
import { CoverArt } from './CoverArt';
import { normalizeSingleArtist } from '../utils/zhNormalize';

interface SearchViewProps {
  query: string;
  onQueryChange: (q: string) => void;
}

function getPrimaryArtist(artist: string): string {
  const raw = (artist || '').trim();
  if (!raw) return '未知歌手';
  const main = raw.split(/\s*(?:\/|,|&|、|feat\.|ft\.)\s*/i)[0]?.trim();
  return normalizeSingleArtist(main || raw);
}

export const SearchView: React.FC<SearchViewProps> = ({ query, onQueryChange }) => {
  const { sources, playTrack } = usePlayer();
  const [selectedSource, setSelectedSource] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'songs' | 'artists'>('songs');
  const [selectedArtist, setSelectedArtist] = useState<string>('all');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [bySource, setBySource] = useState<
    Record<string, { count: number; error?: string; latencyMs: number }>
  >({});
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadingMoreRef = useRef(false);

  const enabledSources = sources.filter((s) => s.enabled);

  const runSearch = async (q: string, src: string, nextPage = 1, append = false) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setTracks([]);
      setBySource({});
      setPage(1);
      setHasMore(false);
      return;
    }
    if (append) {
      if (loadingMoreRef.current) return;
      loadingMoreRef.current = true;
      setLoadingMore(true);
    } else {
      loadingMoreRef.current = false;
      setLoading(true);
    }
    try {
      const res = await api.search(trimmed, src, nextPage, 30);
      const incoming = res.tracks || [];
      setPage(nextPage);
      if (append) {
        let addedCount = 0;
        setTracks((prev) => {
          const seen = new Set(prev.map((t) => t.id));
          const extra = incoming.filter((t) => !seen.has(t.id));
          addedCount = extra.length;
          return [...prev, ...extra];
        });
        setHasMore(addedCount > 0 && nextPage < 15);
      } else {
        setTracks(incoming);
        setBySource(res.bySource || {});
        setSelectedArtist('all');
        setHasMore(incoming.length >= 10);
      }
    } catch {
      if (!append) setTracks([]);
      setHasMore(false);
    } finally {
      setLoading(false);
      setLoadingMore(false);
      loadingMoreRef.current = false;
    }
  };

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loadingMoreRef.current) {
          void runSearch(query, selectedSource, page + 1, true);
        }
      },
      { rootMargin: '320px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, query, selectedSource, page]);

  // 按主歌手聚合分组（用于「按歌手分类」视图与歌手筛选条）
  const artistGroups = useMemo(() => {
    const map = new Map<string, { name: string; cover: string; tracks: Track[] }>();
    for (const t of tracks) {
      const name = getPrimaryArtist(t.artist);
      const key = name.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.tracks.push(t);
        if (!existing.cover && t.cover) existing.cover = t.cover;
      } else {
        map.set(key, { name, cover: t.cover || '', tracks: [t] });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.tracks.length - a.tracks.length);
  }, [tracks]);

  const visibleTracks = useMemo(() => {
    if (selectedArtist === 'all') return tracks;
    const target = selectedArtist.toLowerCase();
    return tracks.filter((t) => getPrimaryArtist(t.artist).toLowerCase() === target);
  }, [tracks, selectedArtist]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (query.trim()) {
        runSearch(query, selectedSource);
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [query, selectedSource]);

  return (
    <div className="px-4 sm:px-6 md:px-8 py-4 md:py-6 max-w-6xl mx-auto space-y-5 md:space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4 space-y-4">
        <h1 className="text-[24px] sm:text-[32px] font-bold tracking-tight">聚合搜索</h1>

        {/* 搜索输入框 */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query, selectedSource);
          }}
          className="relative max-w-2xl"
        >
          <Search
            size={18}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="输入歌名、歌手或关键词，并发搜索所有已启用音源..."
            className="w-full pl-10 pr-24 py-2.5 text-[15px] rounded-xl bg-[var(--bg-card-hover)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-[var(--text-primary)]"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-4 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium transition-colors"
          >
            搜索
          </button>
        </form>

        {/* 音源筛选胶囊条 */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setSelectedSource('all')}
            className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-all ${
              selectedSource === 'all'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            全部音源 ({enabledSources.length})
          </button>

          {sources.map((src) => {
            const stat = bySource[src.id];
            const active = selectedSource === src.id;
            return (
              <button
                key={src.id}
                onClick={() => setSelectedSource(src.id)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-all ${
                  active
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                } ${!src.enabled ? 'opacity-55' : ''}`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: active ? '#fff' : src.color }}
                />
                <span>{src.badge}</span>
                {stat && !stat.error && (
                  <span className="text-[11px] opacity-75">· {stat.count}</span>
                )}
                {stat?.error && (
                  <span title={stat.error}>
                    <AlertCircle size={12} className="text-amber-400" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 结果区域 */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 text-[var(--text-secondary)]">
          <Loader2 size={28} className="animate-spin text-[var(--accent)]" />
          <span className="text-[13.5px]">正在并发检索各家音乐接口...</span>
        </div>
      ) : !query.trim() ? (
        <div className="py-20 text-center space-y-2 text-[var(--text-secondary)]">
          <Search size={36} className="mx-auto opacity-30" />
          <p className="text-[15px] font-medium text-[var(--text-primary)]">
            支持多音源一站式搜索
          </p>
          <p className="text-[13px]">
            你可以在左侧「音源与接口」自由开关 Apple、B站、网易云、QQ 或自建接口
          </p>
        </div>
      ) : tracks.length === 0 ? (
        <div className="py-16 text-center space-y-2.5 text-[var(--text-secondary)]">
          <p className="text-[15px] font-medium text-[var(--text-primary)]">
            未找到与「{query}」匹配的歌曲
          </p>
          {selectedSource !== 'all' && bySource[selectedSource]?.error ? (
            <p className="max-w-lg mx-auto text-[12.5px] px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-300">
              {bySource[selectedSource].error}
            </p>
          ) : (
            <p className="text-[12.5px]">
              可以尝试切换上方的音源标签，或在「音源与接口」检查接口连通性。
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* 顶部工具条：结果统计 + 全部曲目/按歌手分类切换 */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <span className="text-[12px] font-medium text-[var(--text-tertiary)]">
              共找到 {tracks.length} 首曲目 · {artistGroups.length} 位歌手
            </span>

            <div className="inline-flex items-center p-0.5 rounded-xl bg-[var(--bg-card-hover)] border border-[var(--border-hairline)]">
              <button
                onClick={() => setViewMode('songs')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-[12px] font-medium transition-all ${
                  viewMode === 'songs'
                    ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <ListMusic size={13} />
                <span>全部曲目</span>
              </button>
              <button
                onClick={() => setViewMode('artists')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-[12px] font-medium transition-all ${
                  viewMode === 'artists'
                    ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Users size={13} />
                <span>按歌手分类 ({artistGroups.length})</span>
              </button>
            </div>
          </div>

          {/* 歌手快捷筛选条（当存在多位歌手时展示） */}
          {viewMode === 'songs' && artistGroups.length > 1 && (
            <div className="flex items-center gap-1.5 flex-wrap px-1">
              <button
                onClick={() => setSelectedArtist('all')}
                className={`px-3 py-1 rounded-full text-[12px] font-medium transition-colors ${
                  selectedArtist === 'all'
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                全部歌手
              </button>
              {artistGroups.slice(0, 14).map((g) => {
                const active = selectedArtist.toLowerCase() === g.name.toLowerCase();
                return (
                  <button
                    key={g.name}
                    onClick={() => setSelectedArtist(active ? 'all' : g.name)}
                    className={`px-3 py-1 rounded-full text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-white'
                        : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {g.name} <span className="opacity-70">({g.tracks.length})</span>
                  </button>
                );
              })}
            </div>
          )}

          {viewMode === 'songs' ? (
            <div className="space-y-1">
              {visibleTracks.map((track, idx) => (
                <TrackRow key={track.id} track={track} index={idx} list={visibleTracks} />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {artistGroups.map((group) => (
                <div
                  key={group.name}
                  className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] overflow-hidden"
                >
                  <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60">
                    <div className="flex items-center gap-3 min-w-0">
                      <CoverArt
                        src={group.cover}
                        alt={group.name}
                        className="w-10 h-10 rounded-full shrink-0 shadow-sm"
                      />
                      <div className="min-w-0">
                        <div className="text-[14.5px] font-bold text-[var(--text-primary)] truncate">
                          {group.name}
                        </div>
                        <div className="text-[11.5px] text-[var(--text-secondary)]">
                          {group.tracks.length} 首相关曲目
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => group.tracks[0] && playTrack(group.tracks[0], group.tracks)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12px] font-semibold transition-all active:scale-95"
                      >
                        <Play size={12} className="fill-current" />
                        <span>播放</span>
                      </button>
                      <button
                        onClick={() => {
                          onQueryChange(group.name);
                          setViewMode('songs');
                          setSelectedArtist('all');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-card-hover)] hover:bg-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                      >
                        搜 TA 全部
                      </button>
                    </div>
                  </div>

                  <div className="p-2 space-y-0.5">
                    {group.tracks.map((track, idx) => (
                      <TrackRow key={track.id} track={track} index={idx} list={group.tracks} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 无限滚动哨兵：滑到底部前 320px 自动加载下一页 */}
          <div ref={sentinelRef} className="py-5 flex justify-center">
            {loadingMore ? (
              <div className="flex items-center gap-2 text-[12.5px] text-[var(--text-secondary)]">
                <Loader2 size={15} className="animate-spin text-[var(--accent)]" />
                <span>正在加载更多歌曲...</span>
              </div>
            ) : hasMore ? (
              <button
                onClick={() => runSearch(query, selectedSource, page + 1, true)}
                className="text-[12px] text-[var(--text-tertiary)] hover:text-[var(--accent)] transition-colors"
              >
                继续下滑自动加载更多
              </button>
            ) : (
              <span className="text-[12px] text-[var(--text-tertiary)]">
                已加载全部 {tracks.length} 首结果
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
