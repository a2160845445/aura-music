import { HubSettings, SourceInstanceConfig, SourceSchema, Track, UserPlaylist } from '../types/music';
import { normalizeTrack } from '../utils/zhNormalize';

const STORAGE_KEYS = {
  sources: 'aura-music-sources-v3-open',
  hubSettings: 'aura-music-hub-settings-v2',
  favorites: 'aura-music-favorites-v1',
  recent: 'aura-music-recent-v1',
  playlists: 'aura-music-playlists-v1',
};

const ALLOWED_TYPES = new Set<SourceInstanceConfig['type']>([
  'audius',
  'internet-archive',
  'radio-browser',
  'itunes',
  'custom-json',
]);

export const DEFAULT_HUB_SETTINGS: HubSettings = {
  deduplicateSearch: true,
};

export const DEFAULT_SCHEMAS: SourceSchema[] = [
  {
    type: 'audius',
    displayName: 'Audius 开放音乐库',
    configSchema: [],
  },
  {
    type: 'internet-archive',
    displayName: 'Internet Archive 开放音频',
    configSchema: [
      {
        key: 'collection',
        label: '默认合集过滤（可选）',
        type: 'text',
        placeholder: '留空搜索全部开放音频，如 opensource_audio',
        description: '仅检索 Internet Archive 公开音频条目',
      },
    ],
  },
  {
    type: 'radio-browser',
    displayName: '全球开放网络电台 (Radio Browser)',
    configSchema: [],
  },
  {
    type: 'itunes',
    displayName: 'Apple / iTunes 官方试听',
    configSchema: [
      {
        key: 'country',
        label: '商店地区',
        type: 'select',
        defaultValue: 'US',
        options: [
          { label: '美国 (US · 曲库最全)', value: 'US' },
          { label: '台湾 (TW · 华语曲库)', value: 'TW' },
          { label: '香港 (HK · 华语/粤语)', value: 'HK' },
          { label: '日本 (JP · 日语/ACG)', value: 'JP' },
          { label: '中国大陆 (CN)', value: 'CN' },
        ],
      },
    ],
  },
  {
    type: 'custom-json',
    displayName: '自定义 HTTP JSON 接口',
    configSchema: [
      {
        key: 'searchUrl',
        label: '搜索接口 URL 模板',
        type: 'text',
        placeholder: 'https://example.com/api/search?q={q}&limit={limit}',
        description: '支持 {q} 和 {limit} 占位符，返回 JSON 数组或 { tracks: [...] }',
      },
      {
        key: 'streamUrl',
        label: '播放流接口 URL 模板（可选）',
        type: 'text',
        placeholder: 'https://example.com/api/stream/{id}',
        description: '若搜索结果已包含 url/playUrl 可留空',
      },
      {
        key: 'authHeader',
        label: 'Authorization 请求头（可选）',
        type: 'password',
        placeholder: 'Bearer your-token',
        description: '仅用于接入你有权使用的自有服务',
      },
    ],
  },
];

export const DEFAULT_SOURCES: SourceInstanceConfig[] = [
  {
    id: 'audius',
    type: 'audius',
    name: 'Audius 独立音乐',
    badge: 'Audius',
    color: '#CC0FE0',
    description: '去中心化开放音乐平台，官方免费 API，完整播放独立音乐人作品（需署名艺人）。',
    enabled: true,
    builtin: true,
    settings: {},
  },
  {
    id: 'internet-archive',
    type: 'internet-archive',
    name: 'Internet Archive 开放音频',
    badge: 'IA 开放库',
    color: '#2F6F4E',
    description: '非营利数字图书馆开放音频与公有领域/CC 授权录音，完整播放。',
    enabled: true,
    builtin: true,
    settings: {
      collection: '',
    },
  },
  {
    id: 'radio-browser',
    type: 'radio-browser',
    name: '全球开放网络电台',
    badge: '网络电台',
    color: '#0A84FF',
    description: '基于 Radio Browser 开放目录，聚合全球数万个免费公开实时广播电台。',
    enabled: true,
    builtin: true,
    settings: {},
  },
  {
    id: 'itunes',
    type: 'itunes',
    name: 'Apple / iTunes 官方试听',
    badge: 'Apple',
    color: '#FA243C',
    description: '官方公开曲库检索，提供高清专辑封面与 30 秒官方试听（支持跳转 Apple Music）。',
    enabled: true,
    builtin: true,
    settings: {
      country: 'US',
    },
  },
];

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLS<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function getLocalSources(): SourceInstanceConfig[] {
  const saved = readLS<SourceInstanceConfig[]>(STORAGE_KEYS.sources, []);
  if (!Array.isArray(saved) || saved.length === 0) {
    writeLS(STORAGE_KEYS.sources, DEFAULT_SOURCES);
    return structuredClone(DEFAULT_SOURCES);
  }
  const filtered = saved.filter((s) => ALLOWED_TYPES.has(s.type));
  for (const def of DEFAULT_SOURCES) {
    if (!filtered.some((s) => s.id === def.id)) {
      filtered.push(structuredClone(def));
    }
  }
  return filtered;
}

export function getLocalHubSettings(): HubSettings {
  const saved = readLS<Partial<HubSettings>>(STORAGE_KEYS.hubSettings, {});
  return {
    deduplicateSearch:
      typeof saved.deduplicateSearch === 'boolean'
        ? saved.deduplicateSearch
        : DEFAULT_HUB_SETTINGS.deduplicateSearch,
  };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `请求失败 (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getDiscover: async (excludeIds: string[] = [], excludeRadioGenre = '') => {
    const res = await request<{
      tracks: Track[];
      radios?: Track[];
      radioGenre?: string;
    }>(`/api/discover?t=${Date.now()}`, {
      method: 'POST',
      body: JSON.stringify({ excludeIds, excludeRadioGenre }),
    });
    return {
      ...res,
      tracks: (res.tracks || []).map(normalizeTrack),
      radios: (res.radios || []).map(normalizeTrack),
    };
  },

  search: async (q: string, source = 'all', page = 1, limit = 24) => {
    const sources = getLocalSources();
    const hubSettings = getLocalHubSettings();
    const res = await request<{
      tracks: Track[];
      bySource: Record<string, { count: number; error?: string; latencyMs: number }>;
    }>('/api/search', {
      method: 'POST',
      body: JSON.stringify({
        keyword: q,
        sourceId: source,
        sources,
        deduplicate: hubSettings.deduplicateSearch,
        page,
        limit,
      }),
    });
    return {
      ...res,
      tracks: (res.tracks || []).map(normalizeTrack),
    };
  },

  getStream: (track: Track) => {
    const source = getLocalSources().find((s) => s.id === track.sourceId);
    if (!source) {
      return Promise.reject(new Error(`未找到对应音源: ${track.sourceId}`));
    }
    return request<{ url: string; quality: string; format: string; resolvedBy?: string }>(
      '/api/stream',
      {
        method: 'POST',
        body: JSON.stringify({
          source,
          rawId: track.rawId,
          extra: track.extra,
        }),
      }
    );
  },

  getLyric: (track: Track) =>
    request<{ lrc: string; tlyric?: string }>('/api/lyric', {
      method: 'POST',
      body: JSON.stringify({
        title: (typeof track.extra?.title === 'string' && track.extra.title) || track.title,
        artist: (typeof track.extra?.artist === 'string' && track.extra.artist) || track.artist,
        extra: track.extra,
      }),
    }),

  getSources: async () => ({
    sources: getLocalSources(),
    schemas: DEFAULT_SCHEMAS,
    hubSettings: getLocalHubSettings(),
  }),

  updateHubSettings: async (patch: Partial<HubSettings>) => {
    const next = { ...getLocalHubSettings(), ...patch };
    writeLS(STORAGE_KEYS.hubSettings, next);
    return { hubSettings: next };
  },

  addSource: async (payload: Partial<SourceInstanceConfig>) => {
    const list = getLocalSources();
    const newSource: SourceInstanceConfig = {
      id: `custom-${Date.now()}`,
      type: payload.type && ALLOWED_TYPES.has(payload.type) ? payload.type : 'custom-json',
      name: payload.name?.trim() || '自定义音源',
      badge: payload.badge?.trim() || '自定义',
      color: payload.color || '#FA243C',
      description: payload.description?.trim() || '用户自定义接入的音乐接口',
      enabled: payload.enabled ?? true,
      builtin: false,
      settings: payload.settings || {},
    };
    list.push(newSource);
    writeLS(STORAGE_KEYS.sources, list);
    return { source: newSource, sources: list };
  },

  updateSource: async (id: string, patch: Partial<SourceInstanceConfig>) => {
    const list = getLocalSources();
    const idx = list.findIndex((s) => s.id === id);
    if (idx < 0) throw new Error('音源不存在');
    list[idx] = {
      ...list[idx],
      ...patch,
      settings: { ...list[idx].settings, ...(patch.settings || {}) },
    };
    writeLS(STORAGE_KEYS.sources, list);
    return { source: list[idx], sources: list };
  },

  deleteSource: async (id: string) => {
    const list = getLocalSources().filter((s) => s.id !== id || s.builtin);
    writeLS(STORAGE_KEYS.sources, list);
    return { sources: list };
  },

  pingSource: (id: string) => {
    const source = getLocalSources().find((s) => s.id === id);
    return request<{ ok: boolean; latencyMs: number; message: string }>('/api/sources/ping', {
      method: 'POST',
      body: JSON.stringify({ source }),
    });
  },

  // 个人曲库：完全保存在用户浏览器本地 localStorage，隐私零泄露
  getLibrary: async () => ({
    favorites: readLS<Track[]>(STORAGE_KEYS.favorites, []),
    recent: readLS<Track[]>(STORAGE_KEYS.recent, []),
    playlists: readLS<UserPlaylist[]>(STORAGE_KEYS.playlists, [
      {
        id: 'pl-chill',
        name: '深夜编码 · Focus',
        description: '安静专注的背景旋律，可随时把喜欢的歌加进来',
        createdAt: Date.now(),
        tracks: [],
      },
    ]),
  }),

  toggleFavorite: async (track: Track) => {
    const favorites = readLS<Track[]>(STORAGE_KEYS.favorites, []);
    const idx = favorites.findIndex((t) => t.id === track.id);
    let liked = false;
    if (idx >= 0) favorites.splice(idx, 1);
    else {
      favorites.unshift(track);
      liked = true;
    }
    writeLS(STORAGE_KEYS.favorites, favorites);
    return { liked, favorites };
  },

  recordRecent: async (track: Track) => {
    const recent = [
      track,
      ...readLS<Track[]>(STORAGE_KEYS.recent, []).filter((t) => t.id !== track.id),
    ].slice(0, 60);
    writeLS(STORAGE_KEYS.recent, recent);
    return { recent };
  },

  createPlaylist: async (name: string, description = '') => {
    const playlists = readLS<UserPlaylist[]>(STORAGE_KEYS.playlists, []);
    const playlist: UserPlaylist = {
      id: `pl-${Date.now()}`,
      name: name.trim() || '未命名歌单',
      description: description.trim(),
      createdAt: Date.now(),
      tracks: [],
    };
    playlists.unshift(playlist);
    writeLS(STORAGE_KEYS.playlists, playlists);
    return { playlist, playlists };
  },

  deletePlaylist: async (id: string) => {
    const playlists = readLS<UserPlaylist[]>(STORAGE_KEYS.playlists, []).filter((p) => p.id !== id);
    writeLS(STORAGE_KEYS.playlists, playlists);
    return { playlists };
  },

  addTrackToPlaylist: async (playlistId: string, track: Track) => {
    const playlists = readLS<UserPlaylist[]>(STORAGE_KEYS.playlists, []);
    const target = playlists.find((p) => p.id === playlistId);
    if (!target) throw new Error('歌单不存在');
    if (!target.tracks.some((t) => t.id === track.id)) {
      target.tracks.unshift(track);
      if (!target.cover && track.cover) target.cover = track.cover;
      writeLS(STORAGE_KEYS.playlists, playlists);
    }
    return { playlist: target, playlists };
  },

  removeTrackFromPlaylist: async (playlistId: string, trackId: string) => {
    const playlists = readLS<UserPlaylist[]>(STORAGE_KEYS.playlists, []);
    const target = playlists.find((p) => p.id === playlistId);
    if (!target) throw new Error('歌单不存在');
    target.tracks = target.tracks.filter((t) => t.id !== trackId);
    writeLS(STORAGE_KEYS.playlists, playlists);
    return { playlist: target, playlists };
  },
};
