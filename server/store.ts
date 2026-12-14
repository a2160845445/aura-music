import fs from 'node:fs';
import path from 'node:path';
import { AppStoreData, HubSettings, SourceInstanceConfig, Track, UserPlaylist } from './types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const ALLOWED_SOURCE_TYPES = new Set<SourceInstanceConfig['type']>([
  'audius',
  'internet-archive',
  'radio-browser',
  'itunes',
  'custom-json',
]);

export const DEFAULT_HUB_SETTINGS: HubSettings = {
  deduplicateSearch: true,
};

export const DEFAULT_SOURCES: SourceInstanceConfig[] = [
  {
    id: 'audius',
    type: 'audius',
    name: 'Audius 独立音乐',
    badge: 'Audius',
    color: '#CC0FE0',
    description: '去中心化开放音乐平台，官方免费 API，完整播放独立音乐人作品（界面自动署名艺人并提供来源外链）。',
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
    description: '非营利数字图书馆开放音频与公有领域/CC 授权录音，官方 API 完整播放。',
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
    description: '基于 Radio Browser 开放社区目录，聚合全球数万个免费公开直播电台。',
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
    description: '官方公开曲库检索，提供高清专辑封面与 30 秒官方试听（仅用于推广，支持跳转 Apple Music）。',
    enabled: true,
    builtin: true,
    settings: {
      country: 'US',
    },
  },
];

const DEFAULT_DATA: AppStoreData = {
  sources: DEFAULT_SOURCES,
  hubSettings: DEFAULT_HUB_SETTINGS,
  favorites: [],
  recent: [],
  playlists: [
    {
      id: 'pl-chill',
      name: '深夜循环',
      description: '适合专注与独处的柔和旋律',
      createdAt: Date.now(),
      tracks: [],
    },
  ],
};

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadStore(): AppStoreData {
  ensureDir();
  if (!fs.existsSync(STORE_PATH)) {
    saveStore(DEFAULT_DATA);
    return structuredClone(DEFAULT_DATA);
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppStoreData>;
    const existingSources = Array.isArray(parsed.sources)
      ? parsed.sources.filter((s) => ALLOWED_SOURCE_TYPES.has(s.type))
      : structuredClone(DEFAULT_SOURCES);
    for (const def of DEFAULT_SOURCES) {
      if (!existingSources.some((s) => s.id === def.id)) {
        existingSources.push(structuredClone(def));
      }
    }
    return {
      sources: existingSources,
      hubSettings: {
        ...DEFAULT_HUB_SETTINGS,
        ...(typeof parsed.hubSettings?.deduplicateSearch === 'boolean'
          ? { deduplicateSearch: parsed.hubSettings.deduplicateSearch }
          : {}),
      },
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      recent: Array.isArray(parsed.recent) ? parsed.recent : [],
      playlists: Array.isArray(parsed.playlists)
        ? parsed.playlists
        : structuredClone(DEFAULT_DATA.playlists),
    };
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

export function saveStore(data: AppStoreData) {
  ensureDir();
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

export function toggleFavoriteTrack(track: Track): { liked: boolean; favorites: Track[] } {
  const store = loadStore();
  const idx = store.favorites.findIndex((t) => t.id === track.id);
  let liked = false;
  if (idx >= 0) {
    store.favorites.splice(idx, 1);
  } else {
    store.favorites.unshift(track);
    liked = true;
  }
  saveStore(store);
  return { liked, favorites: store.favorites };
}

export function recordRecentTrack(track: Track): Track[] {
  const store = loadStore();
  store.recent = [track, ...store.recent.filter((t) => t.id !== track.id)].slice(0, 60);
  saveStore(store);
  return store.recent;
}

export function createUserPlaylist(name: string, description = ''): UserPlaylist {
  const store = loadStore();
  const playlist: UserPlaylist = {
    id: `pl-${Date.now()}`,
    name: name.trim() || '未命名歌单',
    description: description.trim(),
    createdAt: Date.now(),
    tracks: [],
  };
  store.playlists.unshift(playlist);
  saveStore(store);
  return playlist;
}

export function deleteUserPlaylist(id: string): UserPlaylist[] {
  const store = loadStore();
  store.playlists = store.playlists.filter((p) => p.id !== id);
  saveStore(store);
  return store.playlists;
}

export function addTrackToPlaylist(playlistId: string, track: Track): UserPlaylist | null {
  const store = loadStore();
  const target = store.playlists.find((p) => p.id === playlistId);
  if (!target) return null;
  if (!target.tracks.some((t) => t.id === track.id)) {
    target.tracks.unshift(track);
    if (!target.cover && track.cover) {
      target.cover = track.cover;
    }
    saveStore(store);
  }
  return target;
}

export function removeTrackFromPlaylist(playlistId: string, trackId: string): UserPlaylist | null {
  const store = loadStore();
  const target = store.playlists.find((p) => p.id === playlistId);
  if (!target) return null;
  target.tracks = target.tracks.filter((t) => t.id !== trackId);
  saveStore(store);
  return target;
}
