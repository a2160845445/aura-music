import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import {
  addTrackToPlaylist,
  createUserPlaylist,
  deleteUserPlaylist,
  loadStore,
  recordRecentTrack,
  removeTrackFromPlaylist,
  saveStore,
  toggleFavoriteTrack,
} from './store.js';
import { aggregateSearch, getAdapter, PROVIDER_ADAPTERS } from './providers/index.js';
import { HubSettings, SourceInstanceConfig, Track } from './types.js';

const app = express();
const PORT = Number(process.env.PORT || 3001);

const ALLOWED_ORIGINS = new Set(
  String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

const SENSITIVE_SETTING_KEYS = new Set([
  'authHeader',
  'apiKey',
  'token',
  'cookie',
  'clientSecret',
]);

const PROXY_AUDIO_HOST_SUFFIXES = ['audius.co', 'archive.org', 'mzstatic.com', 'radio-browser.info'];
const PROXY_IMAGE_HOST_SUFFIXES = ['audius.co', 'archive.org', 'mzstatic.com', 'radio-browser.info'];

function isPrivateHost(hostname: string): boolean {
  const h = (hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '::' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.localhost')
  ) {
    return true;
  }
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return true;
  return false;
}

function isAllowedProxyUrl(rawUrl: string, allowedSuffixes: string[]): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (isPrivateHost(parsed.hostname)) return null;
    const host = parsed.hostname.toLowerCase();
    const ok = allowedSuffixes.some((s) => host === s || host.endsWith(`.${s}`));
    return ok ? parsed : null;
  } catch {
    return null;
  }
}

function sanitizeSourceForClient(src: SourceInstanceConfig): SourceInstanceConfig {
  const cleanSettings: Record<string, string> = {};
  for (const [k, v] of Object.entries(src.settings || {})) {
    cleanSettings[k] = SENSITIVE_SETTING_KEYS.has(k) ? '' : v;
  }
  return { ...src, settings: cleanSettings };
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return callback(null, true);
      if (ALLOWED_ORIGINS.has(origin)) return callback(null, true);
      return callback(null, false);
    },
  })
);
app.use(express.json({ limit: '2mb' }));

// 健康检查
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: 'Aura Music API', version: '2.0.0' });
});

// 获取音源配置、聚合设置与插件 Schema（敏感字段脱敏）
app.get('/api/sources', (_req, res) => {
  const store = loadStore();
  const schemas = Object.values(PROVIDER_ADAPTERS).map((adapter) => ({
    type: adapter.type,
    displayName: adapter.displayName,
    configSchema: adapter.configSchema,
  }));
  res.json({
    sources: store.sources.map(sanitizeSourceForClient),
    schemas,
    hubSettings: store.hubSettings,
  });
});

// 更新聚合去重配置
app.put('/api/hub/settings', (req, res) => {
  const store = loadStore();
  const patch = req.body as Partial<HubSettings>;
  store.hubSettings = {
    ...store.hubSettings,
    ...(typeof patch.deduplicateSearch === 'boolean'
      ? { deduplicateSearch: patch.deduplicateSearch }
      : {}),
  };
  saveStore(store);
  res.json({ hubSettings: store.hubSettings });
});

// 新增自定义音源实例
app.post('/api/sources', (req, res) => {
  const store = loadStore();
  const body = req.body as Partial<SourceInstanceConfig>;
  if (!body.type || !PROVIDER_ADAPTERS[body.type]) {
    res.status(400).json({ error: '无效的音源类型' });
    return;
  }
  const newSource: SourceInstanceConfig = {
    id: body.id || `${body.type}-${Date.now()}`,
    type: body.type,
    name: body.name?.trim() || PROVIDER_ADAPTERS[body.type].displayName,
    badge: body.badge?.trim() || body.type.toUpperCase(),
    color: body.color || '#FA243C',
    description: body.description || '用户自定义音源实例',
    enabled: body.enabled ?? true,
    builtin: false,
    settings: body.settings || {},
  };
  store.sources.push(newSource);
  saveStore(store);
  res.json({ source: sanitizeSourceForClient(newSource), sources: store.sources.map(sanitizeSourceForClient) });
});

// 更新音源实例
app.put('/api/sources/:id', (req, res) => {
  const store = loadStore();
  const target = store.sources.find((s) => s.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: '音源不存在' });
    return;
  }
  const patch = req.body as Partial<SourceInstanceConfig>;
  if (typeof patch.enabled === 'boolean') target.enabled = patch.enabled;
  if (typeof patch.name === 'string' && patch.name.trim()) target.name = patch.name.trim();
  if (typeof patch.badge === 'string' && patch.badge.trim()) target.badge = patch.badge.trim();
  if (typeof patch.color === 'string') target.color = patch.color;
  if (patch.settings && typeof patch.settings === 'object') {
    const mergedSettings = { ...target.settings };
    for (const [k, v] of Object.entries(patch.settings)) {
      if (SENSITIVE_SETTING_KEYS.has(k) && v === '') continue;
      mergedSettings[k] = v;
    }
    target.settings = mergedSettings;
  }
  saveStore(store);
  res.json({ source: sanitizeSourceForClient(target), sources: store.sources.map(sanitizeSourceForClient) });
});

// 删除非内置音源
app.delete('/api/sources/:id', (req, res) => {
  const store = loadStore();
  const idx = store.sources.findIndex((s) => s.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: '音源不存在' });
    return;
  }
  if (store.sources[idx].builtin) {
    res.status(400).json({ error: '内置音源不可删除，仅可停用' });
    return;
  }
  store.sources.splice(idx, 1);
  saveStore(store);
  res.json({ sources: store.sources.map(sanitizeSourceForClient) });
});

// 测试单个音源连通性
app.post('/api/sources/:id/ping', async (req, res) => {
  const store = loadStore();
  const target = store.sources.find((s) => s.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: '音源不存在' });
    return;
  }
  const adapter = getAdapter(target.type);
  const result = await adapter.ping(target);
  res.json(result);
});

// 首页发现推荐（使用合规开放音源）
app.get('/api/discover', async (_req, res) => {
  const store = loadStore();
  const seeds = ['ambient', 'lofi', 'jazz', 'piano', 'electronic', 'classical'];
  const pick = seeds[Math.floor(Math.random() * seeds.length)];
  const result = await aggregateSearch(pick, store.sources, undefined, true);
  res.json({ tracks: result.tracks.slice(0, 18), radios: [], bySource: result.bySource });
});

// 聚合搜索
app.get('/api/search', async (req, res) => {
  const keyword = String(req.query.q || '').trim();
  const sourceId = req.query.sourceId ? String(req.query.sourceId) : undefined;
  const dedupParam = req.query.dedup;
  if (!keyword) {
    res.json({ tracks: [], bySource: {}, deduplicated: false });
    return;
  }
  const store = loadStore();
  const deduplicate =
    dedupParam === '1' || dedupParam === 'true'
      ? true
      : dedupParam === '0' || dedupParam === 'false'
        ? false
        : store.hubSettings.deduplicateSearch;
  const result = await aggregateSearch(keyword, store.sources, sourceId, deduplicate);
  res.json(result);
});

// 解析播放流（仅调用目标音源官方/开放接口，不做跨源绕过或替换）
app.post(['/api/stream', '/api/v1/stream'], async (req, res) => {
  const { sourceId, rawId, extra } = req.body as {
    sourceId: string;
    rawId: string;
    extra?: Record<string, unknown>;
  };
  const store = loadStore();
  const src = store.sources.find((s) => s.id === sourceId);
  if (!src) {
    res.status(404).json({ error: `未找到音源 ${sourceId}` });
    return;
  }
  try {
    const adapter = getAdapter(src.type);
    const stream = await adapter.getStream(rawId, src, extra);
    let finalUrl = stream.url;
    if (stream.useProxy && isAllowedProxyUrl(stream.url, PROXY_AUDIO_HOST_SUFFIXES)) {
      const params = new URLSearchParams({ url: stream.url });
      finalUrl = `/api/proxy/audio?${params.toString()}`;
    }
    res.json({
      url: finalUrl,
      quality: stream.quality,
      format: stream.format,
      resolvedBy: '',
    });
  } catch (err) {
    res.status(502).json({ error: (err as Error).message || '音频流解析失败' });
  }
});

// 获取同步歌词（LRCLIB 开放歌词）
app.post(['/api/lyric', '/api/v1/lyric'], async (req, res) => {
  const { sourceId, rawId, extra } = req.body as {
    sourceId: string;
    rawId: string;
    extra?: Record<string, unknown>;
  };
  const store = loadStore();
  const src = store.sources.find((s) => s.id === sourceId);
  if (!src) {
    res.json({ lrc: '', tlyric: '' });
    return;
  }
  try {
    const adapter = getAdapter(src.type);
    const lyric = await adapter.getLyric(rawId, src, extra);
    res.json(lyric);
  } catch {
    res.json({ lrc: '', tlyric: '' });
  }
});

// 受限音频流代理（白名单 + 禁止私网 IP）
app.get('/api/proxy/audio', async (req, res) => {
  const targetUrl = String(req.query.url || '');
  const parsed = isAllowedProxyUrl(targetUrl, PROXY_AUDIO_HOST_SUFFIXES);
  if (!parsed) {
    res.status(403).send('Forbidden proxy target');
    return;
  }
  try {
    const headers: Record<string, string> = { 'User-Agent': 'AuraMusic/1.0' };
    if (req.headers.range) headers.Range = req.headers.range;
    const upstream = await fetch(parsed.toString(), {
      headers,
      signal: AbortSignal.timeout(20000),
    });
    res.status(upstream.status);
    for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
      const v = upstream.headers.get(h);
      if (v) res.setHeader(h, v);
    }
    if (upstream.body) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      Readable.fromWeb(upstream.body as any).pipe(res);
    } else {
      res.end();
    }
  } catch (err) {
    if (!res.headersSent) res.status(502).send((err as Error).message);
  }
});

// 受限封面图片代理（白名单 + 禁止私网 IP）
app.get('/api/proxy/image', async (req, res) => {
  const targetUrl = String(req.query.url || '');
  const parsed = isAllowedProxyUrl(targetUrl, PROXY_IMAGE_HOST_SUFFIXES);
  if (!parsed) {
    res.status(403).send('Forbidden image target');
    return;
  }
  try {
    const upstream = await fetch(parsed.toString(), {
      headers: { 'User-Agent': 'AuraMusic/1.0' },
      signal: AbortSignal.timeout(10000),
    });
    if (!upstream.ok) {
      res.status(upstream.status).end();
      return;
    }
    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    if (!contentType.toLowerCase().startsWith('image/')) {
      res.status(415).end();
      return;
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.send(buf);
  } catch {
    res.status(502).end();
  }
});

// 本地曲库（收藏、最近播放、自建歌单）
app.get('/api/library', (_req, res) => {
  const store = loadStore();
  res.json({
    favorites: store.favorites,
    recent: store.recent,
    playlists: store.playlists,
  });
});

app.post('/api/library/favorites/toggle', (req, res) => {
  const track = req.body as Track;
  if (!track?.id) {
    res.status(400).json({ error: '缺少曲目信息' });
    return;
  }
  res.json(toggleFavoriteTrack(track));
});

app.post('/api/library/recent', (req, res) => {
  const track = req.body as Track;
  if (!track?.id) {
    res.status(400).json({ error: '缺少曲目信息' });
    return;
  }
  res.json({ recent: recordRecentTrack(track) });
});

app.post('/api/library/playlists', (req, res) => {
  const { name, description } = req.body as { name: string; description?: string };
  const playlist = createUserPlaylist(name, description);
  res.json({ playlist, playlists: loadStore().playlists });
});

app.delete('/api/library/playlists/:id', (req, res) => {
  const playlists = deleteUserPlaylist(req.params.id);
  res.json({ playlists });
});

app.post('/api/library/playlists/:id/tracks', (req, res) => {
  const track = req.body as Track;
  const playlist = addTrackToPlaylist(req.params.id, track);
  if (!playlist) {
    res.status(404).json({ error: '歌单不存在' });
    return;
  }
  res.json({ playlist, playlists: loadStore().playlists });
});

app.delete('/api/library/playlists/:id/tracks/:trackId', (req, res) => {
  const playlist = removeTrackFromPlaylist(req.params.id, decodeURIComponent(req.params.trackId));
  if (!playlist) {
    res.status(404).json({ error: '歌单不存在' });
    return;
  }
  res.json({ playlist, playlists: loadStore().playlists });
});

// 生产环境托管构建产物
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, '127.0.0.1', () => {
  console.log(`\x1b[36m[Aura Music API]\x1b[0m 运行在 http://127.0.0.1:${PORT}`);
});
