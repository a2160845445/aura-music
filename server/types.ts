export interface Track {
  id: string;
  rawId: string;
  sourceId: string;
  sourceName: string;
  title: string;
  artist: string;
  album: string;
  cover: string;
  duration: number;
  playUrl?: string;
  quality?: string;
  lyricUrl?: string;
  extra?: Record<string, unknown>;
}

export interface StreamResult {
  url: string;
  quality: string;
  format: string;
  headers?: Record<string, string>;
  useProxy?: boolean;
}

export interface LyricResult {
  lrc: string;
  tlyric?: string;
}

export interface SourceConfigField {
  key: string;
  label: string;
  type: 'text' | 'password' | 'select';
  placeholder?: string;
  description?: string;
  options?: { label: string; value: string }[];
  defaultValue?: string;
}

export interface SourceInstanceConfig {
  id: string;
  type: 'audius' | 'internet-archive' | 'radio-browser' | 'itunes' | 'custom-json';
  name: string;
  badge: string;
  color: string;
  description: string;
  enabled: boolean;
  builtin?: boolean;
  settings: Record<string, string>;
}

export interface UserPlaylist {
  id: string;
  name: string;
  description?: string;
  cover?: string;
  createdAt: number;
  tracks: Track[];
}

export interface HubSettings {
  deduplicateSearch: boolean;
}

export interface AppStoreData {
  sources: SourceInstanceConfig[];
  hubSettings: HubSettings;
  favorites: Track[];
  recent: Track[];
  playlists: UserPlaylist[];
}

export interface MusicProviderAdapter {
  type: SourceInstanceConfig['type'];
  displayName: string;
  configSchema: SourceConfigField[];
  search(
    keyword: string,
    config: SourceInstanceConfig,
    limit?: number
  ): Promise<Track[]>;
  getStream(
    rawId: string,
    config: SourceInstanceConfig,
    extra?: Record<string, unknown>
  ): Promise<StreamResult>;
  getLyric(
    rawId: string,
    config: SourceInstanceConfig,
    extra?: Record<string, unknown>
  ): Promise<LyricResult>;
  getHotTracks?(config: SourceInstanceConfig): Promise<Track[]>;
  ping(config: SourceInstanceConfig): Promise<{ ok: boolean; latencyMs: number; message: string }>;
}
