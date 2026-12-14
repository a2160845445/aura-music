import React, { useRef } from 'react';
import { FolderUp, Play, Trash2 } from 'lucide-react';
import { Track, UserPlaylist } from '../types/music';
import { usePlayer } from '../store/PlayerContext';
import { TrackRow } from './TrackRow';
import { CoverArt } from './CoverArt';

interface LibraryViewProps {
  mode: 'favorites' | 'recent' | 'local' | 'playlist';
  playlist?: UserPlaylist;
  onPlaylistDeleted?: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  mode,
  playlist,
  onPlaylistDeleted,
}) => {
  const {
    favorites,
    recent,
    localTracks,
    playTrack,
    importLocalFiles,
    deletePlaylist,
    removeTrackFromPlaylist,
  } = usePlayer();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const meta =
    mode === 'favorites'
      ? {
          title: '我喜欢的音乐',
          subtitle: '跨音源收藏的挚爱曲目，仅保存在本地浏览器',
          tracks: favorites,
        }
      : mode === 'recent'
        ? {
            title: '最近播放',
            subtitle: '按时间倒序记录最近听过的 60 首曲目',
            tracks: recent,
          }
        : mode === 'local'
          ? {
              title: '本地音乐',
              subtitle: '纯浏览器本地播放，文件不上传服务器；支持 MP3 / FLAC / WAV / M4A 与同名 .lrc 歌词',
              tracks: localTracks,
            }
          : {
              title: playlist?.name || '歌单',
              subtitle: playlist?.description || '自定义跨音源混合歌单',
              tracks: playlist?.tracks || [],
            };

  const tracks: Track[] = meta.tracks;

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length) {
      importLocalFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      onDragOver={mode === 'local' ? (e) => e.preventDefault() : undefined}
      onDrop={mode === 'local' ? handleDrop : undefined}
      className="px-4 sm:px-6 md:px-8 py-4 md:py-6 max-w-6xl mx-auto space-y-5 md:space-y-6"
    >
      {/* 头部横幅 */}
      <div className="flex flex-col sm:flex-row items-center sm:items-end text-center sm:text-left gap-4 sm:gap-6 pb-5 border-b border-[var(--border-hairline)]">
        <CoverArt
          src={tracks[0]?.cover || playlist?.cover}
          size="lg"
          className="w-32 h-32 sm:w-40 sm:h-40 rounded-2xl shadow-xl shrink-0"
        />

        <div className="flex-1 min-w-0 w-full space-y-2">
          <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--accent)]">
            {mode === 'playlist' ? '自建歌单' : '我的资料库'}
          </div>
          <h1 className="text-[24px] sm:text-[32px] font-bold tracking-tight truncate">{meta.title}</h1>
          <p className="text-[13px] sm:text-[13.5px] text-[var(--text-secondary)]">{meta.subtitle}</p>

          <div className="pt-2 flex items-center justify-center sm:justify-start gap-2.5 sm:gap-3 flex-wrap">
            <button
              onClick={() => tracks[0] && playTrack(tracks[0], tracks)}
              disabled={tracks.length === 0}
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-white text-[13.5px] font-semibold shadow-sm transition-all active:scale-95"
            >
              <Play size={15} className="fill-current" />
              <span>播放全部 ({tracks.length})</span>
            </button>

            {mode === 'local' && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".mp3,.flac,.wav,.m4a,.ogg,.aac,.lrc"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) importLocalFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--bg-card-hover)] hover:bg-[var(--border-hairline)] text-[var(--text-primary)] text-[13.5px] font-medium border border-[var(--border-hairline)] transition-colors"
                >
                  <FolderUp size={15} />
                  <span>导入本地音频 / LRC</span>
                </button>
              </>
            )}

            {mode === 'playlist' && playlist && (
              <button
                onClick={async () => {
                  await deletePlaylist(playlist.id);
                  onPlaylistDeleted?.();
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] text-[var(--text-secondary)] hover:text-red-500 hover:bg-red-500/10 transition-colors"
              >
                <Trash2 size={14} />
                <span>删除歌单</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 曲目列表 */}
      {tracks.length === 0 ? (
        <div
          onClick={() => mode === 'local' && fileInputRef.current?.click()}
          className={`rounded-2xl border-2 border-dashed border-[var(--border-strong)] p-14 text-center space-y-2 ${
            mode === 'local' ? 'cursor-pointer hover:border-[var(--accent)] transition-colors' : ''
          }`}
        >
          <p className="text-[15px] font-medium text-[var(--text-primary)]">
            {mode === 'local' ? '将音频文件和 .lrc 歌词拖放到这里，或点击选择' : '这里还是空的'}
          </p>
          <p className="text-[13px] text-[var(--text-secondary)]">
            {mode === 'local'
              ? '音频文件完全在浏览器本地解码播放，绝不上传至任何服务器'
              : '前往「现在就听」或「全网搜索」发现并收藏喜欢的音乐吧'}
          </p>
        </div>
      ) : (
        <div className="space-y-0.5">
          {tracks.map((track, idx) => (
            <TrackRow
              key={`${track.id}-${idx}`}
              track={track}
              index={idx}
              list={tracks}
              onRemoveFromPlaylist={
                mode === 'playlist' && playlist
                  ? () => removeTrackFromPlaylist(playlist.id, track.id)
                  : undefined
              }
            />
          ))}
        </div>
      )}
    </div>
  );
};
