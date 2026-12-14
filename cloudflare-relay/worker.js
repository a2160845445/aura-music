import {
  assertSafeProxyUrl,
  buildCorsHeaders,
  checkRateLimit,
  signResource,
  verifyResource,
} from './security.js';

/**
 * Aura Music 合规开放音源 Cloudflare Worker
 * - 静态网站托管 (env.ASSETS -> Apple Music 风格 React SPA)
 * - 合法开放音源聚合 API：Audius / Internet Archive / Radio Browser / Apple iTunes 官方试听 / 自定义 HTTP JSON
 * - 开放歌词查询：LRCLIB
 * - 受限防 SSRF 音频/封面代理 (/api/proxy/audio, /api/proxy/image)
 */

const UA = 'AuraMusic/2.0 (+https://github.com/a2160845445/aura-music)';

const METADATA_PRIORITY = {
  audius: 90,
  'internet-archive': 80,
  'radio-browser': 70,
  'custom-json': 60,
  itunes: 40,
};

function jsonResp(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

function normalizeKey(str = '') {
  return str
    .toLowerCase()
    .replace(/[\(（\[【].*?[\)）\]】]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
}

function shuffleArray(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ==================== LRCLIB 开放歌词 ==================== */
async function fetchFallbackLyric(title, artist) {
  const cleanTitle = (title || '').replace(/[\(（\[【].*?[\)）\]】]/g, '').trim();
  const cleanArtist = (artist || '').split(/[,/&、]/)[0]?.trim() || '';
  if (!cleanTitle) return { lrc: '' };
  try {
    const params = new URLSearchParams({
      track_name: cleanTitle,
      ...(cleanArtist ? { artist_name: cleanArtist } : {}),
    });
    const res = await fetch(`https://lrclib.net/api/search?${params.toString()}`, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { lrc: '' };
    const list = await res.json();
    const hit =
      list.find((item) => item.syncedLyrics && item.syncedLyrics.trim()) ||
      list.find((item) => item.plainLyrics && item.plainLyrics.trim());
    return { lrc: hit?.syncedLyrics || hit?.plainLyrics || '' };
  } catch {
    return { lrc: '' };
  }
}

/* ==================== 1. Audius 开放音乐 ==================== */
const AUDIUS_FALLBACK_NODES = [
  'https://api.audius.co',
  'https://discoveryprovider.audius.co',
  'https://discoveryprovider2.audius.co',
  'https://discoveryprovider3.audius.co',
];

let cachedAudiusNode = '';
let cachedAudiusAt = 0;

async function getAudiusHost() {
  if (cachedAudiusNode && Date.now() - cachedAudiusAt < 10 * 60 * 1000) {
    return cachedAudiusNode;
  }
  try {
    const res = await fetch('https://api.audius.co', { signal: AbortSignal.timeout(3500) });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.data) && json.data.length > 0) {
        cachedAudiusNode = json.data[Math.floor(Math.random() * Math.min(5, json.data.length))];
        cachedAudiusAt = Date.now();
        return cachedAudiusNode;
      }
    }
  } catch {
    // fallback below
  }
  cachedAudiusNode = AUDIUS_FALLBACK_NODES[1];
  cachedAudiusAt = Date.now();
  return cachedAudiusNode;
}

async function searchAudius(keyword, src, limit = 20, page = 1) {
  const host = await getAudiusHost();
  const offset = Math.max(0, (Math.max(1, page) - 1) * limit);
  const url = `${host}/v1/tracks/search?query=${encodeURIComponent(keyword)}&app_name=AuraMusic&limit=${limit}&offset=${offset}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': UA },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Audius HTTP ${res.status}`);
  const data = await res.json();
  return (data?.data || [])
    .filter((t) => t.id && t.title && t.is_streamable !== false)
    .map((t) => {
      const cover = t.artwork?.['480x480'] || t.artwork?.['1000x1000'] || t.artwork?.['150x150'] || '';
      const handle = t.user?.handle || '';
      const permalink = t.permalink
        ? `https://audius.co${t.permalink}`
        : handle
          ? `https://audius.co/${encodeURIComponent(handle)}`
          : 'https://audius.co';
      return {
        id: `${src.id}:${t.id}`,
        rawId: String(t.id),
        sourceId: src.id,
        sourceName: src.name,
        title: t.title,
        artist: t.user?.name || handle || 'Audius 音乐人',
        album: t.mood || t.genre || 'Audius 独立音乐',
        cover,
        duration: Number(t.duration || 0),
        quality: 'Audius · 完整版',
        extra: {
          host,
          title: t.title,
          artist: t.user?.name || handle || '',
          sourceUrl: permalink,
          attribution: `音乐人：${t.user?.name || handle || 'Audius'} · 来源：Audius`,
        },
      };
    });
}

async function getAudiusStream(rawId, extra) {
  const host = (typeof extra?.host === 'string' && extra.host) || (await getAudiusHost());
  return {
    url: `${host}/v1/tracks/${encodeURIComponent(rawId)}/stream?app_name=AuraMusic`,
    quality: 'Audius · 320kbps MP3',
    format: 'mp3',
  };
}

/* ==================== 2. Internet Archive 开放音频 ==================== */
async function searchInternetArchive(keyword, src, limit = 20, page = 1) {
  const collection = (src.settings?.collection || '').trim();
  const q = collection
    ? `(${keyword}) AND mediatype:audio AND collection:${collection}`
    : `(${keyword}) AND mediatype:audio`;
  const params = new URLSearchParams({
    q,
    'fl[]': 'identifier,title,creator,downloads',
    'sort[]': 'downloads desc',
    rows: String(Math.min(Math.max(limit, 1), 30)),
    page: String(Math.max(1, page)),
    output: 'json',
  });
  const res = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`Internet Archive HTTP ${res.status}`);
  const data = await res.json();
  const docs = data?.response?.docs || [];
  return docs
    .filter((d) => d.identifier && d.title)
    .map((d) => {
      const id = String(d.identifier);
      const creator = Array.isArray(d.creator) ? d.creator.join(', ') : d.creator || 'Internet Archive';
      return {
        id: `${src.id}:${id}`,
        rawId: id,
        sourceId: src.id,
        sourceName: src.name,
        title: String(d.title),
        artist: String(creator),
        album: 'Internet Archive 开放音频',
        cover: `https://archive.org/services/img/${encodeURIComponent(id)}`,
        duration: 0,
        quality: '开放音频 · 完整版',
        extra: {
          title: String(d.title),
          artist: String(creator),
          sourceUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
          attribution: `来源：Internet Archive`,
        },
      };
    });
}

async function getInternetArchiveStream(rawId) {
  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(rawId)}`, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`Internet Archive 元数据获取失败 (${res.status})`);
  const data = await res.json();
  const files = data?.files || [];
  const audioFile =
    files.find((f) => /\.(mp3|m4a|ogg|flac|wav)$/i.test(f.name || '')) ||
    files.find((f) => /mp3|ogg|flac|aac/i.test(f.format || ''));
  if (!audioFile?.name) throw new Error('该条目未找到可直接播放的音频文件');
  const ext = (audioFile.name.split('.').pop() || 'mp3').toLowerCase();
  return {
    url: `https://archive.org/download/${encodeURIComponent(rawId)}/${encodeURIComponent(audioFile.name)}`,
    quality: 'Internet Archive 开放音频',
    format: ext,
  };
}

/* ==================== 3. Radio Browser 全球开放网络电台 ==================== */
const RADIO_BROWSER_BASES = [
  'https://de1.api.radio-browser.info',
  'https://fr1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
];

async function fetchRadioBrowser(path) {
  let lastErr = null;
  for (const base of RADIO_BROWSER_BASES) {
    try {
      const res = await fetch(`${base}${path}`, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) return await res.json();
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Radio Browser 服务暂时不可用');
}

function mapRadioStations(list, src) {
  return (list || [])
    .filter((s) => s.stationuuid && (s.url_resolved || s.url))
    .map((s) => {
      const streamUrl = s.url_resolved || s.url || '';
      const country = s.country || '全球电台';
      const bitrate = s.bitrate ? `${s.bitrate}kbps` : '直播流';
      const tags = (s.tags || '网络广播电台')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 2)
        .join(' · ');
      return {
        id: `${src.id}:${s.stationuuid}`,
        rawId: String(s.stationuuid),
        sourceId: src.id,
        sourceName: src.name,
        title: String(s.name || '未命名电台').trim(),
        artist: country,
        album: tags || '全球开放网络电台',
        cover: s.favicon && /^https?:\/\//i.test(s.favicon) ? s.favicon : '',
        duration: 0,
        playUrl: streamUrl,
        quality: `${s.codec || '直播'} · ${bitrate}`,
        extra: {
          streamUrl,
          isLive: true,
          title: String(s.name || '').trim(),
          artist: country,
          sourceUrl:
            s.homepage && /^https?:\/\//i.test(s.homepage)
              ? s.homepage
              : `https://www.radio-browser.info/history/${encodeURIComponent(s.stationuuid)}`,
          attribution: `电台目录：Radio Browser`,
        },
      };
    });
}

async function searchRadioBrowser(keyword, src, limit = 20, page = 1) {
  const offset = Math.max(0, (Math.max(1, page) - 1) * limit);
  const path = `/json/stations/search?name=${encodeURIComponent(keyword)}&hidebroken=true&order=clickcount&reverse=true&limit=${limit}&offset=${offset}`;
  const list = await fetchRadioBrowser(path);
  return mapRadioStations(list, src);
}

/* ==================== 4. Apple / iTunes Search API（官方 30 秒试听） ==================== */
async function searchItunes(keyword, src, limit = 20, page = 1) {
  const country = (src.settings?.country || 'US').trim() || 'US';
  const offset = Math.max(0, (Math.max(1, page) - 1) * limit);
  const params = new URLSearchParams({
    term: keyword,
    media: 'music',
    entity: 'song',
    limit: String(Math.min(limit, 30)),
    offset: String(offset),
    country,
  });
  const res = await fetch(`https://itunes.apple.com/search?${params.toString()}`, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`Apple iTunes HTTP ${res.status}`);
  const data = await res.json();
  return (data?.results || [])
    .filter((item) => item.trackId && item.previewUrl)
    .map((item) => ({
      id: `${src.id}:${item.trackId}`,
      rawId: String(item.trackId),
      sourceId: src.id,
      sourceName: src.name,
      title: item.trackName || '未知曲目',
      artist: item.artistName || '未知艺人',
      album: item.collectionName || '单曲',
      cover: (item.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
      duration: 30,
      playUrl: item.previewUrl,
      quality: 'Apple 官方 30 秒试听',
      extra: {
        previewUrl: item.previewUrl,
        title: item.trackName,
        artist: item.artistName,
        sourceUrl: item.trackViewUrl || 'https://music.apple.com',
        attribution: '30 秒官方试听 · 来源：Apple Music',
      },
    }));
}

/* ==================== 5. 自定义 HTTP JSON 接口 ==================== */
async function searchCustomJson(keyword, src, limit = 20) {
  const searchUrl = (src.settings?.searchUrl || '').trim();
  if (!searchUrl) throw new Error('未配置自定义搜索接口 URL');
  const target = searchUrl.replaceAll('{q}', encodeURIComponent(keyword)).replaceAll('{limit}', String(limit));
  assertSafeProxyUrl(target, 'audio', true);
  const headers = { 'User-Agent': UA };
  if (src.settings?.authHeader) headers.Authorization = src.settings.authHeader;
  const res = await fetch(target, { headers, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`自定义接口 HTTP ${res.status}`);
  const data = await res.json();
  const list = Array.isArray(data) ? data : data?.tracks || data?.data || [];
  return list.slice(0, limit).map((item, idx) => ({
    id: `${src.id}:${item.id || idx}`,
    rawId: String(item.id || idx),
    sourceId: src.id,
    sourceName: src.name,
    title: item.title || item.name || '未知曲目',
    artist: item.artist || item.author || '未知艺人',
    album: item.album || '自定义曲库',
    cover: item.cover || item.pic || '',
    duration: Number(item.duration || 0),
    playUrl: item.url || item.playUrl || '',
    quality: item.quality || '自定义音源',
    extra: {
      playUrl: item.url || item.playUrl || '',
      lyric: item.lyric || item.lrc || '',
      title: item.title || item.name || '',
      artist: item.artist || item.author || '',
    },
  }));
}

/* ==================== 统一路由分发 ==================== */
async function runSourceSearch(src, keyword, limit = 20, page = 1) {
  switch (src.type) {
    case 'audius':
      return searchAudius(keyword, src, limit, page);
    case 'internet-archive':
      return searchInternetArchive(keyword, src, limit, page);
    case 'radio-browser':
      return searchRadioBrowser(keyword, src, limit, page);
    case 'itunes':
      return searchItunes(keyword, src, limit, page);
    case 'custom-json':
      return searchCustomJson(keyword, src, limit);
    default:
      return [];
  }
}

async function runSourceStream(src, rawId, extra, env) {
  switch (src.type) {
    case 'audius':
      return getAudiusStream(rawId, extra);
    case 'internet-archive':
      return getInternetArchiveStream(rawId);
    case 'radio-browser': {
      const streamUrl = typeof extra?.streamUrl === 'string' ? extra.streamUrl : '';
      if (!streamUrl) throw new Error('缺少电台直播流地址');
      if (streamUrl.startsWith('http://')) {
        const { exp, sig } = await signResource(`audio:${streamUrl}`, env, 7200);
        const params = new URLSearchParams({ url: streamUrl, exp, sig });
        return {
          url: `/api/proxy/audio?${params.toString()}`,
          quality: '实时网络电台（HTTPS 代理）',
          format: 'mp3',
        };
      }
      return { url: streamUrl, quality: '实时网络电台', format: 'mp3' };
    }
    case 'itunes': {
      const previewUrl = typeof extra?.previewUrl === 'string' ? extra.previewUrl : '';
      if (!previewUrl) throw new Error('缺少官方试听链接');
      return { url: previewUrl, quality: 'Apple 官方 30 秒试听', format: 'm4a' };
    }
    case 'custom-json': {
      const direct = typeof extra?.playUrl === 'string' ? extra.playUrl : '';
      if (direct) return { url: direct, quality: '自定义音源', format: 'mp3' };
      const streamTpl = (src.settings?.streamUrl || '').trim();
      if (!streamTpl) throw new Error('未配置自定义播放流接口');
      const target = streamTpl.replaceAll('{id}', encodeURIComponent(rawId));
      assertSafeProxyUrl(target, 'audio', true);
      const headers = { 'User-Agent': UA };
      if (src.settings?.authHeader) headers.Authorization = src.settings.authHeader;
      const res = await fetch(target, { headers, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`自定义流接口 HTTP ${res.status}`);
      const data = await res.json();
      if (!data?.url) throw new Error('自定义流接口未返回 url');
      return { url: data.url, quality: data.quality || '自定义音源', format: data.format || 'mp3' };
    }
    default:
      throw new Error(`不支持的音源类型: ${src.type}`);
  }
}

async function runSourcePing(src) {
  const start = Date.now();
  try {
    switch (src.type) {
      case 'audius': {
        const host = await getAudiusHost();
        const res = await fetch(`${host}/v1/tracks/trending?app_name=AuraMusic&limit=1`, {
          signal: AbortSignal.timeout(5000),
        });
        return { ok: res.ok, latencyMs: Date.now() - start, message: res.ok ? `Audius 节点连接正常` : `HTTP ${res.status}` };
      }
      case 'internet-archive': {
        const res = await fetch('https://archive.org/advancedsearch.php?q=mediatype:audio&rows=1&output=json', {
          signal: AbortSignal.timeout(6000),
        });
        return { ok: res.ok, latencyMs: Date.now() - start, message: res.ok ? 'Internet Archive 开放库连接正常' : `HTTP ${res.status}` };
      }
      case 'radio-browser': {
        await fetchRadioBrowser('/json/stats');
        return { ok: true, latencyMs: Date.now() - start, message: 'Radio Browser 全球电台目录连接正常' };
      }
      case 'itunes': {
        const res = await fetch('https://itunes.apple.com/search?term=piano&limit=1', {
          signal: AbortSignal.timeout(5000),
        });
        return { ok: res.ok, latencyMs: Date.now() - start, message: res.ok ? 'Apple iTunes 官方 API 连接正常' : `HTTP ${res.status}` };
      }
      case 'custom-json': {
        const u = (src.settings?.searchUrl || '').replaceAll('{q}', 'test').replaceAll('{limit}', '1');
        if (!u) return { ok: false, latencyMs: 0, message: '未填写搜索接口 URL' };
        assertSafeProxyUrl(u, 'audio', true);
        const res = await fetch(u, { signal: AbortSignal.timeout(5000) });
        return { ok: res.ok, latencyMs: Date.now() - start, message: res.ok ? '自定义接口连接正常' : `HTTP ${res.status}` };
      }
      default:
        return { ok: false, latencyMs: 0, message: '未知音源类型' };
    }
  } catch (err) {
    return { ok: false, latencyMs: Date.now() - start, message: err?.message || '连接超时' };
  }
}

/* ==================== 首页动态发现推荐（100% 合规开放源） ==================== */
const DISCOVER_SEEDS = [
  'lofi',
  'ambient',
  'chillhop',
  'synthwave',
  'piano',
  'jazz',
  'electronic',
  'acoustic',
  'indie',
  'classical',
  'house',
  'soundtrack',
];

const RADIO_GENRES = [
  { tag: 'lofi', label: '轻音乐 / Lo-Fi' },
  { tag: 'jazz', label: '爵士电台' },
  { tag: 'classical', label: '古典音乐' },
  { tag: 'ambient', label: '氛围助眠' },
  { tag: 'chillout', label: '放松疗愈' },
  { tag: 'pop', label: '流行金曲' },
  { tag: 'electronic', label: '电子节拍' },
  { tag: 'piano', label: '钢琴纯音' },
];

async function handleDiscover(request) {
  let body = {};
  if (request.method === 'POST') {
    body = await request.json().catch(() => ({}));
  }
  const excludeIds = new Set(Array.isArray(body.excludeIds) ? body.excludeIds : []);
  const excludeRadioGenre = typeof body.excludeRadioGenre === 'string' ? body.excludeRadioGenre : '';

  const audiusSrc = {
    id: 'audius',
    type: 'audius',
    name: 'Audius 独立音乐',
    badge: 'Audius',
    settings: {},
  };
  const iaSrc = {
    id: 'internet-archive',
    type: 'internet-archive',
    name: 'Internet Archive 开放音频',
    badge: 'IA 开放库',
    settings: {},
  };
  const radioSrc = {
    id: 'radio-browser',
    type: 'radio-browser',
    name: '全球开放网络电台',
    badge: '网络电台',
    settings: {},
  };

  const pickedSeeds = shuffleArray(DISCOVER_SEEDS).slice(0, 2);
  const radioCandidates = RADIO_GENRES.filter((g) => g.label !== excludeRadioGenre);
  const pickedRadio = radioCandidates[Math.floor(Math.random() * radioCandidates.length)] || RADIO_GENRES[0];

  const [audiusTracks, iaTracks, radioList] = await Promise.all([
    searchAudius(pickedSeeds[0], audiusSrc, 14, 1).catch(() => []),
    searchInternetArchive(pickedSeeds[1], iaSrc, 8, 1).catch(() => []),
    fetchRadioBrowser(
      `/json/stations/bytag/${encodeURIComponent(pickedRadio.tag)}?hidebroken=true&order=clickcount&reverse=true&limit=10`
    )
      .then((list) => mapRadioStations(list, radioSrc))
      .catch(() => []),
  ]);

  const combined = shuffleArray([...audiusTracks, ...iaTracks]).filter((t) => !excludeIds.has(t.id));
  return jsonResp(
    {
      tracks: combined.slice(0, 18),
      radios: radioList.slice(0, 8),
      radioGenre: pickedRadio.label,
    },
    200,
    { 'Cache-Control': 'no-store' }
  );
}

/* ==================== Worker 主入口 ==================== */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = buildCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const withCors = (resp) => {
      const headers = new Headers(resp.headers);
      for (const [k, v] of Object.entries(cors)) headers.set(k, v);
      return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers });
    };

    try {
      // 健康检查
      if (url.pathname === '/health' || url.pathname === '/api/health') {
        return withCors(jsonResp({ ok: true, name: 'Aura Music Open API', version: '2.0.0' }));
      }

      // 首页发现
      if (url.pathname === '/api/discover') {
        if (!checkRateLimit(request, 'discover', 45, 60000)) {
          return withCors(jsonResp({ error: '请求过于频繁，请稍后再试' }, 429));
        }
        return withCors(await handleDiscover(request));
      }

      // 聚合搜索
      if (url.pathname === '/api/search' && request.method === 'POST') {
        if (!checkRateLimit(request, 'search', 60, 60000)) {
          return withCors(jsonResp({ error: '搜索过于频繁，请稍后再试' }, 429));
        }
        const body = await request.json().catch(() => ({}));
        const keyword = String(body.keyword || '').trim();
        const sources = Array.isArray(body.sources) ? body.sources : [];
        const targetSourceId = body.sourceId || 'all';
        const deduplicate = Boolean(body.deduplicate);
        const page = Math.max(1, Number(body.page || 1));
        const limit = Math.min(30, Math.max(1, Number(body.limit || 20)));

        if (!keyword) {
          return withCors(jsonResp({ tracks: [], bySource: {}, deduplicated: false }));
        }

        const active = sources.filter((s) =>
          targetSourceId && targetSourceId !== 'all' ? s.id === targetSourceId : s.enabled
        );
        const bySource = {};
        const settled = await Promise.all(
          active.map(async (src) => {
            const start = Date.now();
            try {
              const tracks = await runSourceSearch(src, keyword, limit, page);
              bySource[src.id] = { count: tracks.length, latencyMs: Date.now() - start };
              return tracks;
            } catch (err) {
              bySource[src.id] = {
                count: 0,
                latencyMs: Date.now() - start,
                error: err?.message || '搜索失败',
              };
              return [];
            }
          })
        );

        const merged = [];
        const maxLen = Math.max(0, ...settled.map((l) => l.length));
        for (let i = 0; i < maxLen; i++) {
          for (const list of settled) {
            if (list[i]) merged.push(list[i]);
          }
        }

        const shouldDedup = deduplicate && (!targetSourceId || targetSourceId === 'all');
        if (!shouldDedup) {
          return withCors(jsonResp({ tracks: merged, bySource, deduplicated: false }));
        }

        const typeMap = new Map(sources.map((s) => [s.id, s.type]));
        const dedupMap = new Map();
        for (const t of merged) {
          const mainArtist = (t.artist || '').split(/[/,&、]/)[0] || '';
          const key = `${normalizeKey(t.title)}::${normalizeKey(mainArtist)}`;
          if (!key || key === '::') {
            dedupMap.set(t.id, t);
            continue;
          }
          const existing = dedupMap.get(key);
          if (!existing) {
            dedupMap.set(key, t);
          } else {
            const oldScore = (METADATA_PRIORITY[typeMap.get(existing.sourceId)] || 0) + (existing.cover ? 10 : 0);
            const newScore = (METADATA_PRIORITY[typeMap.get(t.sourceId)] || 0) + (t.cover ? 10 : 0);
            if (newScore > oldScore) dedupMap.set(key, t);
          }
        }

        return withCors(jsonResp({ tracks: Array.from(dedupMap.values()), bySource, deduplicated: true }));
      }

      // 解析播放流（仅调用目标合规音源，不做跨源绕过）
      if (url.pathname === '/api/stream' && request.method === 'POST') {
        if (!checkRateLimit(request, 'stream', 90, 60000)) {
          return withCors(jsonResp({ error: '请求过于频繁，请稍后再试' }, 429));
        }
        const body = await request.json().catch(() => ({}));
        const src = body.source;
        if (!src?.type) return withCors(jsonResp({ error: '缺少音源配置' }, 400));
        const stream = await runSourceStream(src, String(body.rawId || ''), body.extra || {}, env);
        return withCors(jsonResp(stream));
      }

      // 开放歌词（LRCLIB）
      if (url.pathname === '/api/lyric' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const extra = body.extra || {};
        if (typeof extra.lyric === 'string' && extra.lyric.trim()) {
          return withCors(jsonResp({ lrc: extra.lyric }));
        }
        const title = body.title || extra.title || '';
        const artist = body.artist || extra.artist || '';
        const lyric = await fetchFallbackLyric(title, artist);
        return withCors(jsonResp(lyric));
      }

      // 音源连通性测速
      if (url.pathname === '/api/sources/ping' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const src = body.source;
        if (!src?.type) return withCors(jsonResp({ ok: false, latencyMs: 0, message: '缺少音源配置' }, 400));
        return withCors(jsonResp(await runSourcePing(src)));
      }

      // 受限音频流代理（白名单或短期 HMAC 签名 + 禁私网）
      if (url.pathname === '/api/proxy/audio') {
        if (!checkRateLimit(request, 'proxy-audio', 120, 60000)) {
          return withCors(new Response('Too Many Requests', { status: 429 }));
        }
        const target = url.searchParams.get('url') || '';
        const exp = url.searchParams.get('exp') || '';
        const sig = url.searchParams.get('sig') || '';
        const isSigned = await verifyResource(`audio:${target}`, exp, sig, env);
        let parsed;
        try {
          parsed = assertSafeProxyUrl(target, 'audio', isSigned);
        } catch (err) {
          return withCors(new Response(err.message, { status: 403 }));
        }
        const reqHeaders = new Headers({ 'User-Agent': UA });
        const range = request.headers.get('Range');
        if (range) reqHeaders.set('Range', range);
        const upstream = await fetch(parsed.toString(), {
          headers: reqHeaders,
          redirect: 'follow',
          signal: AbortSignal.timeout(20000),
        });
        const respHeaders = new Headers();
        for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
          const v = upstream.headers.get(h);
          if (v) respHeaders.set(h, v);
        }
        return withCors(new Response(upstream.body, { status: upstream.status, headers: respHeaders }));
      }

      // 受限封面图片代理（严格域名白名单 + image/* 校验 + 禁私网）
      if (url.pathname === '/api/proxy/image') {
        if (!checkRateLimit(request, 'proxy-image', 180, 60000)) {
          return withCors(new Response('Too Many Requests', { status: 429 }));
        }
        const target = url.searchParams.get('url') || '';
        let parsed;
        try {
          parsed = assertSafeProxyUrl(target, 'image', false);
        } catch (err) {
          return withCors(new Response(err.message, { status: 403 }));
        }
        const upstream = await fetch(parsed.toString(), {
          headers: { 'User-Agent': UA },
          signal: AbortSignal.timeout(10000),
        });
        if (!upstream.ok) return withCors(new Response(null, { status: upstream.status }));
        const ct = upstream.headers.get('content-type') || 'image/jpeg';
        if (!ct.toLowerCase().startsWith('image/')) {
          return withCors(new Response('Unsupported Media Type', { status: 415 }));
        }
        return withCors(
          new Response(upstream.body, {
            status: 200,
            headers: {
              'Content-Type': ct,
              'Cache-Control': 'public, max-age=86400',
            },
          })
        );
      }

      // 静态站点托管 (React SPA)
      if (env?.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return withCors(new Response('Not Found', { status: 404 }));
    } catch (err) {
      return withCors(jsonResp({ error: err?.message || '服务内部错误' }, 500));
    }
  },
};
