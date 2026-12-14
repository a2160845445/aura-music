import { LyricResult, MusicProviderAdapter, SourceInstanceConfig, StreamResult, Track } from '../types.js';
import { fetchFallbackLyric } from './lyricFallback.js';

const IA_SEARCH_URL = 'https://archive.org/advancedsearch.php';

export const internetArchiveProvider: MusicProviderAdapter = {
  type: 'internet-archive',
  displayName: 'Internet Archive 开放音频',
  configSchema: [
    {
      key: 'collection',
      label: '默认合集过滤（可选）',
      type: 'text',
      placeholder: '留空搜索全部开放音频，如 opensource_audio',
      defaultValue: '',
    },
  ],

  async search(keyword: string, config: SourceInstanceConfig, limit = 15): Promise<Track[]> {
    const clean = keyword.trim();
    if (!clean) return [];
    const collection = (config.settings?.collection || '').trim();
    const q = collection
      ? `(${clean}) AND mediatype:audio AND collection:${collection}`
      : `(${clean}) AND mediatype:audio`;
    const params = new URLSearchParams({
      q,
      'fl[]': 'identifier,title,creator,downloads',
      'sort[]': 'downloads desc',
      rows: String(Math.min(Math.max(limit, 1), 30)),
      page: '1',
      output: 'json',
    });
    const res = await fetch(`${IA_SEARCH_URL}?${params.toString()}`, {
      headers: { 'User-Agent': 'AuraMusic/1.0' },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) throw new Error(`Internet Archive 搜索失败 (${res.status})`);
    const data = (await res.json()) as {
      response?: { docs?: Array<{ identifier?: string; title?: string; creator?: string | string[] }> };
    };
    const docs = data?.response?.docs || [];
    return docs
      .filter((d) => d.identifier && d.title)
      .map((d) => {
        const id = d.identifier!;
        const creator = Array.isArray(d.creator) ? d.creator.join(', ') : d.creator || 'Internet Archive';
        return {
          id: `${config.id}:${id}`,
          rawId: id,
          sourceId: config.id,
          sourceName: config.name,
          title: String(d.title),
          artist: creator,
          album: 'Internet Archive',
          cover: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          duration: 0,
          quality: '开放音频',
          extra: {
            title: String(d.title),
            artist: creator,
            sourceUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
          },
        };
      });
  },

  async getStream(rawId: string): Promise<StreamResult> {
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(rawId)}`, {
      headers: { 'User-Agent': 'AuraMusic/1.0' },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) throw new Error(`Internet Archive 元数据获取失败 (${res.status})`);
    const data = (await res.json()) as {
      files?: Array<{ name?: string; format?: string }>;
    };
    const files = data?.files || [];
    const audioFile =
      files.find((f) => /\.(mp3|m4a|ogg|flac|wav)$/i.test(f.name || '')) ||
      files.find((f) => /mp3|ogg|flac|aac/i.test(f.format || ''));
    if (!audioFile?.name) throw new Error('该条目未找到可直接播放的音频文件');
    const url = `https://archive.org/download/${encodeURIComponent(rawId)}/${encodeURIComponent(audioFile.name)}`;
    const ext = (audioFile.name.split('.').pop() || 'mp3').toLowerCase();
    return {
      url,
      quality: 'Internet Archive 开放音频',
      format: ext,
    };
  },

  async getLyric(_rawId: string, _config: SourceInstanceConfig, extra?: Record<string, unknown>): Promise<LyricResult> {
    const title = typeof extra?.title === 'string' ? extra.title : '';
    const artist = typeof extra?.artist === 'string' ? extra.artist : '';
    if (!title) return { lrc: '' };
    return fetchFallbackLyric(title, artist);
  },

  async ping(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
    const start = Date.now();
    try {
      const res = await fetch(`${IA_SEARCH_URL}?q=mediatype:audio&rows=1&output=json`, {
        signal: AbortSignal.timeout(6000),
      });
      return {
        ok: res.ok,
        latencyMs: Date.now() - start,
        message: res.ok ? 'Internet Archive 开放库连接正常' : `HTTP ${res.status}`,
      };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - start, message: (err as Error).message };
    }
  },
};
