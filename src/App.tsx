import React, { useState } from 'react';
import { NavTab } from './types/music';
import { usePlayer } from './store/PlayerContext';
import { Sidebar } from './components/Sidebar';
import { TopPlayerBar } from './components/TopPlayerBar';
import { MobileBottomBar, MobileTopBar } from './components/MobileChrome';
import { DiscoverView } from './components/DiscoverView';
import { SearchView } from './components/SearchView';
import { LibraryView } from './components/LibraryView';
import { SourcesView } from './components/SourcesView';
import { LyricsOverlay } from './components/LyricsOverlay';
import { QueueDrawer } from './components/QueueDrawer';

export default function App() {
  const { playlists, toast } = usePlayer();
  const [activeTab, setActiveTab] = useState<NavTab>('discover');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const handleJumpSearch = (keyword: string) => {
    setSearchQuery(keyword);
    setActiveTab('search');
    setMobileMenuOpen(false);
  };

  const getMobileTitle = () => {
    if (activeTab === 'discover') return 'Aura Music';
    if (activeTab === 'search') return '聚合搜索';
    if (activeTab === 'favorites') return '我喜欢的音乐';
    if (activeTab === 'recent') return '最近播放';
    if (activeTab === 'local') return '本地音乐';
    if (activeTab === 'sources') return '音源与接口';
    if (activeTab.startsWith('playlist:')) {
      const id = activeTab.slice('playlist:'.length);
      return playlists.find((p) => p.id === id)?.name || '歌单';
    }
    return 'Aura Music';
  };

  const renderMainContent = () => {
    if (activeTab === 'discover') {
      return <DiscoverView onJumpSearch={handleJumpSearch} />;
    }
    if (activeTab === 'search') {
      return <SearchView query={searchQuery} onQueryChange={setSearchQuery} />;
    }
    if (activeTab === 'favorites' || activeTab === 'recent' || activeTab === 'local') {
      return <LibraryView mode={activeTab} />;
    }
    if (activeTab === 'sources') {
      return <SourcesView />;
    }
    if (activeTab.startsWith('playlist:')) {
      const id = activeTab.slice('playlist:'.length);
      const pl = playlists.find((p) => p.id === id);
      return (
        <LibraryView
          mode="playlist"
          playlist={pl}
          onPlaylistDeleted={() => setActiveTab('discover')}
        />
      );
    }
    return <DiscoverView onJumpSearch={handleJumpSearch} />;
  };

  return (
    <div className="h-[100dvh] w-screen flex overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* 左侧 macOS 毛玻璃侧边栏（手机端为滑出抽屉） */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        quickQuery={searchQuery}
        onQuickSearch={(q) => {
          setSearchQuery(q);
          if (q.trim() && activeTab !== 'search') setActiveTab('search');
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* 右侧主区域 */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <TopPlayerBar />
        <MobileTopBar
          title={getMobileTitle()}
          onOpenMenu={() => setMobileMenuOpen(true)}
          onOpenSearch={() => handleSelectTab('search')}
        />

        <div className="flex-1 min-h-0 flex overflow-hidden">
          <main className="flex-1 min-w-0 overflow-y-auto pb-36 md:pb-0">
            {renderMainContent()}
          </main>
          <QueueDrawer />
        </div>
      </div>

      {/* 手机端悬浮迷你播放器 + 底部导航栏 */}
      <MobileBottomBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenMenu={() => setMobileMenuOpen(true)}
      />

      {/* Apple Music 沉浸式动态流体光晕歌词页 */}
      <LyricsOverlay />

      {/* Apple 风格轻提示 Toast */}
      {toast && (
        <div className="fixed bottom-36 md:bottom-6 left-1/2 -translate-x-1/2 z-[60] max-w-[88vw] px-4 py-2 rounded-full bg-black/80 dark:bg-white/90 text-white dark:text-black text-[13px] font-medium shadow-xl backdrop-blur-md pointer-events-none text-center">
          {toast}
        </div>
      )}
    </div>
  );
}
