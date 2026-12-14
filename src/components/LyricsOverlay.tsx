import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ExternalLink,
  Heart,
  ListMusic,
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

export const LyricsOverlay: React.FC = () => {
  const {
    lyricsOpen,
    setLyricsOpen,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    lyrics,
    palette,
    activeQuality,
    volume,
    muted,
    shuffle,
    repeat,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    isLiked,
    toggleLike,
    setQueueOpen,
  } = usePlayer();

  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const [mobileShowLyrics, setMobileShowLyrics] = useState(false);

  const activeIndex = useMemo(() => {
    if (lyrics.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < lyrics.length; i++) {
      if (currentTime + 0.15 >= lyrics[i].time) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics, currentTime]);

  useEffect(() => {
    if (lyricsOpen && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeIndex, lyricsOpen]);

  if (!lyricsOpen || !currentTrack) return null;

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const liked = isLiked(currentTrack.id);

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(ratio * duration);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#0E0E12] text-white select-none animate-in fade-in duration-300">
      {/* Apple Music 动态封面提取主色流体光晕背景 */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className="aura-blob-a absolute -top-1/4 -left-1/4 w-[75vw] h-[75vw] rounded-full blur-[120px] opacity-60 transition-colors duration-1000"
          style={{ background: palette[0] }}
        />
        <div
          className="aura-blob-b absolute top-1/4 -right-1/4 w-[70vw] h-[70vw] rounded-full blur-[130px] opacity-55 transition-colors duration-1000"
          style={{ background: palette[1] }}
        />
        <div
          className="aura-blob-c absolute -bottom-1/3 left-1/4 w-[65vw] h-[65vw] rounded-full blur-[125px] opacity-50 transition-colors duration-1000"
          style={{ background: palette[2] }}
        />
        <div className="absolute inset-0 bg-black/32 backdrop-blur-[40px]" />
      </div>

      {/* 顶部关闭按钮 */}
      <div className="relative z-10 flex items-center justify-between px-4 sm:px-8 pt-4 sm:pt-6 pt-safe">
        <div className="flex items-center gap-2 text-xs font-medium text-white/65 min-w-0">
          {currentTrack.sourceUrl ? (
            <a
              href={currentTrack.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={`在 ${currentTrack.sourceName} 查看原曲与艺人`}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-white/90 backdrop-blur-md truncate transition-colors"
            >
              <span className="truncate">{currentTrack.sourceName}</span>
              <ExternalLink size={11} className="shrink-0" />
            </a>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-white/12 backdrop-blur-md truncate">
              {currentTrack.sourceName}
            </span>
          )}
          {activeQuality && (
            <span className="px-2 py-0.5 rounded-full bg-white/12 backdrop-blur-md shrink-0">
              {activeQuality}
            </span>
          )}
        </div>
        <button
          onClick={() => setLyricsOpen(false)}
          title="收起全屏歌词 (Esc / L)"
          className="w-10 h-10 rounded-full bg-white/12 hover:bg-white/22 backdrop-blur-md flex items-center justify-center transition-colors"
        >
          <ChevronDown size={22} />
        </button>
      </div>

      {/* 手机端歌词模式顶部迷你歌曲条 */}
      {mobileShowLyrics && (
        <div className="relative z-10 lg:hidden flex items-center gap-3 px-5 pt-3 pb-2">
          <CoverArt
            src={currentTrack.cover}
            alt={currentTrack.title}
            className="w-11 h-11 rounded-xl shadow-md shrink-0"
          />
          <div className="flex-1 min-w-0">
            <div className="text-[15px] font-bold truncate">{currentTrack.title}</div>
            <div className="text-[12.5px] text-white/65 truncate">{currentTrack.artist}</div>
          </div>
          <button
            onClick={togglePlay}
            className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0 active:scale-90 transition-transform"
          >
            {isPlaying ? (
              <Pause size={17} className="fill-current" />
            ) : (
              <Play size={17} className="fill-current ml-0.5" />
            )}
          </button>
        </div>
      )}

      {/* 主体：桌面端左右两栏 / 手机端封面与歌词一键切换 */}
      <div className="relative z-10 h-[calc(100%-130px)] lg:h-[calc(100%-80px)] max-w-6xl mx-auto px-5 sm:px-8 pb-4 lg:pb-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
        {/* 左侧：大封面 + 控制面板 */}
        <div
          className={`lg:col-span-5 flex-col items-center lg:items-start justify-center space-y-5 sm:space-y-6 ${
            mobileShowLyrics ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div
            className={`w-[68vw] max-w-[280px] aspect-square sm:w-80 sm:max-w-none rounded-2xl overflow-hidden shadow-[0_28px_70px_rgba(0,0,0,0.55)] transition-transform duration-500 ${
              isPlaying ? 'scale-100' : 'scale-[0.93]'
            }`}
          >
            <CoverArt
              src={currentTrack.cover}
              alt={currentTrack.title}
              size="lg"
              className="w-full h-full rounded-2xl"
            />
          </div>

          {/* 歌名与喜欢 */}
          <div className="w-full max-w-[340px] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[22px] font-bold tracking-tight truncate">
                {currentTrack.title}
              </h2>
              <p className="text-[15px] text-white/70 truncate mt-0.5">
                {currentTrack.artist} · {currentTrack.album}
              </p>
            </div>
            <button
              onClick={() => toggleLike(currentTrack)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors shrink-0"
            >
              <Heart
                size={18}
                className={liked ? 'text-[#FA2D48] fill-[#FA2D48]' : 'text-white/80'}
              />
            </button>
          </div>

          {/* 进度条 */}
          <div className="w-full max-w-[340px] space-y-1.5">
            <div
              onClick={handleSeek}
              className="group h-3 flex items-center cursor-pointer"
            >
              <div className="w-full h-1.5 group-hover:h-2 rounded-full bg-white/20 overflow-hidden transition-all">
                <div
                  className="h-full bg-white rounded-full transition-[width] duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
            <div className="flex justify-between text-[11px] font-medium text-white/60 tabular-nums">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* 播放控制 */}
          <div className="w-full max-w-[340px] flex items-center justify-between">
            <button
              onClick={toggleShuffle}
              className={`p-2 rounded-full transition-colors ${
                shuffle ? 'text-white bg-white/20' : 'text-white/55 hover:text-white'
              }`}
            >
              <Shuffle size={17} />
            </button>
            <button
              onClick={prevTrack}
              className="p-2 text-white/90 hover:text-white active:scale-90 transition-transform"
            >
              <SkipBack size={26} className="fill-current" />
            </button>
            <button
              onClick={togglePlay}
              className="w-14 h-14 rounded-full bg-white text-black flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-transform"
            >
              {isPlaying ? (
                <Pause size={26} className="fill-current" />
              ) : (
                <Play size={26} className="fill-current ml-1" />
              )}
            </button>
            <button
              onClick={nextTrack}
              className="p-2 text-white/90 hover:text-white active:scale-90 transition-transform"
            >
              <SkipForward size={26} className="fill-current" />
            </button>
            <button
              onClick={cycleRepeat}
              className={`p-2 rounded-full transition-colors ${
                repeat !== 'off' ? 'text-white bg-white/20' : 'text-white/55 hover:text-white'
              }`}
            >
              {repeat === 'one' ? <Repeat1 size={17} /> : <Repeat size={17} />}
            </button>
          </div>

          {/* 音量条（仅桌面端显示，手机使用实体按键） */}
          <div className="hidden lg:flex w-full max-w-[340px] items-center gap-2.5 text-white/70">
            <button onClick={toggleMute} className="hover:text-white">
              {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="flex-1 h-1 accent-white cursor-pointer"
            />
          </div>
        </div>

        {/* 右侧：Apple Music 滚动大号歌词 */}
        <div
          className={`lg:col-span-7 h-full max-h-[70dvh] lg:max-h-[76vh] overflow-y-auto pr-2 lg:pr-4 py-[22vh] lg:py-[28vh] space-y-5 lg:space-y-6 [mask-image:linear-gradient(to_bottom,transparent_0%,black_16%,black_84%,transparent_100%)] ${
            mobileShowLyrics ? 'block' : 'hidden lg:block'
          }`}
        >
          {lyrics.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-2 text-white/60">
              <p className="text-[24px] font-bold text-white/80">纯音乐，请静心欣赏</p>
              <p className="text-[14px]">暂未匹配到同步歌词（本地音乐支持导入同名 .lrc 文件）</p>
            </div>
          ) : (
            lyrics.map((line, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={`${line.time}-${idx}`}
                  ref={active ? activeLineRef : null}
                  onClick={() => seekTo(line.time)}
                  className={`block w-full text-left transition-all duration-500 origin-left cursor-pointer group ${
                    active
                      ? 'text-white scale-[1.03] opacity-100 blur-0'
                      : 'text-white/45 hover:text-white/85 hover:blur-0 opacity-75 blur-[0.8px]'
                  }`}
                >
                  <div className="text-[22px] sm:text-[32px] font-bold leading-snug tracking-tight">
                    {line.text}
                  </div>
                  {line.translation && (
                    <div
                      className={`text-[14px] sm:text-[18px] font-medium mt-1 ${
                        active ? 'text-white/85' : 'text-white/45'
                      }`}
                    >
                      {line.translation}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* 手机端底部模式切换栏（歌词 / 待播列表） */}
      <div className="relative z-10 lg:hidden flex items-center justify-center gap-10 pb-4 pb-safe">
        <button
          onClick={() => setMobileShowLyrics((v) => !v)}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-medium transition-colors ${
            mobileShowLyrics
              ? 'bg-white text-black'
              : 'bg-white/12 text-white/80 active:bg-white/20'
          }`}
        >
          <MessageSquareQuote size={16} />
          <span>{mobileShowLyrics ? '返回封面' : '歌词'}</span>
        </button>
        <button
          onClick={() => {
            setLyricsOpen(false);
            setQueueOpen(true);
          }}
          className="flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-medium bg-white/12 text-white/80 active:bg-white/20 transition-colors"
        >
          <ListMusic size={16} />
          <span>待播列表</span>
        </button>
      </div>
    </div>
  );
};
