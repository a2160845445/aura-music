import * as OpenCC from 'opencc-js';
import { Track } from '../types/music';

const t2cn = OpenCC.Converter({ from: 't', to: 'cn' });

// 常见华语/港台/亚洲歌手英文艺名 → 标准简体中文名
const ARTIST_EN_TO_ZH: Record<string, string> = {
  'jay chou': '周杰伦',
  'eason chan': '陈奕迅',
  'jj lin': '林俊杰',
  'wayne lim': '林俊杰',
  'g.e.m.': '邓紫棋',
  'g.e.m': '邓紫棋',
  'gem': '邓紫棋',
  'g.e.m. tang': '邓紫棋',
  'gloria tang': '邓紫棋',
  'david tao': '陶喆',
  'khalil fong': '方大同',
  'faye wong': '王菲',
  'jacky cheung': '张学友',
  'andy lau': '刘德华',
  'leslie cheung': '张国荣',
  'teresa teng': '邓丽君',
  'jolin tsai': '蔡依林',
  'mayday': '五月天',
  'sodagreen': '苏打绿',
  'accusefive': '告五人',
  'hins cheung': '张敬轩',
  'miriam yeung': '杨千嬅',
  'joey yung': '容祖儿',
  'hacken lee': '李克勤',
  'alan tam': '谭咏麟',
  'leehom wang': '王力宏',
  'wang leehom': '王力宏',
  'ronghao li': '李荣浩',
  'li ronghao': '李荣浩',
  'joker xue': '薛之谦',
  'xue zhiqian': '薛之谦',
  'eric chou': '周兴哲',
  'yoga lin': '林宥嘉',
  'hebe tien': '田馥甄',
  'stefanie sun': '孙燕姿',
  'fish leong': '梁静茹',
  'karen mok': '莫文蔚',
  'a-mei': '张惠妹',
  'amei': '张惠妹',
  'tanya chua': '蔡健雅',
  'crowd lu': '卢广仲',
  'no party for cao dong': '草东没有派对',
  'mao buyi': '毛不易',
  'zhou shen': '周深',
  'charlie zhou': '周深',
  'silence wang': '汪苏泷',
  'xu song': '许嵩',
  'vae': '许嵩',
  'mc hotdog': '热狗',
  'wu bai': '伍佰',
  'wu bai & china blue': '伍佰',
  'jonathan lee': '李宗盛',
  'lo ta-yu': '罗大佑',
  'wakin chau': '周华健',
  'emil chau': '周华健',
  'richie jen': '任贤齐',
  'michael wong': '光良',
  'will pan': '潘玮柏',
  'show lo': '罗志祥',
  'rainie yang': '杨丞琳',
  'cyndi wang': '王心凌',
  'angela chang': '张韶涵',
  'lala hsu': '徐佳莹',
  'cheer chen': '陈绮贞',
  'deserts chang': '张悬',
  'anpu': '安溥',
  'wei bird': '韦礼安',
  'weibird': '韦礼安',
  'jane zhang': '张靓颖',
  'chris lee': '李宇春',
  'hua chenyu': '华晨宇',
  'lay zhang': '张艺兴',
  'jackson wang': '王嘉尔',
  'joe hisaishi': '久石让',
  'fujii kaze': '藤井风',
  'kenshi yonezu': '米津玄师',
  'hikaru utada': '宇多田光',
  'ryuichi sakamoto': '坂本龙一',
  'jay chou official': '周杰伦',
};

const RADIO_GENRE_ZH: Record<string, string> = {
  lofi: '轻音 Lo-Fi',
  jazz: '爵士',
  chill: '弛放',
  pop: '流行',
  classical: '古典',
  electronic: '电子',
  piano: '钢琴',
  ambient: '氛围',
  rock: '摇滚',
  anime: '动漫',
};

export function toSimplified(text: string): string {
  if (!text) return '';
  // 只有包含汉字时才走 OpenCC，纯英文/数字直接原样返回，省 CPU
  if (!/[\u3400-\u9FFF\uF900-\uFAFF]/.test(text)) return text;
  try {
    return t2cn(text);
  } catch {
    return text;
  }
}

export function normalizeSingleArtist(raw: string): string {
  let s = toSimplified(raw || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s*(Official|VEVO|Music|Channel)$/i, '')
    .trim();
  if (!s) return '未知歌手';

  const lower = s.toLowerCase();
  if (ARTIST_EN_TO_ZH[lower]) return ARTIST_EN_TO_ZH[lower];

  // 处理中英双语拼接，例如 "周杰伦 Jay Chou"、"Jay Chou (周杰伦)"、"陈奕迅 Eason Chan"
  const zhMatch = s.match(/[\u4e00-\u9fa5·]{2,}/);
  if (zhMatch) {
    const strippedEn = s
      .replace(/[\(（\[【][^\)）\]】]*[A-Za-z][^\)）\]】]*[\)）\]】]/g, '')
      .replace(/\s+[A-Za-z][A-Za-z0-9.\s'&-]{1,}$/, '')
      .replace(/^[A-Za-z][A-Za-z0-9.\s'&-]{1,}\s+/, '')
      .trim();
    if (strippedEn && /[\u4e00-\u9fa5]/.test(strippedEn)) {
      return strippedEn;
    }
  }
  return s;
}

export function normalizeArtistDisplay(artist: string): string {
  if (!artist) return '未知歌手';
  const parts = artist
    .split(/\s*(?:\/|、|&|,|\bfeat\.?\b|\bft\.?\b)\s*/i)
    .map((p) => normalizeSingleArtist(p))
    .filter(Boolean);
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const p of parts) {
    const k = p.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      unique.push(p);
    }
  }
  return unique.join(' / ') || '未知歌手';
}

export function normalizeTitleDisplay(title: string): string {
  if (!title) return '未知曲目';
  let s = toSimplified(title).trim();
  // 清理常见冗余英文标题标签，保留歌曲本身标题
  s = s
    .replace(
      /\s*[\(（\[【]\s*(?:official\s*(?:music\s*)?(?:video|audio|mv|lyric\s*video)|lyric\s*video|lyrics?|mv|hd|4k|hq)\s*[\)）\]】]/gi,
      ''
    )
    .replace(/\s*\|\s*(?:official\s*(?:music\s*)?video|官方\s*mv).*$/i, '')
    .trim();
  return s || toSimplified(title);
}

export function normalizeTrack(track: Track): Track {
  const normTitle = normalizeTitleDisplay(track.title);
  const normArtist = normalizeArtistDisplay(track.artist);
  const normAlbum = toSimplified(track.album || '');
  return {
    ...track,
    title: normTitle,
    artist: normArtist,
    album: normAlbum,
    // 保留原始未清洗的 title/artist 在 extra 中，确保后端搜播放流与歌词精准匹配
    extra: {
      ...(track.extra || {}),
      title: (track.extra?.title as string) || track.title,
      artist: (track.extra?.artist as string) || track.artist,
    },
  };
}

export function formatRadioGenreZh(genre: string): string {
  if (!genre) return '';
  return RADIO_GENRE_ZH[genre.toLowerCase()] || genre;
}
