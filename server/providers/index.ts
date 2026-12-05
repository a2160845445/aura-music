import { MusicProviderAdapter, SourceInstanceConfig, Track } from '../types.js';
import { audiusProvider } from './audius.js';
import { internetArchiveProvider } from './internetArchive.js';
import { radioBrowserProvider } from './radioBrowser.js';
import { itunesProvider } from './itunes.js';
import { customJsonProvider } from './customJson.js';

export const PROVIDER_ADAPTERS: Record<SourceInstanceConfig['type'], MusicProviderAdapter> = {
  audius: audiusProvider,
  'internet-archive': internetArchiveProvider,
  'radio-browser': radioBrowserProvider,
  itunes: itunesProvider,
  'custom-json': customJsonProvider,
};

export function getAdapter(type: SourceInstanceConfig['type']): MusicProviderAdapter {
  const adapter = PROVIDER_ADAPTERS[type];
  if (!adapter) {
    throw new Error(`未知的音源插件类型: ${type}`);
  }
  return adapter;
}

export interface AggregatedSearchResult {
  tracks: Track[];
  bySource: Record<string, { count: number; error?: string; latencyMs: number }>;
  deduplicated: boolean;
}

// 元数据质量优先级（去重合并时优先保留完整开放源）
const METADATA_PRIORITY: Record<string, number> = {
  audius: 90,
  'internet-archive': 80,
  'radio-browser': 70,
  'custom-json': 60,
  itunes: 40,
};

function normalizeKey(str: string): string {
  return str
    .toLowerCase()
    .replace(/[\(（\[【].*?[\)）\]】]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
}

/**
 * 并发聚合搜索所有已启用（或指定）合法开放音源，并支持按歌名+歌手去重
 */
export async function aggregateSearch(
  keyword: string,
  sources: SourceInstanceConfig[],
  targetSourceId?: string,
  deduplicate = false
): Promise<AggregatedSearchResult> {
  const active = sources.filter((s) =>
    targetSourceId && targetSourceId !== 'all' ? s.id === targetSourceId : s.enabled
  );

  const bySource: AggregatedSearchResult['bySource'] = {};
  const settled = await Promise.all(
    active.map(async (src) => {
      const start = Date.now();
      try {
        const adapter = getAdapter(src.type);
        const tracks = await adapter.search(keyword, src, 20);
        bySource[src.id] = { count: tracks.length, latencyMs: Date.now() - start };
        return tracks;
      } catch (err) {
        bySource[src.id] = {
          count: 0,
          latencyMs: Date.now() - start,
          error: (err as Error).message,
        };
        return [] as Track[];
      }
    })
  );

  const merged: Track[] = [];
  const maxLen = Math.max(0, ...settled.map((list) => list.length));
  for (let i = 0; i < maxLen; i++) {
    for (const list of settled) {
      if (list[i]) merged.push(list[i]);
    }
  }

  const shouldDedup = deduplicate && (!targetSourceId || targetSourceId === 'all');
  if (!shouldDedup) {
    return { tracks: merged, bySource, deduplicated: false };
  }

  const sourceTypeMap = new Map(sources.map((s) => [s.id, s.type]));
  const dedupMap = new Map<string, Track>();
  for (const track of merged) {
    const mainArtist = track.artist.split(/[/,&、]/)[0] || '';
    const key = `${normalizeKey(track.title)}::${normalizeKey(mainArtist)}`;
    if (!key || key === '::') {
      dedupMap.set(track.id, track);
      continue;
    }
    const existing = dedupMap.get(key);
    if (!existing) {
      dedupMap.set(key, track);
    } else {
      const existingScore =
        (METADATA_PRIORITY[sourceTypeMap.get(existing.sourceId) || ''] || 0) +
        (existing.cover ? 10 : 0);
      const currentScore =
        (METADATA_PRIORITY[sourceTypeMap.get(track.sourceId) || ''] || 0) +
        (track.cover ? 10 : 0);
      if (currentScore > existingScore) {
        dedupMap.set(key, track);
      }
    }
  }

  return { tracks: Array.from(dedupMap.values()), bySource, deduplicated: true };
}
