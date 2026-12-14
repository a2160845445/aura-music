import React, { useState } from 'react';
import {
  Clock,
  Compass,
  FolderOpen,
  Heart,
  ListMusic,
  Monitor,
  Moon,
  Plug,
  Plus,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { NavTab, ThemeMode } from '../types/music';
import { usePlayer } from '../store/PlayerContext';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  quickQuery: string;
  onQuickSearch: (q: string) => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  quickQuery,
  onQuickSearch,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const {
    playlists,
    createPlaylist,
    sources,
    theme,
    setTheme,
    favorites,
    localTracks,
  } = usePlayer();
  const [creating, setCreating] = useState(false);
  const [newPlName, setNewPlName] = useState('');

  const enabledSourceCount = sources.filter((s) => s.enabled).length;

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    await createPlaylist(newPlName.trim());
    setNewPlName('');
    setCreating(false);
  };

  const navItemClass = (active: boolean) =>
    `w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium transition-all ${
      active
        ? 'bg-[var(--accent)] text-white shadow-sm'
        : 'text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'
    }`;

  const themeOptions: { mode: ThemeMode; icon: React.ReactNode; label: string }[] = [
    { mode: 'light', icon: <Sun size={13} />, label: '浅色' },
    { mode: 'system', icon: <Monitor size={13} />, label: '自动' },
    { mode: 'dark', icon: <Moon size={13} />, label: '深色' },
  ];

  return (
    <>
      {/* 手机端抽屉遮罩层 */}
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-xs md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[80vw] max-w-[300px] pt-safe pb-safe transition-transform duration-300 ease-out md:static md:z-auto md:w-[244px] md:max-w-none md:translate-x-0 md:pt-0 md:pb-0 shrink-0 h-full flex flex-col bg-[var(--bg-sidebar)] apple-glass border-r border-[var(--border-hairline)] select-none ${
          mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        {/* 顶部 macOS 红黄绿窗口指示灯（桌面） / 品牌与关闭按钮（手机） */}
        <div className="px-4 pt-4 pb-3 flex items-center justify-between">
          <div className="hidden md:flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-[#FF5F57] border border-black/10" />
            <span className="w-3 h-3 rounded-full bg-[#FEBC2E] border border-black/10" />
            <span className="w-3 h-3 rounded-full bg-[#28C840] border border-black/10" />
          </div>
          <span className="text-[14px] md:text-[12px] font-bold md:font-semibold tracking-tight text-[var(--text-primary)] md:text-[var(--text-secondary)]">
            Aura Music
          </span>
          <button
            onClick={onCloseMobile}
            aria-label="关闭侧边栏"
            className="md:hidden p-1.5 rounded-lg text-[var(--text-secondary)] active:bg-[var(--bg-card-hover)]"
          >
            <X size={18} />
          </button>
        </div>

      {/* Apple 风格搜索框 */}
      <div className="px-3 pb-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSelectTab('search');
            onQuickSearch(quickQuery);
          }}
          className="relative"
        >
          <Search
            size={14}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] pointer-events-none"
          />
          <input
            type="text"
            value={quickQuery}
            onChange={(e) => onQuickSearch(e.target.value)}
            onFocus={() => {
              if (activeTab !== 'search' && quickQuery.trim()) onSelectTab('search');
            }}
            placeholder="搜索歌曲、歌手、音源..."
            className="w-full pl-8 pr-3 py-1.5 text-[13px] rounded-lg bg-[var(--bg-card-hover)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] transition-colors"
          />
        </form>
      </div>

      {/* 主导航滚动区 */}
      <div className="flex-1 overflow-y-auto px-3 space-y-5 pb-4">
        {/* 探索 */}
        <div className="space-y-0.5">
          <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
            探索
          </div>
          <button
            onClick={() => onSelectTab('discover')}
            className={navItemClass(activeTab === 'discover')}
          >
            <Compass
              size={16}
              className={activeTab === 'discover' ? 'text-white' : 'text-[var(--accent)]'}
            />
            <span>立即收听</span>
          </button>
          <button
            onClick={() => onSelectTab('search')}
            className={navItemClass(activeTab === 'search')}
          >
            <Search
              size={16}
              className={activeTab === 'search' ? 'text-white' : 'text-[var(--accent)]'}
            />
            <span>聚合搜索</span>
          </button>
        </div>

        {/* 资料库 */}
        <div className="space-y-0.5">
          <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
            资料库
          </div>
          <button
            onClick={() => onSelectTab('favorites')}
            className={navItemClass(activeTab === 'favorites')}
          >
            <Heart
              size={16}
              className={activeTab === 'favorites' ? 'text-white' : 'text-[var(--accent)]'}
            />
            <span className="flex-1 text-left">我喜欢的音乐</span>
            {favorites.length > 0 && (
              <span
                className={`text-[11px] tabular-nums ${
                  activeTab === 'favorites' ? 'text-white/80' : 'text-[var(--text-tertiary)]'
                }`}
              >
                {favorites.length}
              </span>
            )}
          </button>
          <button
            onClick={() => onSelectTab('recent')}
            className={navItemClass(activeTab === 'recent')}
          >
            <Clock
              size={16}
              className={activeTab === 'recent' ? 'text-white' : 'text-[var(--accent)]'}
            />
            <span>最近播放</span>
          </button>
          <button
            onClick={() => onSelectTab('local')}
            className={navItemClass(activeTab === 'local')}
          >
            <FolderOpen
              size={16}
              className={activeTab === 'local' ? 'text-white' : 'text-[var(--accent)]'}
            />
            <span className="flex-1 text-left">本地音乐</span>
            {localTracks.length > 0 && (
              <span
                className={`text-[11px] tabular-nums ${
                  activeTab === 'local' ? 'text-white/80' : 'text-[var(--text-tertiary)]'
                }`}
              >
                {localTracks.length}
              </span>
            )}
          </button>
        </div>

        {/* 歌单 */}
        <div className="space-y-0.5">
          <div className="px-2.5 pb-1 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              我的歌单
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCreating((v) => !v)}
                title="新建歌单"
                className="p-0.5 rounded hover:bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>

          {creating && (
            <form onSubmit={handleCreatePlaylist} className="px-1 pb-1.5">
              <input
                autoFocus
                value={newPlName}
                onChange={(e) => setNewPlName(e.target.value)}
                onBlur={() => {
                  if (!newPlName.trim()) setCreating(false);
                }}
                placeholder="输入歌单名并回车..."
                className="w-full px-2.5 py-1.5 text-[12.5px] rounded-lg bg-[var(--bg-card)] border border-[var(--accent)] focus:outline-none text-[var(--text-primary)]"
              />
            </form>
          )}

          {playlists.map((pl) => {
            const tabKey: NavTab = `playlist:${pl.id}`;
            const active = activeTab === tabKey;
            return (
              <button
                key={pl.id}
                onClick={() => onSelectTab(tabKey)}
                className={navItemClass(active)}
              >
                <ListMusic
                  size={15}
                  className={active ? 'text-white' : 'text-[var(--text-secondary)]'}
                />
                <span className="flex-1 text-left truncate">{pl.name}</span>
                <span
                  className={`text-[11px] tabular-nums ${
                    active ? 'text-white/80' : 'text-[var(--text-tertiary)]'
                  }`}
                >
                  {pl.trackCount ?? pl.tracks.length}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 底部：音源插件入口 + 亮暗主题切换 */}
      <div className="p-3 border-t border-[var(--border-hairline)] space-y-2.5">
        <button
          onClick={() => onSelectTab('sources')}
          className={navItemClass(activeTab === 'sources')}
        >
          <Plug
            size={16}
            className={activeTab === 'sources' ? 'text-white' : 'text-[var(--accent)]'}
          />
          <span className="flex-1 text-left">音源与接口</span>
          <span
            className={`text-[11px] px-1.5 py-0.5 rounded-full font-semibold ${
              activeTab === 'sources'
                ? 'bg-white/20 text-white'
                : 'bg-[var(--accent-soft)] text-[var(--accent)]'
            }`}
          >
            {enabledSourceCount} 启用
          </span>
        </button>

        {/* Apple 分段式主题切换器 */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--bg-card-hover)] border border-[var(--border-hairline)]">
          {themeOptions.map((opt) => {
            const active = theme === opt.mode;
            return (
              <button
                key={opt.mode}
                onClick={() => setTheme(opt.mode)}
                className={`flex items-center justify-center gap-1 py-1 rounded-md text-[11.5px] font-medium transition-all ${
                  active
                    ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
    </>
  );
};
