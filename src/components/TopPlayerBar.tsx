import React from 'react';
import {
  ExternalLink,
  Heart,
  ListMusic,
  Loader2,
  Maximize2,
  MessageSquareQuote,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { usePlayer } from '../store/PlayerContext';
import { CoverArt } from './CoverArt';
import { formatTime } from '../utils/lrcParser';

export const TopPlayerBar: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    isLoadingStream,
    currentTime,
    duration,
    volume,
    muted,
    shuffle,
    repeat,
    activeQuality,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    lyricsOpen,
    setLyricsOpen,
    queueOpen,
    setQueueOpen,
    isLiked,
    toggleLike,
  } = usePlayer();

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const liked = currentTrack ? isLiked(currentTrack.id) : false;

  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(ratio * duration);
  };

  return (
    <header className="hidden md:flex h-[60px] shrink-0 px-4 items-center justify-between gap-4 bg-[var(--bg-topbar)] apple-glass border-b border-[var(--border-hairline)] select-none z-20">
      {/* 左侧：播放控制 */}
      <div className="flex items-center gap-1.5 w-[210px] shrink-0">
        <button
          onClick={toggleShuffle}
          title="随机播放"
          className={`p-1.5 rounded-lg transition-colors ${
            shuffle
              ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Shuffle size={15} />
        </button>

        <button
          onClick={prevTrack}
          disabled={!currentTrack}
          title="上一首"
          className="p-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)] disabled:opacity-35 transition-all active:scale-90"
        >
          <SkipBack size={18} className="fill-current" />
        </button>

        <button
          onClick={togglePlay}
          disabled={!currentTrack}
          title="播放 / 暂停 (Space)"
          className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)] disabled:opacity-35 transition-all active:scale-90"
        >
          {isLoadingStream ? (
            <Loader2 size={18} className="animate-spin text-[var(--accent)]" />
          ) : isPlaying ? (
            <Pause size={20} className="fill-current" />
          ) : (
            <Play size={20} className="fill-current ml-0.5" />
          )}
        </button>

        <button
          onClick={nextTrack}
          disabled={!currentTrack}
          title="下一首"
          className="p-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)] disabled:opacity-35 transition-all active:scale-90"
        >
          <SkipForward size={18} className="fill-current" />
        </button>

        <button
          onClick={cycleRepeat}
          title={
            repeat === 'all' ? '列表循环' : repeat === 'one' ? '单曲循环' : '顺序播放'
          }
          className={`p-1.5 rounded-lg transition-colors ${
            repeat !== 'off'
              ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          {repeat === 'one' ? <Repeat1 size={15} /> : <Repeat size={15} />}
        </button>
      </div>

      {/* 中间：经典 macOS Apple Music 居中胶囊播放显示器 */}
      <div className="flex-1 max-w-[540px] h-[44px] rounded-xl bg-[var(--bg-capsule)] border border-[var(--border-hairline)] overflow-hidden flex items-center shadow-inner relative">
        {currentTrack ? (
          <>
            {/* 封面（点击展开全屏沉浸歌词） */}
            <button
              onClick={() => setLyricsOpen(true)}
              title="打开全屏动态歌词 (L)"
              className="group relative h-[44px] w-[44px] shrink-0 overflow-hidden"
            >
              <CoverArt
                src={currentTrack.cover}
                alt={currentTrack.title}
                className="w-full h-full rounded-none"
              />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                <Maximize2 size={14} className="text-white" />
              </div>
            </button>

            {/* 歌曲信息 + 底部细进度条 */}
            <div className="flex-1 min-w-0 h-full flex flex-col justify-between px-3 pt-1 pb-0.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1 text-center">
                  <div className="text-[12.5px] font-semibold text-[var(--text-primary)] truncate leading-tight">
                    {currentTrack.title}
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] truncate leading-tight flex items-center justify-center gap-1.5">
                    <span className="truncate">{currentTrack.artist}</span>
                    {currentTrack.sourceUrl && (
                      <a
                        href={currentTrack.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`在 ${currentTrack.sourceName} 查看原曲与艺人`}
                        className="shrink-0 inline-flex items-center gap-0.5 text-[10px] text-[var(--accent)] hover:underline"
                      >
                        <span>{currentTrack.sourceName}</span>
                        <ExternalLink size={10} />
                      </a>
                    )}
                    {activeQuality && (
                      <span className="shrink-0 text-[9.5px] px-1 rounded bg-[var(--bg-card-hover)] border border-[var(--border-hairline)] text-[var(--text-tertiary)]">
                        {activeQuality}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => toggleLike(currentTrack)}
                  title="收藏"
                  className={`shrink-0 p-1 rounded hover:bg-[var(--bg-card-hover)] transition-colors ${
                    liked ? 'text-[var(--accent)]' : 'text-[var(--text-tertiary)]'
                  }`}
                >
                  <Heart size={13} className={liked ? 'fill-[var(--accent)]' : ''} />
                </button>
              </div>

              {/* 底部进度条与时间 */}
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-[var(--text-tertiary)] tabular-nums w-7">
                  {formatTime(currentTime)}
                </span>
                <div
                  onClick={handleSeekClick}
                  className="group flex-1 h-2 flex items-center cursor-pointer"
                >
                  <div className="w-full h-[3px] group-hover:h-[5px] rounded-full bg-black/10 dark:bg-white/15 overflow-hidden transition-all">
                    <div
                      className="h-full bg-[var(--accent)] rounded-full transition-[width] duration-150"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
                <span className="text-[10px] text-[var(--text-tertiary)] tabular-nums w-7 text-right">
                  {formatTime(duration)}
                </span>
              </div>
            </div>
          </>
        ) : (
          <div className="w-full flex items-center justify-center gap-2 text-[12.5px] text-[var(--text-tertiary)]">
            <span className="w-2 h-2 rounded-full bg-[var(--accent)]/60" />
            <span>Aura Music · 选择一首歌曲开始聆听</span>
          </div>
        )}
      </div>

      {/* 右侧：音量 + 歌词 + 待播队列 */}
      <div className="flex items-center justify-end gap-2.5 w-[210px] shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            onClick={toggleMute}
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            title={muted ? '取消静音' : '静音'}
          >
            {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="w-20 h-1 accent-[var(--accent)] cursor-pointer"
          />
        </div>

        <button
          onClick={() => setLyricsOpen(!lyricsOpen)}
          disabled={!currentTrack}
          title="全屏动态歌词 (L)"
          className={`p-1.5 rounded-lg transition-colors disabled:opacity-35 ${
            lyricsOpen
              ? 'bg-[var(--accent)] text-white'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'
          }`}
        >
          <MessageSquareQuote size={16} />
        </button>

        <button
          onClick={() => setQueueOpen(!queueOpen)}
          title="待播列表"
          className={`p-1.5 rounded-lg transition-colors ${
            queueOpen
              ? 'bg-[var(--accent)] text-white'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'
          }`}
        >
          <ListMusic size={16} />
        </button>
      </div>
    </header>
  );
};
