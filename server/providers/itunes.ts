import { MusicProviderAdapter, SourceInstanceConfig, Track } from '../types.js';
import { fetchFallbackLyric } from './lyricFallback.js';

interface ItunesItem {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

function mapItunesItem(item: ItunesItem, config: SourceInstanceConfig): Track {
  const highResCover = item.artworkUrl100
    ? item.artworkUrl100.replace(/100x100bb/g, '600x600bb')
    : '';
  return {
    id: `${config.id}:${item.trackId}`,
    rawId: String(item.trackId),
    sourceId: config.id,
    sourceName: config.badge || 'Apple',
    title: item.trackName,
    artist: item.artistName,
    album: item.collectionName || '单曲',
    cover: highResCover,
    duration: Math.round((item.trackTimeMillis || 30000) / 1000),
    playUrl: item.previewUrl,
    quality: 'AAC 256k · Preview',
    extra: {
      previewUrl: item.previewUrl,
      title: item.trackName,
      artist: item.artistName,
    },
  };
}

export const itunesProvider: MusicProviderAdapter = {
  type: 'itunes',
  displayName: 'Apple / iTunes 官方源',
  configSchema: [
    {
      key: 'country',
      label: '商店地区',
      type: 'select',
      defaultValue: 'US',
      options: [
        { label: '美国 (US · 曲库最全推荐)', value: 'US' },
        { label: '台湾 (TW · 华语曲库)', value: 'TW' },
        { label: '香港 (HK · 华语/粤语)', value: 'HK' },
        { label: '日本 (JP · 日语/ACG)', value: 'JP' },
        { label: '中国大陆 (CN · 部分曲目无试听)', value: 'CN' },
      ],
      description: '决定检索曲库与推荐榜单的区域偏好，推荐使用 US 或 TW',
    },
  ],

  async search(keyword, config, limit = 18) {
    const country = config.settings.country || 'US';
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(keyword)}&media=music&entity=song&country=${country}&limit=${limit}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(`iTunes API HTTP ${res.status}`);
    const data = (await res.json()) as { results?: ItunesItem[] };
    return (data.results || [])
      .filter((item) => item.trackId && item.previewUrl)
      .map((item) => mapItunesItem(item, config));
  },

  async getStream(rawId, config, extra) {
    const cachedUrl = typeof extra?.previewUrl === 'string' ? extra.previewUrl : '';
    if (cachedUrl) {
      return {
        url: cachedUrl,
        quality: 'AAC 256k',
        format: 'm4a',
        useProxy: false,
      };
    }
    const country = config.settings.country || 'US';
    const res = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(rawId)}&country=${country}`, {
      signal: AbortSignal.timeout(10000),
    });
    const data = (await res.json()) as { results?: ItunesItem[] };
    const hit = data.results?.[0];
    if (!hit?.previewUrl) throw new Error('未获取到音频试听地址');
    return {
      url: hit.previewUrl,
      quality: 'AAC 256k',
      format: 'm4a',
      useProxy: false,
    };
  },

  async getLyric(_rawId, _config, extra) {
    const title = typeof extra?.title === 'string' ? extra.title : '';
    const artist = typeof extra?.artist === 'string' ? extra.artist : '';
    return fetchFallbackLyric(title, artist);
  },

  async getHotTracks(config) {
    const seeds = ['周杰伦', 'Taylor Swift', '林俊杰', '陈奕迅'];
    const pick = seeds[Math.floor(Math.random() * seeds.length)];
    try {
      const [cn, global] = await Promise.all([
        this.search(pick, config, 8),
        this.search('The Weeknd', config, 4),
      ]);
      return [...cn, ...global];
    } catch {
      return [];
    }
  },

  async ping(config) {
    const start = Date.now();
    try {
      const country = config.settings.country || 'CN';
      const res = await fetch(`https://itunes.apple.com/search?term=jay&media=music&limit=1&country=${country}`, {
        signal: AbortSignal.timeout(6000),
      });
      const latencyMs = Date.now() - start;
      if (!res.ok) return { ok: false, latencyMs, message: `HTTP ${res.status}` };
      return { ok: true, latencyMs, message: '连接正常' };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - start, message: (err as Error).message };
    }
  },
};
