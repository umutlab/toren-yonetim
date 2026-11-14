import { describe, it, expect } from 'vitest';
import { computeGainDb, parseLoudness, parseTruePeak, kindFromExt, needsTranscode, fileNameFor, transcodeTarget } from '../server/mediaUtils';

describe('tepe sınırı (clipping önleme)', () => {
  it('tepe -8 dBTP ise kazanç +7 ile sınırlanır', () => expect(computeGainDb(-28, -8)).toBe(7));
  it('tepe bilinmiyorsa yalnız LUFS', () => expect(computeGainDb(-28, null)).toBe(12));
  it('input_tp okunur', () => expect(parseTruePeak(`{ "input_i" : "-20", "input_tp" : "-4.10" }`)).toBe(-4.1));
});

describe('dönüştürme hedefi', () => {
  it('HEVC .mp4 için hedef kaynakla aynı dosya olamaz', () => {
    expect(transcodeTarget('abc', 'video')).not.toBe(fileNameFor('abc', 'telefon.mp4'));
    expect(transcodeTarget('abc', 'audio')).not.toBe(fileNameFor('abc', 'ses.m4a'));
  });
});

describe('computeGainDb', () => {
  it('-23 LUFS için +7 dB', () => expect(computeGainDb(-23)).toBe(7));
  it('-5 LUFS için -11 dB', () => expect(computeGainDb(-5)).toBe(-11));
  it('üst sınır +12', () => expect(computeGainDb(-60)).toBe(12));
  it('alt sınır -20', () => expect(computeGainDb(10)).toBe(-20));
  it('ölçülemezse 0', () => expect(computeGainDb(null)).toBe(0));
  it('bir ondalığa yuvarlar', () => expect(computeGainDb(-20.37)).toBe(4.4));
});

describe('parseLoudness', () => {
  it('loudnorm çıktısından input_i okur', () => {
    const out = `[Parsed_loudnorm_0 @ 0000]\n{\n\t"input_i" : "-23.50",\n\t"input_tp" : "-4.1",\n\t"input_lra" : "3.0"\n}\n`;
    expect(parseLoudness(out)).toBe(-23.5);
  });
  it('sessiz dosyada -inf için null', () => {
    expect(parseLoudness(`{ "input_i" : "-inf" }`)).toBeNull();
  });
  it('çıktı yoksa null', () => expect(parseLoudness('garbage')).toBeNull());
});

describe('kindFromExt', () => {
  it('uzantıları tanır', () => {
    expect(kindFromExt('a.MP4')).toBe('video');
    expect(kindFromExt('a.mov')).toBe('video');
    expect(kindFromExt('marş.mp3')).toBe('audio');
    expect(kindFromExt('logo.PNG')).toBe('image');
    expect(kindFromExt('belge.pdf')).toBeNull();
  });
});

describe('needsTranscode', () => {
  it('iPhone HEVC mov dönüştürülür', () => {
    expect(needsTranscode({ container: 'mov,mp4,m4a,3gp,3g2,mj2', vcodec: 'hevc', acodec: 'aac' })).toBe(true);
  });
  it('h264/aac mp4 olduğu gibi kalır', () => {
    expect(needsTranscode({ container: 'mov,mp4,m4a,3gp,3g2,mj2', vcodec: 'h264', acodec: 'aac' })).toBe(false);
  });
  it('avi dönüştürülür', () => {
    expect(needsTranscode({ container: 'avi', vcodec: 'h264', acodec: 'mp3' })).toBe(true);
  });
  it('pcm sesli wav kalır (yalnız ses)', () => {
    expect(needsTranscode({ container: 'wav', acodec: 'pcm_s16le' })).toBe(false);
  });
  it('wma ses dönüştürülür', () => {
    expect(needsTranscode({ container: 'asf', acodec: 'wmav2' })).toBe(true);
  });
});
