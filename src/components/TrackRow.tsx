import React, { useState } from 'react';
import { Heart, ListPlus, Play, Pause, Plus, Trash2 } from 'lucide-react';
import { Track } from '../types/music';
import { usePlayer } from '../store/PlayerContext';
import { CoverArt } from './CoverArt';
import { formatTime } from '../utils/lrcParser';

interface TrackRowProps {
  track: Track;
  index: number;
  list: Track[];
  onRemoveFromPlaylist?: () => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  index,
  list,
  onRemoveFromPlaylist,
}) => {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlay,
    isLiked,
    toggleLike,
    addToQueue,
    playlists,
    addTrackToPlaylist,
  } = usePlayer();

  const [menuOpen, setMenuOpen] = useState(false);

  const isCurrent = currentTrack?.id === track.id;
  const liked = isLiked(track.id);

  const handlePlay = () => {
    if (isCurrent) {
      togglePlay();
    } else {
      playTrack(track, list);
    }
  };

  return (
    <div
      onDoubleClick={handlePlay}
      className={`group relative flex items-center gap-2.5 sm:gap-3.5 px-2 sm:px-3 py-2 rounded-xl transition-colors cursor-default ${
        isCurrent
          ? 'bg-[var(--accent-soft)]'
          : 'hover:bg-[var(--bg-card-hover)] active:bg-[var(--bg-card-hover)]'
      }`}
    >
      {/* 序号 / 播放按钮（手机端隐藏序号节省空间，直接点封面或歌名播） */}
      <div className="hidden sm:flex w-7 items-center justify-center shrink-0">
        <button
          onClick={handlePlay}
          className="w-7 h-7 rounded-full flex items-center justify-center transition-transform active:scale-90"
          title={isCurrent && isPlaying ? '暂停' : '播放'}
        >
          {isCurrent ? (
            isPlaying ? (
              <Pause size={14} className="text-[var(--accent)] fill-[var(--accent)]" />
            ) : (
              <Play size={14} className="text-[var(--accent)] fill-[var(--accent)] ml-0.5" />
            )
          ) : (
            <>
              <span className="text-xs font-medium text-[var(--text-tertiary)] group-hover:hidden tabular-nums">
                {index + 1}
              </span>
              <Play
                size={14}
                className="hidden group-hover:block text-[var(--text-primary)] fill-[var(--text-primary)] ml-0.5"
              />
            </>
          )}
        </button>
      </div>

      {/* 封面 */}
      <div onClick={handlePlay} className="cursor-pointer">
        <CoverArt
          src={track.cover}
          alt={track.title}
          playing={isCurrent && isPlaying}
          className="w-10 h-10 rounded-lg shadow-sm"
        />
      </div>

      {/* 歌名 + 歌手 */}
      <div onClick={handlePlay} className="min-w-0 flex-1 cursor-pointer">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <span
            className={`text-[14px] font-medium truncate ${
              isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
            }`}
          >
            {track.title}
          </span>
          <span className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-[var(--bg-card-hover)] text-[var(--text-secondary)] border border-[var(--border-hairline)]">
            {track.sourceName}
          </span>
        </div>
        <div className="text-[12px] text-[var(--text-secondary)] truncate mt-0.5">
          {track.artist}
        </div>
      </div>

      {/* 专辑名（大屏显示） */}
      <div className="hidden md:block w-44 text-[12.5px] text-[var(--text-secondary)] truncate">
        {track.album}
      </div>

      {/* 操作区 */}
      <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
        <button
          onClick={() => toggleLike(track)}
          title={liked ? '取消收藏' : '收藏'}
          className={`p-1.5 rounded-lg hover:bg-[var(--bg-card-hover)] transition-colors ${
            liked ? 'text-[var(--accent)] opacity-100' : 'text-[var(--text-secondary)]'
          }`}
        >
          <Heart size={15} className={liked ? 'fill-[var(--accent)]' : ''} />
        </button>

        <button
          onClick={() => addToQueue(track)}
          title="添加到待播列表"
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)] transition-colors"
        >
          <ListPlus size={15} />
        </button>

        {playlists.length > 0 && (
          <div className="relative">
            <button
              onClick={() => setMenuOpen((v) => !v)}
              title="添加到歌单"
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)] transition-colors"
            >
              <Plus size={15} />
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 top-8 z-30 w-44 rounded-xl py-1.5 bg-[var(--bg-card)] border border-[var(--border-strong)] shadow-xl">
                  <div className="px-3 py-1 text-[11px] font-medium text-[var(--text-tertiary)]">
                    添加到歌单
                  </div>
                  {playlists.map((pl) => (
                    <button
                      key={pl.id}
                      onClick={() => {
                        addTrackToPlaylist(pl.id, track);
                        setMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-1.5 text-[13px] text-[var(--text-primary)] hover:bg-[var(--accent)] hover:text-white transition-colors truncate"
                    >
                      {pl.name}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {onRemoveFromPlaylist && (
          <button
            onClick={onRemoveFromPlaylist}
            title="从歌单移除"
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-red-500 hover:bg-[var(--bg-card-hover)] transition-colors"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>

      {/* 时长 */}
      <div className="w-11 text-right text-[12px] text-[var(--text-tertiary)] tabular-nums shrink-0">
        {track.duration > 0 ? formatTime(track.duration) : '--:--'}
      </div>
    </div>
  );
};
