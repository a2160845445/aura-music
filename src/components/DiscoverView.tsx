import React, { useEffect, useState } from 'react';
import { Play, Radio, RefreshCw, Sparkles } from 'lucide-react';
import { Track } from '../types/music';
import { api } from '../services/api';
import { usePlayer } from '../store/PlayerContext';
import { CoverArt } from './CoverArt';
import { formatRadioGenreZh } from '../utils/zhNormalize';

interface DiscoverViewProps {
  onJumpSearch: (keyword: string) => void;
}

const FEATURED_POOL = [
  {
    tag: '编辑精选 · 华语经典',
    title: '周杰伦 · 青春回声',
    subtitle: '跨音源实时检索高清封面与同步歌词',
    keyword: '周杰伦',
    gradient: 'from-[#FA243C] via-[#FF5E7E] to-[#FF9F0A]',
  },
  {
    tag: '空间氛围 · 夜间专注',
    title: 'Lo-Fi & 氛围电子',
    subtitle: '沉浸编码与阅读时的极简背景声景',
    keyword: 'Lofi chill',
    gradient: 'from-[#5E5CE6] via-[#7D7AFF] to-[#32ADE6]',
  },
  {
    tag: '开放典藏 · Internet Archive',
    title: '公有领域古典与现场录音',
    subtitle: '直连 Internet Archive 开放音频库，完整畅听',
    keyword: 'classical piano',
    gradient: 'from-[#2F6F4E] via-[#0D9488] to-[#0284C7]',
  },
  {
    tag: '港乐黄金时代 · 粤语',
    title: '陈奕迅与粤语金曲',
    subtitle: '跨越几十年的红馆现场与经典粤语声线',
    keyword: '陈奕迅 粤语',
    gradient: 'from-[#D97706] via-[#EA580C] to-[#BE123C]',
  },
  {
    tag: '欧美热单 · 流行榜',
    title: '欧美流行与合成器浪潮',
    subtitle: 'The Weeknd、Taylor Swift 与全球热播单曲',
    keyword: 'The Weeknd',
    gradient: 'from-[#0F766E] via-[#0D9488] to-[#0284C7]',
  },
  {
    tag: '日系精选 · ACG / J-Pop',
    title: '东京夜色与日系新声',
    subtitle: 'YOASOBI、藤井风、Aimer 与动漫神曲',
    keyword: 'YOASOBI',
    gradient: 'from-[#7C3AED] via-[#A855F7] to-[#EC4899]',
  },
  {
    tag: '爵士酒吧 · 蓝调弛放',
    title: '午夜爵士与钢琴独奏',
    subtitle: '慵懒萨克斯与柔和钢琴，适合深夜独处',
    keyword: 'Jazz piano',
    gradient: 'from-[#1E293B] via-[#334155] to-[#0F766E]',
  },
  {
    tag: '华语 R&B · 灵魂律动',
    title: '陶喆与方大同的律动',
    subtitle: '华语 R&B 教科书级编曲与松弛人声',
    keyword: '方大同',
    gradient: 'from-[#B45309] via-[#D97706] to-[#F59E0B]',
  },
  {
    tag: '独立乐队 · 温柔摇滚',
    title: '告五人与华语独立新声',
    subtitle: '轻快吉他与城市夜风里的独立乐队现场',
    keyword: '告五人',
    gradient: 'from-[#2563EB] via-[#4F46E5] to-[#7C3AED]',
  },
  {
    tag: '开放电音 · Audius',
    title: '未来低音与 Synthwave',
    subtitle: '来自 Audius 独立制作人的无损原创电音',
    keyword: 'Synthwave',
    gradient: 'from-[#9333EA] via-[#C026D3] to-[#E11D48]',
  },
  {
    tag: '华语现场 · 实力唱将',
    title: '林俊杰 · 行走的 CD',
    subtitle: '极致人声控制与震撼 Live 舞台收录',
    keyword: '林俊杰',
    gradient: 'from-[#0284C7] via-[#2563EB] to-[#4338CA]',
  },
  {
    tag: '古典与纯音 · 静心时刻',
    title: '久石让与电影原声集',
    subtitle: '交响乐与治愈系钢琴配乐，瞬间沉静心绪',
    keyword: '久石让',
    gradient: 'from-[#059669] via-[#10B981] to-[#14B8A6]',
  },
];

const QUICK_TAG_POOL = [
  '林俊杰', '陈奕迅', 'Taylor Swift', '邓紫棋', '陶喆', 'YOASOBI', '方大同', 'Coldplay',
  '周杰伦', '告五人', '藤井风', 'The Weeknd', 'Billie Eilish', '张敬轩', '王菲', '毛不易',
  'Bruno Mars', 'Aimer', '久石让', 'Lofi chill', 'Jazz', 'Synthwave', 'Acoustic', '粤语经典',
];

function pickDifferent<T>(pool: T[], count: number, exclude: T[] = []): T[] {
  const excludedSet = new Set(exclude);
  const fresh = pool.filter((item) => !excludedSet.has(item));
  const source = fresh.length >= count ? fresh : [...pool];
  for (let i = source.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [source[i], source[j]] = [source[j], source[i]];
  }
  return source.slice(0, count);
}

export const DiscoverView: React.FC<DiscoverViewProps> = ({ onJumpSearch }) => {
  const { playTrack, currentTrack, isPlaying } = usePlayer();
  const [featured, setFeatured] = useState(() => pickDifferent(FEATURED_POOL, 3));
  const [quickTags, setQuickTags] = useState(() => pickDifferent(QUICK_TAG_POOL, 8));
  const [tracks, setTracks] = useState<Track[]>([]);
  const [radios, setRadios] = useState<Track[]>([]);
  const [radioGenre, setRadioGenre] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const loadDiscover = async (rotateEditorial = false) => {
    if (rotateEditorial) {
      setFeatured((prev) => pickDifferent(FEATURED_POOL, 3, prev));
      setQuickTags((prev) => pickDifferent(QUICK_TAG_POOL, 8, prev));
    }
    setLoading(true);
    try {
      const res = await api.getDiscover();
      setTracks(res.tracks || []);
      setRadios(res.radios || []);
      setRadioGenre(res.radioGenre || '');
    } catch {
      setTracks([]);
      setRadios([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDiscover(false);
  }, []);

  return (
    <div className="px-4 sm:px-6 md:px-8 py-4 md:py-6 max-w-6xl mx-auto space-y-7 md:space-y-9">
      {/* 顶部 Apple 大标题 */}
      <div className="flex items-end justify-between border-b border-[var(--border-hairline)] pb-3 gap-2">
        <div>
          <h1 className="text-[24px] sm:text-[32px] font-bold tracking-tight text-[var(--text-primary)]">
            立即收听
          </h1>
          <p className="text-[13.5px] text-[var(--text-secondary)] mt-0.5">
            多音源实时聚合 · 点击任意封面即刻播放
          </p>
        </div>
        <button
          onClick={() => loadDiscover(true)}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)] transition-colors"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>换一批</span>
        </button>
      </div>

      {/* 编辑精选卡片 */}
      <section className="space-y-3">
        <div className="flex items-center gap-1.5 text-[18px] font-bold tracking-tight">
          <Sparkles size={17} className="text-[var(--accent)]" />
          <span>为你精选</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {featured.map((card) => (
            <button
              key={card.title}
              onClick={() => onJumpSearch(card.keyword)}
              className="group relative text-left h-44 rounded-2xl overflow-hidden p-5 flex flex-col justify-between shadow-md hover:shadow-xl transition-all hover:-translate-y-0.5"
            >
              <div className={`absolute inset-0 bg-gradient-to-br ${card.gradient} opacity-95`} />
              <div className="absolute -right-8 -bottom-8 w-36 h-36 rounded-full bg-white/15 blur-2xl group-hover:scale-125 transition-transform duration-500" />
              <div className="relative z-10">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                  {card.tag}
                </div>
                <div className="text-[20px] font-bold text-white mt-1 leading-snug">
                  {card.title}
                </div>
              </div>
              <div className="relative z-10 flex items-center justify-between gap-3">
                <p className="text-[12.5px] text-white/85 line-clamp-2">{card.subtitle}</p>
                <span className="w-9 h-9 rounded-full bg-white/25 backdrop-blur-md flex items-center justify-center shrink-0 group-hover:bg-white group-hover:text-[var(--accent)] text-white transition-colors">
                  <Play size={16} className="fill-current ml-0.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 热门歌手快捷搜索 */}
      <section className="flex items-center gap-2 flex-wrap">
        <span className="text-[12px] font-medium text-[var(--text-tertiary)] mr-1">快捷检索：</span>
        {quickTags.map((tag) => (
          <button
            key={tag}
            onClick={() => onJumpSearch(tag)}
            className="px-3 py-1 rounded-full text-[12.5px] font-medium bg-[var(--bg-card-hover)] hover:bg-[var(--accent)] hover:text-white text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors"
          >
            {tag}
          </button>
        ))}
      </section>

      {/* 全球实时电台（Radio Browser 动态刷新） */}
      {(loading || radios.length > 0) && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radio size={18} className="text-[var(--accent)]" />
              <h2 className="text-[19px] sm:text-[20px] font-bold tracking-tight">全球实时电台</h2>
              {radioGenre && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                  {formatRadioGenreZh(radioGenre)}
                </span>
              )}
            </div>
            <button
              onClick={() => loadDiscover(true)}
              disabled={loading}
              className="text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
            >
              换一批电台
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[68px] rounded-2xl bg-[var(--bg-card-hover)] animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {radios.map((station) => {
                const active = currentTrack?.id === station.id;
                return (
                  <button
                    key={station.id}
                    onClick={() => playTrack(station, radios)}
                    className={`group flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-all active:scale-[0.99] ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40'
                        : 'bg-[var(--bg-card)] border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:shadow-sm'
                    }`}
                  >
                    <CoverArt
                      src={station.cover}
                      alt={station.title}
                      playing={active && isPlaying}
                      className="w-12 h-12 rounded-xl shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FA243C] animate-pulse shrink-0" />
                        <span
                          className={`text-[13.5px] font-semibold truncate ${
                            active ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {station.title}
                        </span>
                      </div>
                      <div className="text-[11.5px] text-[var(--text-secondary)] truncate mt-0.5">
                        {station.artist}
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-card-hover)] text-[var(--text-tertiary)]">
                      {station.quality?.replace(/^LIVE · /, '直播 · ') || '直播'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 热门曲目网格 */}
      <section className="space-y-4">
        <h2 className="text-[20px] font-bold tracking-tight">精选推荐曲目</h2>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="space-y-2 animate-pulse">
                <div className="aspect-square rounded-xl bg-[var(--bg-card-hover)]" />
                <div className="h-3.5 w-4/5 rounded bg-[var(--bg-card-hover)]" />
                <div className="h-3 w-1/2 rounded bg-[var(--bg-card-hover)]" />
              </div>
            ))}
          </div>
        ) : tracks.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-hairline)] p-10 text-center text-[var(--text-secondary)]">
            暂未拉取到推荐曲目，你可以直接使用左上角搜索框检索全网歌曲。
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
            {tracks.map((track) => {
              const active = currentTrack?.id === track.id;
              return (
                <div
                  key={track.id}
                  onClick={() => playTrack(track, tracks)}
                  className="group cursor-pointer space-y-2"
                >
                  <div className="relative aspect-square rounded-xl overflow-hidden shadow-sm group-hover:shadow-lg transition-all">
                    <CoverArt
                      src={track.cover}
                      alt={track.title}
                      playing={active && isPlaying}
                      size="md"
                      className="w-full h-full rounded-xl group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    {!(active && isPlaying) && (
                      <div className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full bg-white/90 dark:bg-black/75 backdrop-blur-md shadow-md flex items-center justify-center opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all">
                        <Play size={16} className="text-[var(--accent)] fill-[var(--accent)] ml-0.5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`text-[13.5px] font-medium truncate ${
                        active ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {track.title}
                    </div>
                    <div className="text-[12px] text-[var(--text-secondary)] truncate">
                      {track.artist}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
