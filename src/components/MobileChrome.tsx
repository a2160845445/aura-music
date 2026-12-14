import React from 'react';
import {
  Compass,
  Heart,
  ListMusic,
  Loader2,
  Menu,
  Pause,
  Play,
  Plug,
  Search,
  SkipForward,
} from 'lucide-react';
import { NavTab } from '../types/music';
import { usePlayer } from '../store/PlayerContext';
import { CoverArt } from './CoverArt';

interface MobileTopBarProps {
  title: string;
  onOpenMenu: () => void;
  onOpenSearch: () => void;
}

export const MobileTopBar: React.FC<MobileTopBarProps> = ({
  title,
  onOpenMenu,
  onOpenSearch,
}) => {
  const { queueOpen, setQueueOpen, queue } = usePlayer();

  return (
    <header className="md:hidden shrink-0 pt-safe bg-[var(--bg-topbar)] apple-glass border-b border-[var(--border-hairline)] select-none z-20">
      <div className="h-12 px-3 flex items-center justify-between gap-2">
        <button
          onClick={onOpenMenu}
          aria-label="打开菜单与歌单"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--text-primary)] active:bg-[var(--bg-card-hover)] transition-colors"
        >
          <Menu size={20} />
        </button>

        <div className="flex-1 min-w-0 text-center">
          <span className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)] truncate block">
            {title}
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            onClick={onOpenSearch}
            aria-label="搜索"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--text-primary)] active:bg-[var(--bg-card-hover)] transition-colors"
          >
            <Search size={18} />
          </button>
          <button
            onClick={() => setQueueOpen(!queueOpen)}
            aria-label="待播列表"
            className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
              queueOpen
                ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                : 'text-[var(--text-primary)] active:bg-[var(--bg-card-hover)]'
            }`}
          >
            <ListMusic size={18} />
            {queue.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};

interface MobileBottomBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenMenu: () => void;
}

export const MobileBottomBar: React.FC<MobileBottomBarProps> = ({
  activeTab,
  onSelectTab,
  onOpenMenu,
}) => {
  const {
    currentTrack,
    isPlaying,
    isLoadingStream,
    currentTime,
    duration,
    togglePlay,
    nextTrack,
    setLyricsOpen,
  } = usePlayer();

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const isPlaylistTab = activeTab.startsWith('playlist:') || activeTab === 'recent' || activeTab === 'local';

  const tabs: {
    key: string;
    label: string;
    icon: React.ReactNode;
    active: boolean;
    onClick: () => void;
  }[] = [
    {
      key: 'discover',
      label: '收听',
      icon: <Compass size={20} />,
      active: activeTab === 'discover',
      onClick: () => onSelectTab('discover'),
    },
    {
      key: 'search',
      label: '搜索',
      icon: <Search size={20} />,
      active: activeTab === 'search',
      onClick: () => onSelectTab('search'),
    },
    {
      key: 'favorites',
      label: '喜欢',
      icon: <Heart size={20} />,
      active: activeTab === 'favorites',
      onClick: () => onSelectTab('favorites'),
    },
    {
      key: 'playlists',
      label: '歌单',
      icon: <ListMusic size={20} />,
      active: isPlaylistTab,
      onClick: onOpenMenu,
    },
    {
      key: 'sources',
      label: '音源',
      icon: <Plug size={20} />,
      active: activeTab === 'sources',
      onClick: () => onSelectTab('sources'),
    },
  ];

  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-30 pointer-events-none select-none">
      {/* iOS Apple Music 风格悬浮迷你播放器 */}
      {currentTrack && (
        <div className="px-3 pb-2 pointer-events-auto">
          <div
            onClick={() => setLyricsOpen(true)}
            className="relative rounded-2xl bg-[var(--bg-topbar)] apple-glass border border-[var(--border-strong)] shadow-[0_8px_28px_rgba(0,0,0,0.18)] overflow-hidden active:scale-[0.99] transition-transform"
          >
            <div className="flex items-center gap-3 px-2.5 py-2">
              <CoverArt
                src={currentTrack.cover}
                alt={currentTrack.title}
                playing={isPlaying}
                className="w-10 h-10 rounded-xl shadow-sm shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate leading-tight">
                  {currentTrack.title}
                </div>
                <div className="text-[11.5px] text-[var(--text-secondary)] truncate mt-0.5">
                  {currentTrack.artist}
                </div>
              </div>

              <div
                className="flex items-center gap-0.5 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  onClick={togglePlay}
                  aria-label={isPlaying ? '暂停' : '播放'}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-primary)] active:bg-[var(--bg-card-hover)] transition-colors"
                >
                  {isLoadingStream ? (
                    <Loader2 size={18} className="animate-spin text-[var(--accent)]" />
                  ) : isPlaying ? (
                    <Pause size={19} className="fill-current" />
                  ) : (
                    <Play size={19} className="fill-current ml-0.5" />
                  )}
                </button>
                <button
                  onClick={nextTrack}
                  aria-label="下一首"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-primary)] active:bg-[var(--bg-card-hover)] transition-colors"
                >
                  <SkipForward size={18} className="fill-current" />
                </button>
              </div>
            </div>

            {/* 底部细进度条 */}
            <div className="h-[2.5px] w-full bg-black/10 dark:bg-white/10">
              <div
                className="h-full bg-[var(--accent)] transition-[width] duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* 底部 Tab 导航栏 */}
      <nav className="pointer-events-auto bg-[var(--bg-topbar)] apple-glass border-t border-[var(--border-hairline)] pb-safe">
        <div className="grid grid-cols-5 h-[52px]">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={tab.onClick}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
                tab.active ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {tab.icon}
              <span className="text-[10px] font-medium leading-none">{tab.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
};
