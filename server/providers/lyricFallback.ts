import { LyricResult } from '../types.js';

/**
 * 兜底同步歌词检索（使用开源免费 LrcLib 数据库）
 * 当 iTunes / B站 / 本地曲目本身未提供 LRC 歌词时自动匹配
 */
export async function fetchFallbackLyric(title: string, artist: string): Promise<LyricResult> {
  const cleanTitle = title.replace(/[\(（\[【].*?[\)）\]】]/g, '').trim();
  const cleanArtist = artist.split(/[,/&、]/)[0]?.trim() || '';
  if (!cleanTitle) return { lrc: '' };

  try {
    const params = new URLSearchParams({
      track_name: cleanTitle,
      ...(cleanArtist ? { artist_name: cleanArtist } : {}),
    });
    const res = await fetch(`https://lrclib.net/api/search?${params.toString()}`, {
      headers: { 'User-Agent': 'AuraMusic/1.0 (Personal Web Player)' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { lrc: '' };
    const list = (await res.json()) as Array<{
      syncedLyrics?: string;
      plainLyrics?: string;
    }>;
    const hit = list.find((item) => item.syncedLyrics) || list[0];
    if (hit?.syncedLyrics) {
      return { lrc: hit.syncedLyrics };
    }
    if (hit?.plainLyrics) {
      return { lrc: hit.plainLyrics };
    }
  } catch {
    // 静默降级
  }
  return { lrc: '' };
}
