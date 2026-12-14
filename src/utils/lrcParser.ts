export interface LyricLine {
  time: number;
  text: string;
  translation?: string;
}

const TIME_TAG_RE = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

function parseRawLrc(raw: string): Array<{ time: number; text: string }> {
  if (!raw) return [];
  const lines = raw.split(/\r?\n/);
  const result: Array<{ time: number; text: string }> = [];

  for (const line of lines) {
    const matches = [...line.matchAll(TIME_TAG_RE)];
    if (matches.length === 0) continue;
    const text = line.replace(TIME_TAG_RE, '').trim();
    if (!text) continue;
    for (const m of matches) {
      const min = Number(m[1]);
      const sec = Number(m[2]);
      const msRaw = m[3] || '0';
      const ms = msRaw.length === 2 ? Number(msRaw) * 10 : Number(msRaw);
      const time = min * 60 + sec + ms / 1000;
      result.push({ time, text });
    }
  }

  // 如果没有时间戳但是纯文本歌词，按行降级展示
  if (result.length === 0 && raw.trim()) {
    return raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((text, idx) => ({ time: idx * 4, text }));
  }

  return result.sort((a, b) => a.time - b.time);
}

export function parseSyncedLyrics(lrc: string, tlyric = ''): LyricLine[] {
  const main = parseRawLrc(lrc);
  if (!tlyric) return main;
  const trans = parseRawLrc(tlyric);
  if (trans.length === 0) return main;

  return main.map((line) => {
    const hit = trans.find((t) => Math.abs(t.time - line.time) < 0.8);
    return hit ? { ...line, translation: hit.text } : line;
  });
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}
