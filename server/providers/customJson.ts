import { MusicProviderAdapter, SourceInstanceConfig, Track } from '../types.js';
import { fetchFallbackLyric } from './lyricFallback.js';

/**
 * 通用自定义 REST JSON 音源适配器
 * 方便用户零代码接入任意第三方或自己编写的音乐 API
 *
 * 期望搜索返回 JSON 数组或 { data / tracks / list / results: [...] }，
 * 每条记录可包含字段: id, title/name, artist/author, album, cover/pic, url/playUrl, duration, lrc/lyric
 */
export const customJsonProvider: MusicProviderAdapter = {
  type: 'custom-json',
  displayName: '自定义 HTTP JSON 接口',
  configSchema: [
    {
      key: 'searchUrl',
      label: '搜索接口模板 URL',
      type: 'text',
      placeholder: 'https://your-api.com/search?q={keyword}',
      description: '使用 {keyword} 作为搜索关键词占位符',
    },
    {
      key: 'streamUrl',
      label: '播放流接口模板 URL（可选）',
      type: 'text',
      placeholder: 'https://your-api.com/stream?id={id}',
      description: '如果搜索结果已直接返回 url 字段，可留空；否则用 {id} 占位',
    },
    {
      key: 'lyricUrl',
      label: '歌词接口模板 URL（可选）',
      type: 'text',
      placeholder: 'https://your-api.com/lyric?id={id}',
      description: '留空将自动使用开源 LrcLib 匹配歌词',
    },
    {
      key: 'authHeader',
      label: 'Authorization 请求头（可选）',
      type: 'password',
      placeholder: 'Bearer your-token',
    },
  ],

  async search(keyword, config, limit = 20) {
    const template = config.settings.searchUrl;
    if (!template) throw new Error('请填写搜索接口模板 URL');
    const url = template.replace(/\{keyword\}/g, encodeURIComponent(keyword));
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (config.settings.authHeader) headers.Authorization = config.settings.authHeader;

    const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`自定义接口返回 HTTP ${res.status}`);
    const raw = (await res.json()) as Record<string, unknown> | Array<Record<string, unknown>>;
    const arr = Array.isArray(raw)
      ? raw
      : (raw.data as Array<Record<string, unknown>>) ||
        (raw.tracks as Array<Record<string, unknown>>) ||
        (raw.list as Array<Record<string, unknown>>) ||
        (raw.results as Array<Record<string, unknown>>) ||
        [];

    return arr.slice(0, limit).map((item, idx): Track => {
      const rawId = String(item.id ?? item.songId ?? idx);
      const title = String(item.title ?? item.name ?? '未知曲目');
      const artist = String(item.artist ?? item.author ?? item.singer ?? '未知歌手');
      return {
        id: `${config.id}:${rawId}`,
        rawId,
        sourceId: config.id,
        sourceName: config.badge || config.name,
        title,
        artist,
        album: String(item.album ?? config.name),
        cover: String(item.cover ?? item.pic ?? item.artwork ?? ''),
        duration: Number(item.duration ?? 0),
        playUrl: typeof (item.playUrl ?? item.url) === 'string' ? String(item.playUrl ?? item.url) : undefined,
        quality: String(item.quality ?? 'Custom Audio'),
        extra: {
          url: item.playUrl ?? item.url,
          lrc: item.lrc ?? item.lyric,
          title,
          artist,
        },
      };
    });
  },

  async getStream(rawId, config, extra) {
    const direct = typeof extra?.url === 'string' ? extra.url : '';
    if (direct) {
      return { url: direct, quality: 'Custom', format: 'audio', useProxy: true };
    }
    const template = config.settings.streamUrl;
    if (!template) throw new Error('该自定义源未返回播放 URL，也未配置播放流接口模板');
    const url = template.replace(/\{id\}/g, encodeURIComponent(rawId));
    const headers: Record<string, string> = {};
    if (config.settings.authHeader) headers.Authorization = config.settings.authHeader;

    const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const json = (await res.json()) as { url?: string; data?: { url?: string } };
      const finalUrl = json.url || json.data?.url;
      if (!finalUrl) throw new Error('播放流接口未返回 url 字段');
      return { url: finalUrl, quality: 'Custom', format: 'audio', useProxy: true };
    }
    return { url, quality: 'Custom', format: 'audio', useProxy: true };
  },

  async getLyric(rawId, config, extra) {
    if (typeof extra?.lrc === 'string' && extra.lrc.includes('[')) {
      return { lrc: extra.lrc };
    }
    const template = config.settings.lyricUrl;
    if (template) {
      try {
        const url = template.replace(/\{id\}/g, encodeURIComponent(rawId));
        const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
        if (res.ok) {
          const text = await res.text();
          try {
            const parsed = JSON.parse(text) as { lrc?: string; lyric?: string; tlyric?: string };
            return { lrc: parsed.lrc || parsed.lyric || '', tlyric: parsed.tlyric };
          } catch {
            return { lrc: text };
          }
        }
      } catch {
        // 降级
      }
    }
    return fetchFallbackLyric(String(extra?.title || ''), String(extra?.artist || ''));
  },

  async ping(config) {
    const start = Date.now();
    const template = config.settings.searchUrl;
    if (!template) return { ok: false, latencyMs: 0, message: '未填写搜索 URL 模板' };
    try {
      const url = template.replace(/\{keyword\}/g, 'test');
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      const latencyMs = Date.now() - start;
      return { ok: res.ok, latencyMs, message: res.ok ? '自定义接口连通正常' : `HTTP ${res.status}` };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - start, message: (err as Error).message };
    }
  },
};
