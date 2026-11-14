import type { MediaKind } from '../shared/types';

export const TARGET_LUFS = -16;
const MIN_GAIN = -20;
const MAX_GAIN = 12;

const PEAK_CEILING = -1; // dBTP

/** Hedef yüksekliğe kazanç; tepe değeri biliniyorsa -1 dBTP'yi aşmayacak şekilde sınırlanır. */
export function computeGainDb(lufs: number | null, truePeak: number | null = null): number {
  if (lufs === null || !Number.isFinite(lufs)) return 0;
  let g = Math.min(MAX_GAIN, TARGET_LUFS - lufs);
  if (truePeak !== null && Number.isFinite(truePeak)) g = Math.min(g, PEAK_CEILING - truePeak);
  g = Math.max(MIN_GAIN, g);
  return Math.round(g * 10) / 10;
}

function parseField(stderr: string, field: string): number | null {
  const m = new RegExp(`"${field}"\\s*:\\s*"([^"]+)"`).exec(stderr);
  if (!m) return null;
  const v = Number(m[1]);
  return Number.isFinite(v) ? v : null;
}

/** ffmpeg loudnorm (print_format=json) stderr çıktısından entegre yükseklik. */
export const parseLoudness = (stderr: string) => parseField(stderr, 'input_i');
/** ffmpeg loudnorm çıktısından gerçek tepe (dBTP). */
export const parseTruePeak = (stderr: string) => parseField(stderr, 'input_tp');

/** Yüklenen dosyanın media/ altındaki adı (uzantı korunur). */
export function fileNameFor(id: string, original: string): string {
  const m = /\.([a-z0-9]{1,5})$/i.exec(original);
  return m ? `${id}.${m[1].toLowerCase()}` : id;
}

/** Dönüştürme çıktısı her zaman kaynaktan farklı bir dosyadır (ör. HEVC .mp4 → .conv.mp4). */
export function transcodeTarget(id: string, kind: 'video' | 'audio'): string {
  return `${id}.conv.${kind === 'video' ? 'mp4' : 'm4a'}`;
}

const EXT: Record<string, MediaKind> = {
  mp4: 'video', m4v: 'video', mov: 'video', webm: 'video', mkv: 'video', avi: 'video', wmv: 'video', mpg: 'video', mpeg: 'video', '3gp': 'video', flv: 'video',
  mp3: 'audio', wav: 'audio', m4a: 'audio', aac: 'audio', ogg: 'audio', oga: 'audio', opus: 'audio', flac: 'audio', wma: 'audio',
  jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', gif: 'image', bmp: 'image', svg: 'image',
};

export function kindFromExt(name: string): MediaKind | null {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  return EXT[ext] ?? null;
}

const OK_VIDEO = new Set(['h264', 'vp8', 'vp9', 'av1']);
const OK_AUDIO = new Set(['aac', 'mp3', 'opus', 'vorbis', 'flac']);
const BAD_CONTAINERS = ['avi', 'asf', 'wmv', 'flv', 'mpeg', 'mpegts'];

export interface ProbeInfo { container: string; vcodec?: string; acodec?: string }

/** Chrome/Edge'in Windows'ta güvenle oynatamayacağı dosyalar mp4 (H.264/AAC)'e dönüştürülür. */
export function needsTranscode(p: ProbeInfo): boolean {
  const formats = p.container.split(',');
  if (formats.some(f => BAD_CONTAINERS.includes(f))) return true;
  if (p.vcodec && !OK_VIDEO.has(p.vcodec)) return true;
  if (p.acodec && !OK_AUDIO.has(p.acodec) && !p.acodec.startsWith('pcm_')) return true;
  return false;
}
