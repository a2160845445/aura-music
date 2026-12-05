/**
 * Aura Music 边缘安全模块
 * - 严格 CORS 域名白名单
 * - SSRF 防护（拦截私网/回环/元数据 IP）与合规开放源域名白名单
 * - HMAC-SHA256 短期签名（保护动态电台代理流，杜绝开放代理与盗链）
 * - 基于 IP 的轻量滑动窗口限速
 */

const DEFAULT_ALLOWED_ORIGINS = [
  'https://music.zhuofan.cc.cd',
  'https://music-relay.zhuofan.cc.cd',
  'https://aura-music-relay.zhouzhuofan8.workers.dev',
];

const AUDIO_HOST_SUFFIXES = [
  'audius.co',
  'archive.org',
  'mzstatic.com',
  'radio-browser.info',
];

const IMAGE_HOST_SUFFIXES = [
  'audius.co',
  'archive.org',
  'mzstatic.com',
  'radio-browser.info',
];

export function isAllowedOrigin(origin, env = null) {
  if (!origin) return false;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  const extra = String(env?.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowed = new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra]);
  return allowed.has(origin);
}

export function buildCorsHeaders(request, env = null, extra = {}) {
  const origin = request?.headers?.get('Origin') || '';
  const headers = {
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Range, Authorization',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
    Vary: 'Origin',
    ...extra,
  };
  if (isAllowedOrigin(origin, env)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function isPrivateOrReservedHost(hostname) {
  const h = (hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '::' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.localhost') ||
    h === 'metadata.google.internal'
  ) {
    return true;
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }
  if (h.includes(':')) {
    if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80') || h.startsWith('::ffff:')) {
      return true;
    }
  }
  return false;
}

function hostMatchesWhitelist(hostname, suffixes) {
  const h = (hostname || '').toLowerCase();
  return suffixes.some((s) => h === s || h.endsWith(`.${s}`));
}

export function assertSafeProxyUrl(rawUrl, kind = 'audio', allowAnyPublicHost = false) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('无效的目标 URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('仅允许 HTTP/HTTPS 协议');
  }
  if (isPrivateOrReservedHost(parsed.hostname)) {
    throw new Error('禁止访问内网或保留地址');
  }
  if (!allowAnyPublicHost) {
    const list = kind === 'image' ? IMAGE_HOST_SUFFIXES : AUDIO_HOST_SUFFIXES;
    if (!hostMatchesWhitelist(parsed.hostname, list)) {
      throw new Error(`目标域名不在允许白名单内: ${parsed.hostname}`);
    }
  }
  return parsed;
}

function getSigningSecret(env) {
  return String(env?.PROXY_SIGN_SECRET || 'aura-music-edge-default-key');
}

async function hmacHex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

export async function signResource(payload, env, ttlSeconds = 7200) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = await hmacHex(getSigningSecret(env), `${payload}|${exp}`);
  return { exp: String(exp), sig };
}

export async function verifyResource(payload, expStr, sigStr, env) {
  if (!expStr || !sigStr) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = await hmacHex(getSigningSecret(env), `${payload}|${exp}`);
  if (expected.length !== sigStr.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ sigStr.charCodeAt(i);
  }
  return diff === 0;
}

const rateBuckets = new Map();

export function checkRateLimit(request, bucketName, maxReq = 60, windowMs = 60000) {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown';
  const now = Date.now();
  const key = `${bucketName}:${ip}`;
  let entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + windowMs };
    rateBuckets.set(key, entry);
  }
  entry.count += 1;
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (now > v.resetAt) rateBuckets.delete(k);
    }
  }
  return entry.count <= maxReq;
}
