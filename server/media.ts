import { spawn } from 'node:child_process';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import { computeGainDb, parseLoudness, parseTruePeak, needsTranscode, type ProbeInfo } from './mediaUtils';
import type { MediaKind } from '../shared/types';

const FFMPEG = process.env.FFMPEG_PATH || (ffmpegStatic as unknown as string);
const FFPROBE = process.env.FFPROBE_PATH || ffprobeStatic.path;

interface RunResult { code: number; stdout: string; stderr: string }

function run(bin: string, args: string[], onStdout?: (chunk: string) => void): Promise<RunResult> {
  return new Promise(resolve => {
    const p = spawn(bin, args, { windowsHide: true });
    let stdout = '', stderr = '';
    p.stdout.on('data', d => { const s = d.toString(); stdout += s; onStdout?.(s); });
    p.stderr.on('data', d => { stderr += d.toString(); if (stderr.length > 200_000) stderr = stderr.slice(-100_000); });
    p.on('error', e => resolve({ code: -1, stdout, stderr: String(e) }));
    p.on('close', code => resolve({ code: code ?? -1, stdout, stderr }));
  });
}

export interface ProbeResult extends ProbeInfo { durationSec?: number; width?: number; height?: number }

export async function probe(file: string): Promise<ProbeResult | null> {
  const r = await run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
  if (r.code !== 0) return null;
  try {
    const j = JSON.parse(r.stdout);
    const streams: any[] = j.streams ?? [];
    // Kapak resmi (attached_pic) gerçek video değildir
    const v = streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic);
    const a = streams.find(s => s.codec_type === 'audio');
    const dur = Number(j.format?.duration);
    return {
      container: String(j.format?.format_name ?? ''),
      vcodec: v?.codec_name, acodec: a?.codec_name,
      width: v?.width, height: v?.height,
      durationSec: Number.isFinite(dur) ? dur : undefined,
    };
  } catch { return null; }
}

export async function measureLoudness(file: string): Promise<{ lufs: number | null; truePeak: number | null }> {
  const r = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-']);
  return { lufs: parseLoudness(r.stderr), truePeak: parseTruePeak(r.stderr) };
}

export async function makeThumb(file: string, out: string, kind: MediaKind, durationSec?: number): Promise<boolean> {
  const seek = kind === 'video' ? String(Math.min(2, (durationSec ?? 3) / 3)) : '0';
  const args = kind === 'video'
    ? ['-y', '-ss', seek, '-i', file, '-frames:v', '1', '-vf', 'scale=480:-2', out]
    : ['-y', '-i', file, '-frames:v', '1', '-vf', 'scale=480:-2', out];
  return (await run(FFMPEG, args)).code === 0;
}

/** Tarayıcıda oynatılabilir mp4 (H.264/AAC) ya da m4a (AAC) üretir. */
export async function transcode(src: string, dst: string, kind: 'video' | 'audio', durationSec: number | undefined, onProgress: (p: number) => void): Promise<boolean> {
  const common = ['-y', '-hide_banner', '-i', src, '-progress', 'pipe:1', '-nostats'];
  const args = kind === 'video'
    ? [...common, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', dst]
    : [...common, '-vn', '-c:a', 'aac', '-b:a', '192k', dst];
  const r = await run(FFMPEG, args, chunk => {
    const m = /out_time_us=(\d+)/.exec(chunk) ?? /out_time_ms=(\d+)/.exec(chunk);
    if (m && durationSec) onProgress(Math.min(0.99, Number(m[1]) / 1e6 / durationSec));
  });
  return r.code === 0;
}

export { computeGainDb, needsTranscode };
