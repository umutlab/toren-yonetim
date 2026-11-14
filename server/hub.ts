import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import type { WebSocket } from 'ws';
import type { Ceremony, Command, LiveState, Media, ServerMsg, SyncMsg } from '../shared/types';
import { reduce, initialLive } from './state';
import { checkTriggers } from './scheduler';
import { loadDb, saveDb, type Db } from './store';
import { TEMPLATES, ceremonyFromTemplate } from './templates';
import { probe, measureLoudness, makeThumb, transcode, computeGainDb, needsTranscode } from './media';
import { transcodeTarget } from './mediaUtils';

export type Role = 'panel' | 'sahne' | 'kumanda';
interface Client { ws: WebSocket; role: Role }

/** Telefondan yalnızca canlı kumanda komutlarına izin verilir; akış düzenlenemez. */
const REMOTE_ALLOWED = new Set<Command['type']>(['next', 'prev', 'goto', 'stop', 'black', 'logo', 'mute', 'master', 'bg', 'fire', 'dismissMissed']);
const STAGE_ALLOWED = new Set<Command['type']>(['position', 'ended']);

export class Hub {
  db: Db;
  live: LiveState;
  private clients = new Set<Client>();
  private fired = new Set<string>();
  private saveTimer: NodeJS.Timeout | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(private dataDir: string, readonly mediaDir: string) {
    this.db = loadDb(dataDir);
    // Yarıda kalmış analiz/dönüştürmeler hata olarak işaretlenir
    for (const m of this.db.media) if (m.status === 'analyzing' || m.status === 'converting') { m.status = 'error'; m.error = 'İşlem yarıda kaldı, dosyayı yeniden bırakın.'; }
    if (this.db.ceremonies.length === 0) {
      const c = ceremonyFromTemplate(TEMPLATES.find(t => t.id === 'genel')!, 'İlk törenim');
      this.db.ceremonies.push(c);
    }
    if (!this.db.activeId || !this.db.ceremonies.some(c => c.id === this.db.activeId)) this.db.activeId = this.db.ceremonies[0].id;
    this.live = { ...initialLive(this.db.activeId), master: this.db.settings.master, bg: this.db.settings.bg };
    setInterval(() => this.tick(), 500).unref();
  }

  get ceremony(): Ceremony {
    return this.db.ceremonies.find(c => c.id === this.live.ceremonyId)!;
  }

  // ---------- istemciler ----------
  add(ws: WebSocket, role: Role) {
    const client = { ws, role };
    this.clients.add(client);
    this.recount();
    this.send(client, this.sync());
    this.broadcastLive();
    ws.on('message', raw => {
      let cmd: Command;
      try { cmd = JSON.parse(String(raw)); } catch { return; }
      try {
        const err = this.dispatch(cmd, role);
        if (err) this.send(client, { type: 'error', message: err });
      } catch (e) {
        // Tek bir hatalı komut tören sırasında sunucuyu düşürmemeli
        console.error('Komut işlenemedi:', e);
        this.send(client, { type: 'error', message: 'Komut işlenemedi.' });
      }
    });
    ws.on('close', () => { this.clients.delete(client); this.recount(); this.broadcastLive(); });
  }

  private recount() {
    let stage = 0, remotes = 0;
    for (const c of this.clients) { if (c.role === 'sahne') stage++; if (c.role === 'kumanda') remotes++; }
    this.live = { ...this.live, stageOnline: stage > 0, remotes };
  }

  private send(c: Client, msg: ServerMsg) {
    if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg));
  }

  sync(): SyncMsg {
    return {
      type: 'sync', live: this.live, ceremony: this.ceremony,
      ceremonies: this.db.ceremonies.map(c => ({ id: c.id, name: c.name, updatedAt: c.updatedAt })),
      media: this.db.media,
    };
  }

  broadcast() { const m = this.sync(); for (const c of this.clients) this.send(c, m); }
  broadcastLive() { const m: ServerMsg = { type: 'live', live: this.live }; for (const c of this.clients) this.send(c, m); }

  // ---------- komutlar ----------
  dispatch(cmd: Command, role: Role): string | null {
    if (!cmd || typeof cmd.type !== 'string') return 'Geçersiz komut.';
    if (role === 'kumanda' && !REMOTE_ALLOWED.has(cmd.type)) return 'Bu işlem telefondan yapılamaz.';
    if (role === 'sahne' && !STAGE_ALLOWED.has(cmd.type)) return 'Geçersiz sahne komutu.';
    const missedBefore = this.live.missed;
    const r = reduce({ live: this.live, ceremony: this.ceremony }, cmd);
    if ('error' in r) return r.error;
    const ceremonyChanged = r.ceremony !== this.ceremony;
    this.live = r.live;
    if (ceremonyChanged) this.replaceCeremony(r.ceremony);
    if (cmd.type === 'fire') this.fired.add(cmd.itemId);
    if (cmd.type === 'dismissMissed' && missedBefore) this.fired.add(missedBefore);
    if (cmd.type === 'master' || cmd.type === 'bg') { this.db.settings = { master: this.live.master, bg: this.live.bg }; this.scheduleSave(); }
    if (ceremonyChanged) this.broadcast(); else this.broadcastLive();
    return null;
  }

  private tick() {
    const r = checkTriggers(this.ceremony, this.live, new Date(), this.fired);
    if (r.fire) { this.dispatch({ type: 'fire', itemId: r.fire }, 'panel'); return; }
    const { warn, missed } = r;
    const changed = JSON.stringify(warn) !== JSON.stringify(this.live.warn) || missed !== this.live.missed;
    if (changed) { this.live = { ...this.live, warn, missed }; this.broadcastLive(); }
  }

  private replaceCeremony(c: Ceremony) {
    this.db.ceremonies = this.db.ceremonies.map(x => (x.id === c.id ? c : x));
    this.scheduleSave();
  }

  // ---------- törenler ----------
  createCeremony(templateId: string | undefined, name: string | undefined): Ceremony {
    const t = TEMPLATES.find(x => x.id === templateId) ?? TEMPLATES.find(x => x.id === 'bos')!;
    const c = ceremonyFromTemplate(t, name?.trim() || undefined);
    this.db.ceremonies.push(c);
    this.scheduleSave();
    return c;
  }

  duplicateCeremony(id: string): Ceremony | null {
    const src = this.db.ceremonies.find(c => c.id === id);
    if (!src) return null;
    const c = ceremonyFromTemplate({ id: 'kopya', name: src.name, description: '', items: src.items }, `${src.name} (kopya)`);
    c.bgPlaylist = [...src.bgPlaylist]; c.bgShuffle = src.bgShuffle; c.logoMediaId = src.logoMediaId;
    this.db.ceremonies.push(c);
    this.scheduleSave();
    return c;
  }

  activate(id: string): string | null {
    if (this.live.mode === 'live') return 'Canlı modda tören değiştirilemez.';
    if (!this.db.ceremonies.some(c => c.id === id)) return 'Tören bulunamadı.';
    this.db.activeId = id;
    this.fired.clear();
    this.live = { ...initialLive(id), master: this.live.master, bg: this.live.bg, stageOnline: this.live.stageOnline, remotes: this.live.remotes };
    this.scheduleSave();
    this.broadcast();
    return null;
  }

  patchCeremony(id: string, patch: Partial<Pick<Ceremony, 'name' | 'bgPlaylist' | 'bgShuffle' | 'logoMediaId'>>): string | null {
    const c = this.db.ceremonies.find(x => x.id === id);
    if (!c) return 'Tören bulunamadı.';
    const next: Ceremony = { ...c, updatedAt: Date.now() };
    if (typeof patch.name === 'string' && patch.name.trim()) next.name = patch.name.trim().slice(0, 120);
    if (Array.isArray(patch.bgPlaylist)) next.bgPlaylist = patch.bgPlaylist.filter(x => this.db.media.some(m => m.id === x));
    if (typeof patch.bgShuffle === 'boolean') next.bgShuffle = patch.bgShuffle;
    if ('logoMediaId' in patch) next.logoMediaId = patch.logoMediaId || undefined;
    this.replaceCeremony(next);
    this.broadcast();
    return null;
  }

  deleteCeremony(id: string): string | null {
    if (id === this.live.ceremonyId && this.live.mode === 'live') return 'Canlıdaki tören silinemez.';
    this.db.ceremonies = this.db.ceremonies.filter(c => c.id !== id);
    if (this.db.ceremonies.length === 0) this.db.ceremonies.push(ceremonyFromTemplate(TEMPLATES.find(t => t.id === 'bos')!, 'Yeni tören'));
    if (id === this.live.ceremonyId) return this.activate(this.db.ceremonies[0].id);
    this.scheduleSave();
    this.broadcast();
    return null;
  }

  // ---------- medya ----------
  addMedia(m: Media) {
    this.db.media.push(m);
    this.scheduleSave();
    this.broadcast();
    this.queue = this.queue.then(() => this.process(m.id)).catch(() => undefined);
  }

  private updateMedia(id: string, patch: Partial<Media>, broadcast = true) {
    this.db.media = this.db.media.map(m => (m.id === id ? { ...m, ...patch } : m));
    this.scheduleSave();
    if (broadcast) this.broadcast();
  }

  private async process(id: string) {
    const m = this.db.media.find(x => x.id === id);
    if (!m) return;
    let file = join(this.mediaDir, m.file);
    if (m.kind === 'image') {
      const ok = await makeThumb(file, join(this.mediaDir, `${id}.thumb.jpg`), 'image');
      this.updateMedia(id, { status: 'ready', thumb: ok ? `${id}.thumb.jpg` : undefined });
      return;
    }
    const info = await probe(file);
    if (!info) { this.updateMedia(id, { status: 'error', error: 'Dosya açılamadı (bozuk ya da desteklenmiyor).' }); return; }
    const kind = info.vcodec ? 'video' : 'audio';
    if (needsTranscode(info)) {
      this.updateMedia(id, { status: 'converting', progress: 0, kind });
      const outName = transcodeTarget(id, kind);
      const out = join(this.mediaDir, outName);
      let lastSent = 0;
      const ok = await transcode(file, out, kind, info.durationSec, p => {
        const now = Date.now();
        if (now - lastSent > 500) { lastSent = now; this.updateMedia(id, { progress: p }); }
      });
      if (!ok) { this.updateMedia(id, { status: 'error', error: 'Dosya dönüştürülemedi.' }); return; }
      if (out !== file) { try { unlinkSync(file); } catch { /* yok */ } }
      file = out;
      this.updateMedia(id, { file: outName, progress: 1 }, false);
    }
    const { lufs, truePeak } = await measureLoudness(file);
    const thumb = kind === 'video' && (await makeThumb(file, join(this.mediaDir, `${id}.thumb.jpg`), 'video', info.durationSec)) ? `${id}.thumb.jpg` : undefined;
    this.updateMedia(id, {
      status: 'ready', kind, durationSec: info.durationSec, width: info.width, height: info.height,
      lufs, gainDb: computeGainDb(lufs, truePeak), thumb, progress: undefined,
      error: lufs === null ? 'Ses ölçülemedi' : undefined,
    });
  }

  deleteMedia(id: string): string | null {
    if (this.live.mode === 'live') return 'Canlı modda medya silinemez.';
    const m = this.db.media.find(x => x.id === id);
    if (!m) return 'Medya bulunamadı.';
    if (m.status === 'analyzing' || m.status === 'converting') return 'İşlenen dosya silinemez, bitmesini bekleyin.';
    for (const f of [m.file, m.thumb]) if (f && existsSync(join(this.mediaDir, f))) { try { unlinkSync(join(this.mediaDir, f)); } catch { /* kilitli */ } }
    this.db.media = this.db.media.filter(x => x.id !== id);
    this.db.ceremonies = this.db.ceremonies.map(c => ({
      ...c,
      items: c.items.map(i => (i.mediaId === id ? { ...i, mediaId: undefined } : i)),
      bgPlaylist: c.bgPlaylist.filter(x => x !== id),
      logoMediaId: c.logoMediaId === id ? undefined : c.logoMediaId,
    }));
    this.scheduleSave();
    this.broadcast();
    return null;
  }

  // ---------- kayıt ----------
  private scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 200);
  }
  flush() {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    this.db.activeId = this.live.ceremonyId;
    // Dosya kilitliyse (Defender vb.) çökme yok; 2 sn sonra yeniden dene
    if (!saveDb(this.dataDir, this.db)) this.saveTimer = setTimeout(() => this.flush(), 2000);
  }
}
