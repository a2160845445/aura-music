import { LyricResult, MusicProviderAdapter, SourceInstanceConfig, StreamResult, Track } from '../types.js';

const RADIO_BASES = [
  'https://de1.api.radio-browser.info',
  'https://fr1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
];

async function fetchRadioJson(path: string) {
  let lastErr: Error | null = null;
  for (const base of RADIO_BASES) {
    try {
      const res = await fetch(`${base}${path}`, {
        headers: { 'User-Agent': 'AuraMusic/1.0' },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) return await res.json();
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err as Error;
    }
  }
  throw lastErr || new Error('Radio Browser 服务暂时不可用');
}

export const radioBrowserProvider: MusicProviderAdapter = {
  type: 'radio-browser',
  displayName: 'Radio Browser 全球免费网络电台',
  configSchema: [],

  async search(keyword: string, config: SourceInstanceConfig, limit = 15): Promise<Track[]> {
    const clean = keyword.trim();
    if (!clean) return [];
    const path = `/json/stations/search?name=${encodeURIComponent(clean)}&hidebroken=true&order=clickcount&reverse=true&limit=${Math.min(limit, 30)}`;
    const list = (await fetchRadioJson(path)) as Array<{
      stationuuid?: string;
      name?: string;
      country?: string;
      tags?: string;
      favicon?: string;
      url_resolved?: string;
      url?: string;
      homepage?: string;
      bitrate?: number;
      codec?: string;
    }>;
    return (list || [])
      .filter((s) => s.stationuuid && (s.url_resolved || s.url))
      .map((s) => {
        const streamUrl = s.url_resolved || s.url || '';
        const country = s.country || '全球电台';
        const bitrate = s.bitrate ? `${s.bitrate}kbps` : '直播流';
        return {
          id: `${config.id}:${s.stationuuid}`,
          rawId: s.stationuuid!,
          sourceId: config.id,
          sourceName: config.name,
          title: (s.name || '未命名电台').trim(),
          artist: country,
          album: (s.tags || '网络广播电台').split(',').slice(0, 2).join(' · '),
          cover: s.favicon && /^https?:\/\//i.test(s.favicon) ? s.favicon : '',
          duration: 0,
          playUrl: streamUrl,
          quality: `${s.codec || 'LIVE'} · ${bitrate}`,
          extra: {
            streamUrl,
            isLive: true,
            title: (s.name || '').trim(),
            artist: country,
            sourceUrl: s.homepage && /^https?:\/\//i.test(s.homepage)
              ? s.homepage
              : `https://www.radio-browser.info/history/${encodeURIComponent(s.stationuuid!)}`,
          },
        };
      });
  },

  async getStream(_rawId: string, _config: SourceInstanceConfig, extra?: Record<string, unknown>): Promise<StreamResult> {
    const url = typeof extra?.streamUrl === 'string' ? extra.streamUrl : '';
    if (!url) throw new Error('缺少电台直播流地址');
    return {
      url,
      quality: '实时网络电台',
      format: 'mp3',
    };
  },

  async getLyric(): Promise<LyricResult> {
    return { lrc: '' };
  },

  async ping(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
    const start = Date.now();
    try {
      await fetchRadioJson('/json/stats');
      return { ok: true, latencyMs: Date.now() - start, message: 'Radio Browser 全球电台目录连接正常' };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - start, message: (err as Error).message };
    }
  },
};
