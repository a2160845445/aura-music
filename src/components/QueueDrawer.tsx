import React from 'react';
import { Trash2, X } from 'lucide-react';
import { usePlayer } from '../store/PlayerContext';
import { CoverArt } from './CoverArt';

export const QueueDrawer: React.FC = () => {
  const {
    queueOpen,
    setQueueOpen,
    queue,
    currentTrack,
    isPlaying,
    playTrack,
    removeFromQueue,
    clearQueue,
  } = usePlayer();

  if (!queueOpen) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-end bg-black/45 backdrop-blur-xs md:static md:inset-auto md:z-20 md:block md:bg-transparent md:backdrop-blur-none">
      <div
        onClick={() => setQueueOpen(false)}
        className="absolute inset-0 md:hidden"
      />
      <aside className="relative w-full h-[74dvh] rounded-t-3xl md:rounded-none md:w-[320px] md:h-full shrink-0 flex flex-col bg-[var(--bg-sidebar)] apple-glass border-t md:border-t-0 md:border-l border-[var(--border-hairline)] select-none pb-safe md:pb-0 shadow-2xl md:shadow-none">
        <div className="md:hidden flex justify-center pt-2 pb-0.5">
          <span className="w-9 h-1 rounded-full bg-[var(--border-strong)]" />
        </div>
      <div className="px-4 py-3.5 flex items-center justify-between border-b border-[var(--border-hairline)]">
        <div>
          <h3 className="text-[15px] font-bold">待播列表</h3>
          <p className="text-[11.5px] text-[var(--text-tertiary)]">共 {queue.length} 首</p>
        </div>
        <div className="flex items-center gap-1">
          {queue.length > 1 && (
            <button
              onClick={clearQueue}
              className="px-2 py-1 rounded-md text-[12px] text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors"
            >
              清空
            </button>
          )}
          <button
            onClick={() => setQueueOpen(false)}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {queue.length === 0 ? (
          <div className="py-16 text-center text-[13px] text-[var(--text-tertiary)]">
            待播列表为空
          </div>
        ) : (
          queue.map((track) => {
            const active = currentTrack?.id === track.id;
            return (
              <div
                key={track.id}
                onClick={() => playTrack(track)}
                className={`group flex items-center gap-2.5 p-2 rounded-xl cursor-pointer transition-colors ${
                  active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-card-hover)]'
                }`}
              >
                <CoverArt
                  src={track.cover}
                  alt={track.title}
                  playing={active && isPlaying}
                  className="w-10 h-10 rounded-lg"
                />
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-[13px] font-medium truncate ${
                      active ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {track.title}
                  </div>
                  <div className="text-[11.5px] text-[var(--text-secondary)] truncate">
                    {track.artist}
                  </div>
                </div>
                {!active && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFromQueue(track.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-[var(--text-tertiary)] hover:text-red-500 transition-opacity"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
    </div>
  );
};
