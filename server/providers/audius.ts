import { MusicProviderAdapter, SourceInstanceConfig, Track } from '../types.js';
import { fetchFallbackLyric } from './lyricFallback.js';

const APP_NAME = 'AuraMusic';

interface AudiusTrackRaw {
  id: string;
  title: string;
  duration?: number;
  genre?: string;
  user?: { name?: string; handle?: string };
  artwork?: {
    '1000x1000'?: string;
    '480x480'?: string;
    '150x150'?: string;
  };
}

let cachedHost = 'https://api.audius.co';

async function resolveAudiusHost(configured?: string): Promise<string> {
  if (configured && configured.trim()) {
    return configured.trim().replace(/\/$/, '');
  }
  try {
    const res = await fetch('https://api.audius.co', { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const json = (await res.json()) as { data?: string[] };
      if (json.data?.[0]) {
        cachedHost = json.data[0].replace(/\/$/, '');
      }
    }
  } catch {
    // 沿用默认
  }
  return cachedHost;
}

export const audiusProvider: MusicProviderAdapter = {
  type: 'audius',
  displayName: 'Audius 开放音乐库',
  configSchema: [
    {
      key: 'apiBase',
      label: 'Audius 节点地址（可留空自动发现）',
      type: 'text',
      placeholder: 'https://api.audius.co',
      description: '官方完全免费开放曲库，电音 / Lo-Fi / Hip-Hop / 独立音乐海量完整高音质直链',
    },
  ],

  async search(keyword, config, limit = 15) {
    const host = await resolveAudiusHost(config.settings.apiBase);
    const url = `${host}/v1/tracks/search?query=${encodeURIComponent(keyword)}&app_name=${APP_NAME}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`Audius 搜索失败 HTTP ${res.status}`);
    const json = (await res.json()) as { data?: AudiusTrackRaw[] };
    return (json.data || []).slice(0, limit).map((item): Track => {
      const artist = item.user?.name || item.user?.handle || 'Audius Artist';
      const cover =
        item.artwork?.['480x480'] ||
        item.artwork?.['1000x1000'] ||
        item.artwork?.['150x150'] ||
        '';
      return {
        id: `${config.id}:${item.id}`,
        rawId: item.id,
        sourceId: config.id,
        sourceName: config.badge || 'Audius',
        title: item.title,
        artist,
        album: item.genre ? `Audius · ${item.genre}` : 'Audius',
        cover,
        duration: Math.round(item.duration || 0),
        quality: 'HQ 320k · Full',
        extra: {
          title: item.title,
          artist,
          host,
        },
      };
    });
  },

  async getStream(rawId, config, extra) {
    const host =
      (typeof extra?.host === 'string' && extra.host) ||
      (await resolveAudiusHost(config.settings.apiBase));
    const streamUrl = `${host}/v1/tracks/${encodeURIComponent(rawId)}/stream?app_name=${APP_NAME}`;
    return {
      url: streamUrl,
      quality: 'HQ 320k · Full',
      format: 'mp3',
      useProxy: true,
    };
  },

  async getLyric(_rawId, _config, extra) {
    const title = typeof extra?.title === 'string' ? extra.title : '';
    const artist = typeof extra?.artist === 'string' ? extra.artist : '';
    return fetchFallbackLyric(title, artist);
  },

  async ping(config) {
    const start = Date.now();
    try {
      const host = await resolveAudiusHost(config.settings.apiBase);
      const res = await fetch(`${host}/v1/tracks/trending?limit=1&app_name=${APP_NAME}`, {
        signal: AbortSignal.timeout(6000),
      });
      const latencyMs = Date.now() - start;
      return {
        ok: res.ok,
        latencyMs,
        message: res.ok ? 'Audius 官方节点连通正常' : `HTTP ${res.status}`,
      };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - start, message: (err as Error).message };
    }
  },
};
