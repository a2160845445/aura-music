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
  sourceUrl?: string;
  lyricUrl?: string;
  localLrc?: string;
  extra?: Record<string, unknown>;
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

export interface SourceSchema {
  type: SourceInstanceConfig['type'];
  displayName: string;
  configSchema: SourceConfigField[];
}

export interface SourceInstanceConfig {
  id: string;
  type:
    | 'audius'
    | 'internet-archive'
    | 'radio-browser'
    | 'itunes'
    | 'custom-json';
  name: string;
  badge: string;
  color: string;
  description: string;
  enabled: boolean;
  builtin?: boolean;
  settings: Record<string, string>;
}

export interface HubSettings {
  deduplicateSearch: boolean;
}

export interface UserPlaylist {
  id: string;
  name: string;
  description?: string;
  cover?: string;
  createdAt: number;
  tracks: Track[];
  trackCount?: number;
}

export type ThemeMode = 'system' | 'light' | 'dark';
export type RepeatMode = 'off' | 'all' | 'one';
export type NavTab =
  | 'discover'
  | 'search'
  | 'favorites'
  | 'recent'
  | 'local'
  | 'sources'
  | `playlist:${string}`;
